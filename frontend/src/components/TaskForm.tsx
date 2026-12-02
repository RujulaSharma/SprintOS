import { FormEvent, useState } from 'react';
import { api, send } from '../lib/api';
import { useResource, useToast } from '../context';
import { Modal, Select } from './ui';
import { Member, Project, Task, statuses, statusName } from '../types';
export function TaskForm({
  onClose,
  onSaved,
  projectId,
  task,
  status,
}: {
  onClose: () => void;
  onSaved: () => void;
  projectId?: string;
  task?: Task;
  status?: string;
}) {
  const { data: projects } = useResource<Project[]>('/projects');
  const { data: members } = useResource<Member[]>('/workspace/members');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const body = {
      ...f,
      assigneeId: f.assigneeId || null,
      dueDate: f.dueDate ? new Date(String(f.dueDate) + 'T12:00:00').toISOString() : null,
      estimatedHours: Number(f.estimatedHours),
      actualHours: Number(f.actualHours || 0),
    };
    if (task) delete (body as Record<string, unknown>).projectId;
    try {
      await api(task ? '/tasks/' + task.id : '/tasks', send(task ? 'PATCH' : 'POST', body));
      toast(task ? 'Task updated.' : 'A new task, a little more clarity.');
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={task ? 'Edit task' : 'Create a task'} onClose={onClose}>
      <form className="modal-content form-stack" onSubmit={submit}>
        <p className="muted">Give your next step a name and a place to start.</p>
        <label>
          Task title
          <input
            autoFocus
            name="title"
            placeholder="What needs to get done?"
            defaultValue={task?.title}
            required
            minLength={2}
            maxLength={200}
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            placeholder="A little context goes a long way…"
            rows={3}
            defaultValue={task?.description}
          />
        </label>
        <div className="form-row">
          <label>
            Project
            <Select
              name="projectId"
              defaultValue={task?.projectId || projectId || ''}
              disabled={!!task}
              required
            >
              <option value="" disabled>
                Select project
              </option>
              {projects
                ?.filter((p) => p.status !== 'ARCHIVED')
                .map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </label>
          <label>
            Assignee
            <Select name="assigneeId" defaultValue={task?.assigneeId || ''}>
              <option value="">Unassigned</option>
              {members?.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="form-row">
          <label>
            Status
            <Select name="status" defaultValue={task?.status || status || 'TODO'}>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {statusName[s]}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Priority
            <Select name="priority" defaultValue={task?.priority || 'MEDIUM'}>
              {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => (
                <option key={p} value={p}>
                  {p[0] + p.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="form-row">
          <label>
            Due date
            <input type="date" name="dueDate" defaultValue={task?.dueDate?.slice(0, 10)} />
          </label>
          <label>
            Estimate (hours)
            <input
              type="number"
              name="estimatedHours"
              min="0"
              max="10000"
              step="0.5"
              defaultValue={task?.estimatedHours || 0}
            />
          </label>
          {task && (
            <label>
              Actual hours
              <input
                type="number"
                name="actualHours"
                min="0"
                max="10000"
                step="0.5"
                defaultValue={task.actualHours}
              />
            </label>
          )}
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : task ? 'Save changes' : 'Create task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
