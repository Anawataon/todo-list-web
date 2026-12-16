import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

function TaskListApp() {
  const [tasks, setTasks] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadTasks() {
      try {
        const response = await fetch('/api/tasks', { signal: controller.signal });
        if (!response.ok) {
          throw new Error('Unable to load tasks');
        }
        setTasks(await response.json());
      } catch {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      }
    }

    void loadTasks();
    return () => controller.abort();
  }, [reload]);

  async function addTask(event) {
    event.preventDefault();
    if (saving || tasks === null) return;

    setSaving(true);
    setSubmitError('');
    try {
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (response.status === 400) {
        const { message } = await response.json();
        setSubmitError(message);
        return;
      }
      if (!response.ok) throw new Error('Unable to create task');

      const task = await response.json();
      setTasks((current) => [task, ...current]);
      setTitle('');
    } catch {
      setSubmitError('เพิ่มงานไม่สำเร็จ ลองอีกครั้ง');
    } finally {
      setSaving(false);
    }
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
            readOnly={saving}
            aria-invalid={Boolean(submitError)}
            aria-describedby={submitError ? 'task-error' : undefined}
          />
          <button type="submit" disabled={saving || tasks === null}>
            {saving ? 'กำลังเพิ่ม…' : 'เพิ่มงาน'}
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
      {!loadFailed && tasks === null && <p className="list-message" role="status">กำลังโหลดรายการงาน…</p>}
      {tasks?.length === 0 && <p className="list-message" role="status">ยังไม่มีงาน</p>}
      {tasks?.length > 0 && (
        <ul className="task-list" aria-label="งานทั้งหมด">
          {tasks.map((task) => (
            <li key={task.id} className="task-row">
              <span className="task-title">{task.title}</span>
              <span className={task.completed ? 'status completed' : 'status'}>
                {task.completed ? 'เสร็จแล้ว' : 'ยังไม่เสร็จ'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<TaskListApp />);
