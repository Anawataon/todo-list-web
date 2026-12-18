import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import sortImage from './assets/sort.svg';
import sortUpImage from './assets/sort-up.svg';
import sortDownImage from './assets/sort-down.svg';
import { scheduleEditFeedbackDismissal } from './edit-feedback.mjs';
import { nextSort, visibleTasks } from './task-view.mjs';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles.css';

function SortHeader({ label, column, sort, onSort }) {
  const active = sort?.column === column ? sort.direction : undefined;
  const image = active === 'ascending' ? sortUpImage : active === 'descending' ? sortDownImage : sortImage;
  const nextOrder = active === 'ascending' ? 'จากมากไปน้อย' : active === 'descending' ? 'ตามเวลาสร้างล่าสุด' : 'จากน้อยไปมาก';
  return (
    <th scope="col" aria-sort={active}>
      <span className="d-inline-flex gap-2 align-items-center">
        {label}
        <button type="button" className={`sort-button btn btn-sm ${active ? 'btn-primary' : 'btn-outline-secondary'}`} aria-label={`เรียง${label}`}
          title={`เรียง${label}${nextOrder}`} onClick={() => onSort(column)}>
          <img src={image} alt="" />
        </button>
      </span>
    </th>
  );
}

function TaskEditForm({ draft, error, pending, onChange, onCancel, onSubmit }) {
  const saving = pending === 'edit';
  const formRef = useRef(null);

  useLayoutEffect(() => {
    formRef.current.closest('.table-responsive').scrollLeft = 0;
  }, []);

  return (
    <form ref={formRef} className="task-editor border rounded-3 p-3" aria-label="แก้ไขงาน" onSubmit={onSubmit}>
      <div className="row g-3">
        <div className="col-12 col-md-7">
          <label htmlFor="edit-task-title" className="form-label fw-semibold">ชื่องานใหม่</label>
          <input id="edit-task-title" className={`form-control${error ? ' is-invalid' : ''}`}
            autoFocus value={draft.title} readOnly={saving}
            aria-invalid={Boolean(error)} aria-describedby={error ? 'edit-task-error' : undefined}
            onChange={(event) => onChange('title', event.target.value)} />
        </div>
        <div className="col-12 col-md-5">
          <label htmlFor="edit-task-due-date" className="form-label fw-semibold">วันครบกำหนด</label>
          <input id="edit-task-due-date" type="date" className="form-control" value={draft.dueDate}
            readOnly={saving} onChange={(event) => onChange('dueDate', event.target.value)} />
        </div>
      </div>
      {error && <p id="edit-task-error" className="invalid-feedback d-block mb-0" role="alert">{error}</p>}
      <div className="task-editor-actions d-flex flex-wrap align-items-center justify-content-end gap-2 mt-3">
        {draft.dueDate && (
          <button type="button" className="btn btn-outline-secondary btn-sm me-auto" disabled={Boolean(pending)}
            onClick={() => onChange('dueDate', '')}>ล้างวันที่</button>
        )}
        <button type="button" className="btn btn-outline-secondary" disabled={Boolean(pending)} onClick={onCancel}>ยกเลิก</button>
        <button type="submit" className="btn btn-primary" disabled={Boolean(pending)}>{saving ? 'กำลังบันทึก…' : 'บันทึก'}</button>
      </div>
    </form>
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
  const [success, setSuccess] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [completionError, setCompletionError] = useState('');
  const [completedOnly, setCompletedOnly] = useState(false);
  const [dueFilter, setDueFilter] = useState('all');
  const [sort, setSort] = useState(null);

  const activeTasks = lists === null ? [] : visibleTasks(lists.active, completedOnly, sort, dueFilter);
  const editingVisible = editing !== null && activeTasks.some((task) => task.id === editing.id);
  const emptyMessage = dueFilter !== 'all' ? 'ไม่พบงานที่ตรงกับตัวกรอง' :
    completedOnly ? 'ยังไม่มีงานที่เสร็จแล้ว' : 'ยังไม่มีงาน';

  useEffect(() => scheduleEditFeedbackDismissal(success?.action, () => {
    setSuccess((current) => current === success ? null : current);
  }), [success]);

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
    setSuccess((current) => current?.action === 'edit' ? current : null);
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
        setSuccess({ action: 'add', message: 'เพิ่มงานสำเร็จ' });
      },
    });
  }

  function replaceActive(updated) {
    setLists((current) => ({
      ...current,
      active: current.active.map((task) => task.id === updated.id ? updated : task),
    }));
  }

  function changeEdit(field, value) {
    setEditing((current) => ({ ...current, [field]: value }));
    setEditError('');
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
        setSuccess({ action: 'edit', message: 'บันทึกการแก้ไขสำเร็จ' });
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
    <main className="workspace container py-4 py-md-5">
      <h1 className="fw-bold mb-4">รายการงาน</h1>

      <form className="card shadow-sm" onSubmit={addTask}>
        <div className="card-body p-3 p-md-4">
          <div className="row g-3 align-items-end">
            <div className="col-12 col-sm">
              <label htmlFor="task-title" className="form-label fw-semibold">ชื่องาน</label>
              <input
                id="task-title"
                className={`form-control${submitError ? ' is-invalid' : ''}`}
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
            <div className="col col-sm-auto">
              <label htmlFor="task-due-date" className="form-label fw-semibold">วันครบกำหนด</label>
              <input id="task-due-date" className="form-control" type="date" value={dueDate} readOnly={pending === 'add'}
                onChange={(event) => { setDueDate(event.target.value); setSubmitError(''); }} />
            </div>
            <div className="col-auto">
              <button className="btn btn-primary" type="submit" disabled={Boolean(pending) || lists === null}>
                {pending === 'add' ? 'กำลังเพิ่ม…' : 'เพิ่มงาน'}
              </button>
            </div>
          </div>
          {submitError && <p id="task-error" className="invalid-feedback d-block mb-0" role="alert">{submitError}</p>}
        </div>
      </form>

      <div aria-live="polite" aria-atomic="true">
        {success && <p className="alert alert-success mt-3 mb-0 py-2">{success.message}</p>}
      </div>
      {loadFailed && (
        <div className="alert alert-danger mt-3 mb-0">
          <p className="mb-2" role="alert">โหลดรายการงานไม่สำเร็จ</p>
          <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => {
            setLoadFailed(false);
            setReload((value) => value + 1);
          }}>ลองอีกครั้ง</button>
        </div>
      )}
      {!loadFailed && lists === null && <p className="alert alert-light mt-3 mb-0" role="status">กำลังโหลดรายการงาน…</p>}
      {deleteError?.list === 'active' && <p className="alert alert-danger mt-3 mb-0" role="alert">{deleteError.message}</p>}
      {completionError && <p className="alert alert-danger mt-3 mb-0" role="alert">{completionError}</p>}
      {lists !== null && (
        <section className="mt-4" aria-label="รายการหลัก">
          <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-3">
            <div className="btn-group" role="group" aria-label="มุมมองรายการงาน">
              <button type="button" className={`btn ${completedOnly ? 'btn-outline-secondary' : 'btn-primary'}`}
                aria-pressed={!completedOnly} onClick={() => setCompletedOnly(false)}>ทั้งหมด</button>
              <button type="button" className={`btn ${completedOnly ? 'btn-primary' : 'btn-outline-secondary'}`}
                aria-pressed={completedOnly} onClick={() => setCompletedOnly(true)}>เสร็จแล้ว</button>
            </div>
            <div className="due-filter">
              <label htmlFor="due-filter" className="form-label fw-semibold mb-1">กรองตามวันครบกำหนด</label>
              <select id="due-filter" className="form-select" value={dueFilter}
                onChange={(event) => setDueFilter(event.target.value)}>
                <option value="all">ทุกงาน</option>
                <option value="dated">มีวันครบกำหนด</option>
                <option value="undated">ไม่มีวันครบกำหนด</option>
              </select>
            </div>
          </div>
          <div className="task-table table-responsive border rounded-3" tabIndex={0} role="region" aria-label="ตารางรายการงาน">
            <table className="table align-middle mb-0" aria-label="งานทั้งหมด">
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
                  if (editing?.id === task.id) {
                    return (
                      <tr key={task.id}>
                        <td colSpan={4} className="p-2 p-md-3">
                          <TaskEditForm draft={editing} error={editError} pending={pending} onChange={changeEdit}
                            onCancel={() => setEditing(null)} onSubmit={saveEdit} />
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={task.id}>
                      <td>
                        <select className={`task-status form-select form-select-sm${task.completed ? ' task-done' : ''}`}
                          aria-label={`สถานะ ${task.title}`}
                          value={task.completed ? 'done' : 'todo'} disabled={Boolean(pending)}
                          onChange={(event) => setCompletion(task.id, event.target.value === 'done')}>
                          <option value="todo">ยังไม่เสร็จ</option>
                          <option value="done">เสร็จแล้ว</option>
                        </select>
                      </td>
                      <td><span className="task-title">{task.title}</span></td>
                      <td className="due-date">
                        {task.dueDate ? <time dateTime={task.dueDate}>{task.dueDate}</time> : '—'}
                      </td>
                      <td>
                        <div className="d-flex gap-1 text-nowrap">
                          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={Boolean(pending) || editingVisible} onClick={() => {
                            setEditError('');
                            setEditing({ id: task.id, title: task.title, dueDate: task.dueDate ?? '' });
                          }}>แก้ไข</button>
                          <button type="button" className="btn btn-outline-danger btn-sm" disabled={Boolean(pending)} onClick={() => removeTask(task.id, false)}>
                            ลบ
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {activeTasks.length === 0 && (
              <p className="text-center text-muted mb-0 p-3" role="status">{emptyMessage}</p>
            )}
          </div>
        </section>
      )}

      {lists !== null && (
        <details className="trash accordion accordion-item mt-4 rounded-3">
          <summary className="accordion-button fw-semibold">งานที่ลบแล้ว</summary>
          {deleteError?.list === 'deleted' && <p className="alert alert-danger mx-3 mt-3 mb-0" role="alert">{deleteError.message}</p>}
          {lists.deleted.length === 0 ? (
            <p className="accordion-body text-muted mb-0">ยังไม่มีงานที่ลบ</p>
          ) : (
            <ul className="list-group list-group-flush rounded-bottom" aria-label="งานที่ลบแล้ว">
              {lists.deleted.map((task) => (
                <li key={task.id} className="list-group-item d-flex align-items-center justify-content-between gap-3">
                  <span className="task-title">{task.title}</span>
                  <button type="button" className="btn btn-outline-danger btn-sm text-nowrap" disabled={Boolean(pending)} onClick={() => removeTask(task.id, true)}>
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
