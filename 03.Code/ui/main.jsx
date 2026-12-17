import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

function TaskListApp() {
  const [lists, setLists] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [title, setTitle] = useState('');
  const [pending, setPending] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState('');
  const [deleteError, setDeleteError] = useState(null);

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

  async function mutate({ action, path = '', method, newTitle, failure, onError, onSuccess }) {
    if (pending || lists === null) return;

    setPending(action);
    onError('');
    try {
      const options = { method };
      if (newTitle !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify({ title: newTitle });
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
      action: 'add', method: 'POST', newTitle: title,
      failure: 'เพิ่มงานไม่สำเร็จ ลองอีกครั้ง', onError: setSubmitError,
      onSuccess: (task) => {
        setLists((current) => ({ ...current, active: [task, ...current.active] }));
        setTitle('');
      },
    });
  }

  function saveEdit(event) {
    event.preventDefault();
    void mutate({
      action: 'edit', path: `/${editing.id}`, method: 'PATCH', newTitle: editing.title,
      failure: 'แก้ไขงานไม่สำเร็จ ลองอีกครั้ง', onError: setEditError,
      onSuccess: (updated) => {
        setLists((current) => ({
          ...current,
          active: current.active.map((task) => task.id === updated.id ? updated : task),
        }));
        setEditing(null);
      },
    });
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
        <label htmlFor="task-title">ชื่องาน</label>
        <div className="form-row">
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
      {lists?.active.length === 0 && <p className="list-message" role="status">ยังไม่มีงาน</p>}
      {lists?.active.length > 0 && (
        <ul className="task-list" aria-label="งานทั้งหมด">
          {lists.active.map((task) => (
            <li key={task.id} className="task-row">
              {editing?.id === task.id ? (
                <form className="task-edit" onSubmit={saveEdit}>
                  <label htmlFor="edit-task-title">ชื่อใหม่</label>
                  <input
                    id="edit-task-title"
                    autoFocus
                    value={editing.title}
                    readOnly={pending === 'edit'}
                    aria-invalid={Boolean(editError)}
                    aria-describedby={editError ? 'edit-task-error' : undefined}
                    onChange={(event) => {
                      setEditing({ id: task.id, title: event.target.value });
                      setEditError('');
                    }}
                  />
                  {editError && <p id="edit-task-error" className="error" role="alert">{editError}</p>}
                  <div className="task-actions">
                    <button type="submit" disabled={Boolean(pending)}>บันทึก</button>
                    <button type="button" className="secondary" disabled={Boolean(pending)} onClick={() => setEditing(null)}>
                      ยกเลิก
                    </button>
                  </div>
                </form>
              ) : <span className="task-title">{task.title}</span>}
              <span className={task.completed ? 'status completed' : 'status'}>
                {task.completed ? 'เสร็จแล้ว' : 'ยังไม่เสร็จ'}
              </span>
              {editing?.id !== task.id && (
                <div className="task-actions">
                  <button type="button" className="secondary" disabled={Boolean(pending) || Boolean(editing)} onClick={() => {
                    setEditError('');
                    setEditing({ id: task.id, title: task.title });
                  }}>แก้ไข</button>
                  <button type="button" className="danger" disabled={Boolean(pending)} onClick={() => removeTask(task.id, false)}>
                    ลบ
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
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
