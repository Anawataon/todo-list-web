import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import sortImage from './assets/sort.svg';
import sortUpImage from './assets/sort-up.svg';
import sortDownImage from './assets/sort-down.svg';
import { nextSort, visibleTasks } from './task-view.mjs';
import './styles.css';

function SortHeader({ label, column, sort, onSort }) {
  const active = sort?.column === column ? sort.direction : undefined;
  const image = active === 'ascending' ? sortUpImage : active === 'descending' ? sortDownImage : sortImage;
  const nextOrder = active === 'ascending' ? 'จากมากไปน้อย' : active === 'descending' ? 'ตามเวลาสร้างล่าสุด' : 'จากน้อยไปมาก';
  return (
    <th scope="col" aria-sort={active}>
      <span className="sortable-heading">
        {label}
        <button type="button" className="sort-button" aria-label={`เรียง${label}`}
          title={`เรียง${label}${nextOrder}`} onClick={() => onSort(column)}>
          <img src={image} alt="" />
        </button>
      </span>
    </th>
  );
}

function TaskListApp() {
  const [lists, setLists] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [pending, setPending] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [completionError, setCompletionError] = useState('');
  const [completedOnly, setCompletedOnly] = useState(false);
  const [sort, setSort] = useState(null);

  const activeTasks = lists === null ? [] : visibleTasks(lists.active, completedOnly, sort);
  const editingVisible = editing !== null && activeTasks.some((task) => task.id === editing.id);

  useEffect(() => {
    const controller = new AbortController();

    async function loadTasks() {
      try {
        const options = { signal: controller.signal };
        const [activeResponse, deletedResponse] = await Promise.all([
          fetch('/api/tasks', options),
          fetch('/api/tasks/deleted', options),
        ]);
        if (!activeResponse.ok || !deletedResponse.ok) {
          throw new Error('Unable to load tasks');
        }
        const [active, deleted] = await Promise.all([activeResponse.json(), deletedResponse.json()]);
        setLists({ active, deleted });
      } catch {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      }
    }

    void loadTasks();
    return () => controller.abort();
  }, [reload]);

  async function mutate({ action, path = '', method, body, failure, onError, onSuccess }) {
    if (pending || lists === null) return;

    setPending(action);
    onError('');
    try {
      const options = { method };
      if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
      }
      const response = await fetch(`/api/tasks${path}`, options);
      if (response.status === 400 || response.status === 404) {
        onError((await response.json()).message);
        return;
      }
      if (!response.ok) throw new Error('Unable to update tasks');

      onSuccess(response.status === 204 ? null : await response.json());
    } catch {
      onError(failure);
    } finally {
      setPending('');
    }
  }

  function addTask(event) {
    event.preventDefault();
    void mutate({
      action: 'add', method: 'POST', body: { title, dueDate: dueDate || null },
      failure: 'เพิ่มงานไม่สำเร็จ ลองอีกครั้ง', onError: setSubmitError,
      onSuccess: (task) => {
        setLists((current) => ({ ...current, active: [task, ...current.active] }));
        setTitle('');
        setDueDate('');
      },
    });
  }

  function replaceActive(updated) {
    setLists((current) => ({
      ...current,
      active: current.active.map((task) => task.id === updated.id ? updated : task),
    }));
  }

  function saveEdit(event) {
    event.preventDefault();
    void mutate({
      action: 'edit', path: `/${editing.id}`, method: 'PATCH',
      body: { title: editing.title, dueDate: editing.dueDate || null },
      failure: 'แก้ไขงานไม่สำเร็จ ลองอีกครั้ง', onError: setEditError,
      onSuccess: (updated) => {
        replaceActive(updated);
        setEditing(null);
      },
    });
  }

  function setCompletion(id, completed) {
    void mutate({
      action: 'completion', path: `/${id}/completion`, method: 'PATCH', body: { completed },
      failure: 'เปลี่ยนสถานะงานไม่สำเร็จ ลองอีกครั้ง', onError: setCompletionError,
      onSuccess: replaceActive,
    });
  }

  function changeSort(column) {
    setSort((current) => nextSort(current, column));
  }

  function removeTask(id, permanently) {
    const list = permanently ? 'deleted' : 'active';
    void mutate({
      action: 'delete', path: permanently ? `/deleted/${id}` : `/${id}`, method: 'DELETE',
      failure: 'ลบงานไม่สำเร็จ ลองอีกครั้ง',
      onError: (message) => setDeleteError(message ? { list, message } : null),
      onSuccess: (removed) => {
        setLists((current) => {
          if (permanently) {
            return { ...current, deleted: current.deleted.filter((task) => task.id !== id) };
          }
          return {
            active: current.active.filter((task) => task.id !== id),
            deleted: [removed, ...current.deleted],
          };
        });
      },
    });
  }

  return (
    <main className="workspace">
      <h1>รายการงาน</h1>

      <form className="composer" onSubmit={addTask}>
        <div className="form-row">
          <div>
            <label htmlFor="task-title">ชื่องาน</label>
            <input
              id="task-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setSubmitError('');
              }}
              placeholder="พิมพ์งานที่ต้องทำ"
              readOnly={pending === 'add'}
              aria-invalid={Boolean(submitError)}
              aria-describedby={submitError ? 'task-error' : undefined}
            />
          </div>
          <div>
            <label htmlFor="task-due-date">วันครบกำหนด</label>
            <input id="task-due-date" type="date" value={dueDate} readOnly={pending === 'add'}
              onChange={(event) => { setDueDate(event.target.value); setSubmitError(''); }} />
          </div>
          <button type="submit" disabled={Boolean(pending) || lists === null}>
            {pending === 'add' ? 'กำลังเพิ่ม…' : 'เพิ่มงาน'}
          </button>
        </div>
        {submitError && <p id="task-error" className="error" role="alert">{submitError}</p>}
      </form>

      {loadFailed && (
        <div className="list-message">
          <p className="error" role="alert">โหลดรายการงานไม่สำเร็จ</p>
          <button type="button" onClick={() => {
            setLoadFailed(false);
            setReload((value) => value + 1);
          }}>ลองอีกครั้ง</button>
        </div>
      )}
      {!loadFailed && lists === null && <p className="list-message" role="status">กำลังโหลดรายการงาน…</p>}
      {deleteError?.list === 'active' && <p className="error" role="alert">{deleteError.message}</p>}
      {completionError && <p className="error" role="alert">{completionError}</p>}
      {lists !== null && (
        <section className="active-tasks" aria-label="รายการหลัก">
          <div className="task-views" role="group" aria-label="มุมมองรายการงาน">
            <button type="button" aria-pressed={!completedOnly} onClick={() => setCompletedOnly(false)}>ทั้งหมด</button>
            <button type="button" aria-pressed={completedOnly} onClick={() => setCompletedOnly(true)}>เสร็จแล้ว</button>
          </div>
          <div className="task-table" tabIndex={0} role="region" aria-label="ตารางรายการงาน">
            <table aria-label="งานทั้งหมด">
              <thead>
                <tr>
                  <th scope="col">สถานะ</th>
                  <SortHeader label="ชื่องาน" column="title" sort={sort} onSort={changeSort} />
                  <SortHeader label="วันครบกำหนด" column="dueDate" sort={sort} onSort={changeSort} />
                  <th scope="col">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {activeTasks.map((task) => {
                  const isEditing = editing?.id === task.id;
                  return (
                    <tr key={task.id}>
                      <td>
                        <select className="task-status" aria-label={`สถานะ ${task.title}`}
                          value={task.completed ? 'done' : 'todo'} disabled={Boolean(pending) || isEditing}
                          onChange={(event) => setCompletion(task.id, event.target.value === 'done')}>
                          <option value="todo">ยังไม่เสร็จ</option>
                          <option value="done">เสร็จแล้ว</option>
                        </select>
                      </td>
                      <td>
                        {isEditing ? (
                          <form id="task-edit" onSubmit={saveEdit}>
                            <label htmlFor="edit-task-title">ชื่อใหม่</label>
                            <input id="edit-task-title" autoFocus value={editing.title} readOnly={pending === 'edit'}
                              aria-invalid={Boolean(editError)} aria-describedby={editError ? 'edit-task-error' : undefined}
                              onChange={(event) => {
                                setEditing({ ...editing, title: event.target.value });
                                setEditError('');
                              }} />
                            {editError && <p id="edit-task-error" className="error" role="alert">{editError}</p>}
                          </form>
                        ) : <span className="task-title">{task.title}</span>}
                      </td>
                      <td className="due-date">
                        {isEditing ? (
                          <>
                            <input type="date" form="task-edit" aria-label="แก้ไขวันครบกำหนด"
                              value={editing.dueDate} readOnly={pending === 'edit'} onChange={(event) => {
                                setEditing({ ...editing, dueDate: event.target.value });
                                setEditError('');
                              }} />
                            {editing.dueDate && (
                              <button type="button" className="secondary clear-date" disabled={Boolean(pending)} onClick={() => {
                                setEditing({ ...editing, dueDate: '' });
                                setEditError('');
                              }}>ล้างวันที่</button>
                            )}
                          </>
                        ) : task.dueDate ? <time dateTime={task.dueDate}>{task.dueDate}</time> : '—'}
                      </td>
                      <td>
                        {isEditing ? (
                          <div key="edit-actions" className="task-actions">
                            <button type="submit" form="task-edit" disabled={Boolean(pending)}>บันทึก</button>
                            <button type="button" className="secondary" disabled={Boolean(pending)} onClick={() => setEditing(null)}>
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <div key="view-actions" className="task-actions">
                            <button type="button" className="secondary" disabled={Boolean(pending) || editingVisible} onClick={() => {
                              setEditError('');
                              setEditing({ id: task.id, title: task.title, dueDate: task.dueDate ?? '' });
                            }}>แก้ไข</button>
                            <button type="button" className="danger" disabled={Boolean(pending)} onClick={() => removeTask(task.id, false)}>
                              ลบ
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {activeTasks.length === 0 && (
              <p className="table-message" role="status">{completedOnly ? 'ยังไม่มีงานที่เสร็จแล้ว' : 'ยังไม่มีงาน'}</p>
            )}
          </div>
        </section>
      )}

      {lists !== null && (
        <details className="trash">
          <summary>งานที่ลบแล้ว</summary>
          {deleteError?.list === 'deleted' && <p className="trash-message error" role="alert">{deleteError.message}</p>}
          {lists.deleted.length === 0 ? (
            <p className="trash-message">ยังไม่มีงานที่ลบ</p>
          ) : (
            <ul className="task-list" aria-label="งานที่ลบแล้ว">
              {lists.deleted.map((task) => (
                <li key={task.id} className="task-row">
                  <span className="task-title">{task.title}</span>
                  <button type="button" className="danger" disabled={Boolean(pending)} onClick={() => removeTask(task.id, true)}>
                    ลบถาวร
                  </button>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<TaskListApp />);
