import { FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronLeft,
  Pencil,
  Trash2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Flag,
  Clock3,
  CalendarDays,
  Link2,
  Download,
} from 'lucide-react';
import { useAuth, useResource, useToast } from '../context';
import { api, send, download } from '../lib/api';
import { Task, Activity, statuses, statusName } from '../types';
import { Avatar, Badge, State, Select, Modal, date, relative } from '../components/ui';
import { TaskForm } from '../components/TaskForm';
export default function TaskDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const r = useResource<Task>('/tasks/' + id);
  const { data: all } = useResource<Task[]>('/tasks?limit=200', true);
  const history = useResource<Activity[]>('/tasks/' + id + '/activity');
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [comment, setComment] = useState('');
  const toast = useToast();
  const navigate = useNavigate();
  const t = r.data;
  const manager = user?.role !== 'EMPLOYEE';
  const canEdit = manager || t?.assigneeId === user?.id;
  async function action(path: string, method: string, body?: unknown) {
    setBusy(true);
    try {
      await api('/tasks/' + id + path, send(method, body));
      r.reload();
      window.dispatchEvent(new Event('workspace-updated'));
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function postComment(e: FormEvent) {
    e.preventDefault();
    if (await action('/comments', 'POST', { content: comment })) setComment('');
  }
  return (
    <div className="page task-detail-page">
      <Link to="/board" className="back-link">
        <ChevronLeft size={15} />
        Back to board
      </Link>
      <State {...r} retry={r.reload}>
        {t && (
          <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">
                  {t.project.name} <span>/</span> {t.project.key}-{t.number}
                </div>
                <h1>{t.title}</h1>
              </div>
              {manager && (
                <div className="heading-actions">
                  <button className="btn" onClick={() => setEdit(true)}>
                    <Pencil size={15} />
                    Edit task
                  </button>
                  <button
                    className="icon-btn danger-text"
                    aria-label="Delete task"
                    onClick={() => setConfirm(true)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              )}
            </div>
            <div className="task-detail-grid">
              <div>
                <section className="panel detail-description">
                  <div className="panel-heading">
                    <h2>About this task</h2>
                  </div>
                  <p>
                    {t.description ||
                      'No description yet. Add a little context to get everyone aligned.'}
                  </p>
                  <div className="task-labels">
                    {t.labels.map((l) => (
                      <Badge key={l.label.id} tone="purple">
                        {l.label.name}
                      </Badge>
                    ))}
                  </div>
                  {manager && (
                    <form
                      className="inline-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        action('/labels', 'POST', { name: f.get('name') });
                        e.currentTarget.reset();
                      }}
                    >
                      <input
                        name="name"
                        placeholder="Add a label…"
                        aria-label="Label name"
                        required
                        maxLength={40}
                      />
                      <button className="btn small">Add label</button>
                    </form>
                  )}
                </section>
                <section className="panel checklist-panel">
                  <div className="panel-heading">
                    <h2>
                      Checklist{' '}
                      <Badge>
                        {t.subtasks?.filter((s) => s.completed).length || 0}/
                        {t.subtasks?.length || 0}
                      </Badge>
                    </h2>
                  </div>
                  <div className="progress-track">
                    <i
                      style={{
                        width:
                          (t.subtasks?.length
                            ? (t.subtasks.filter((s) => s.completed).length / t.subtasks.length) *
                              100
                            : 0) + '%',
                      }}
                    />
                  </div>
                  {t.subtasks?.map((s) => (
                    <label
                      className={'checklist-item ' + (s.completed ? 'checked' : '')}
                      key={s.id}
                    >
                      <input
                        disabled={!canEdit || busy}
                        type="checkbox"
                        checked={s.completed}
                        onChange={() =>
                          action('/subtasks/' + s.id, 'PATCH', { completed: !s.completed })
                        }
                      />
                      <span>{s.title}</span>
                    </label>
                  ))}
                  {canEdit && (
                    <form
                      className="inline-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        action('/subtasks', 'POST', { title: f.get('title') });
                        e.currentTarget.reset();
                      }}
                    >
                      <Plus size={16} />
                      <input
                        name="title"
                        placeholder="Add a checklist item…"
                        required
                        minLength={2}
                        aria-label="Checklist item"
                      />
                      <button className="btn small" disabled={busy}>
                        Add item
                      </button>
                    </form>
                  )}
                </section>
                <section className="panel attachments-panel">
                  <div className="panel-heading">
                    <h2>
                      <Paperclip size={16} />
                      Attachments
                    </h2>
                    <span className="subtle-label">Up to 5 MB per file</span>
                  </div>
                  {t.attachments?.map((f) => (
                    <button
                      className="file-item"
                      key={f.id}
                      onClick={() =>
                        download('/tasks/' + id + '/attachments/' + f.id, f.name).catch((e) =>
                          toast(e.message, 'error'),
                        )
                      }
                    >
                      <Paperclip size={17} />
                      <span>
                        {f.name}
                        <small>{Math.ceil(f.size / 1024)} KB</small>
                      </span>
                      <Download size={16} />
                    </button>
                  ))}
                  <label className="upload-area">
                    <Plus size={18} />
                    <strong>{busy ? 'Uploading…' : 'Add a file to the conversation'}</strong>
                    <span>PNG, JPEG, PDF, TXT, or CSV</span>
                    <input
                      type="file"
                      disabled={busy}
                      accept=".png,.jpg,.jpeg,.pdf,.txt,.csv"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setBusy(true);
                        const f = new FormData();
                        f.append('file', file);
                        try {
                          await api('/tasks/' + id + '/attachments', { method: 'POST', body: f });
                          r.reload();
                          toast('File attached.');
                        } catch (e) {
                          toast((e as Error).message, 'error');
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </label>
                </section>
                <section className="panel comments-panel">
                  <div className="panel-heading">
                    <h2>
                      <MessageSquare size={17} />
                      The conversation <Badge>{t.comments?.length || 0}</Badge>
                    </h2>
                  </div>
                  {t.comments?.map((c) => (
                    <div className="comment" key={c.id}>
                      <Avatar name={c.user.name} size="small" />
                      <div>
                        <strong>{c.user.name}</strong>
                        <small>{relative(c.createdAt)}</small>
                        <p>{c.content}</p>
                      </div>
                    </div>
                  ))}
                  <form className="comment-form" onSubmit={postComment}>
                    <Avatar name={user!.name} size="small" />
                    <div>
                      <textarea
                        placeholder="Share an update, ask a question… Use @Full Name to mention a teammate."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        required
                        maxLength={10000}
                      />
                      <button className="btn primary small" disabled={busy || !comment.trim()}>
                        <Send size={14} />
                        Post comment
                      </button>
                    </div>
                  </form>
                </section>
              </div>
              <aside className="detail-sidebar">
                <section className="panel">
                  <h2>The details</h2>
                  <label>
                    Status
                    <Select
                      value={t.status}
                      disabled={!canEdit || busy}
                      onChange={(e) => action('', 'PATCH', { status: e.target.value })}
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {statusName[s]}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <div className="detail-field">
                    <span>Assignee</span>
                    <div>
                      {t.assignee ? (
                        <>
                          <Avatar name={t.assignee.name} size="small" />
                          {t.assignee.name}
                        </>
                      ) : (
                        'Unassigned'
                      )}
                    </div>
                  </div>
                  <div className="detail-field">
                    <span>Priority</span>
                    <div>
                      <Flag size={15} />
                      <Badge
                        tone={
                          t.priority === 'URGENT'
                            ? 'red'
                            : t.priority === 'HIGH'
                              ? 'orange'
                              : 'neutral'
                        }
                      >
                        {t.priority.toLowerCase()}
                      </Badge>
                    </div>
                  </div>
                  <div className="detail-field">
                    <span>Due date</span>
                    <div>
                      <CalendarDays size={15} />
                      {date(t.dueDate)}
                    </div>
                  </div>
                  <div className="detail-field">
                    <span>Time estimate</span>
                    <div>
                      <Clock3 size={15} />
                      {t.estimatedHours} hours
                    </div>
                  </div>
                  <div className="detail-field">
                    <span>Time logged</span>
                    <div>{t.actualHours} hours</div>
                  </div>
                  {canEdit && (
                    <form
                      className="inline-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        action('', 'PATCH', { actualHours: Number(f.get('hours')) });
                      }}
                    >
                      <input
                        type="number"
                        name="hours"
                        min="0"
                        max="10000"
                        step="0.5"
                        aria-label="Total actual hours"
                        defaultValue={t.actualHours}
                      />
                      <button className="btn small" disabled={busy}>
                        Log total hours
                      </button>
                    </form>
                  )}
                </section>
                <section className="panel dependencies-panel">
                  <h2>
                    <Link2 size={16} />
                    Dependencies
                  </h2>
                  <p className="muted">The steps that come before this one.</p>
                  {t.dependencies?.map((d) => (
                    <div className="dependency-row" key={d.dependsOn.id}>
                      <Link to={'/tasks/' + d.dependsOn.id}>
                        {d.dependsOn.title}
                        <small>{statusName[d.dependsOn.status]}</small>
                      </Link>
                      {manager && (
                        <button
                          aria-label="Remove dependency"
                          className="icon-btn"
                          onClick={() => action('/dependencies/' + d.dependsOn.id, 'DELETE')}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                  {!t.dependencies?.length && <p className="muted">No blockers. Room to move.</p>}
                  {manager && (
                    <Select
                      value=""
                      aria-label="Add blocking task"
                      disabled={busy}
                      onChange={(e) => {
                        if (e.target.value)
                          action('/dependencies', 'POST', { dependsOnId: e.target.value });
                      }}
                    >
                      <option value="">Add dependency…</option>
                      {all
                        ?.filter(
                          (a) =>
                            a.id !== t.id && !t.dependencies?.some((d) => d.dependsOn.id === a.id),
                        )
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.project.key}-{a.number}: {a.title}
                          </option>
                        ))}
                    </Select>
                  )}
                </section>
                <section className="panel task-history">
                  <h2>A little trail of progress</h2>
                  {history.error && <p className="form-error">{history.error}</p>}
                  {history.data?.map((a) => (
                    <div className="history-item" key={a.id}>
                      <strong>{a.user.name}</strong>
                      <p>{a.action}</p>
                      <small>{relative(a.createdAt)}</small>
                    </div>
                  ))}
                  {!history.loading && !history.data?.length && (
                    <p className="muted">Task updates will appear here.</p>
                  )}
                </section>
                <div className="detail-tip">
                  <span>✦</span>
                  <p>A little context helps everyone do their best work.</p>
                </div>
              </aside>
            </div>
            {edit && (
              <TaskForm
                task={t}
                onClose={() => setEdit(false)}
                onSaved={() => {
                  setEdit(false);
                  r.reload();
                }}
              />
            )}
            {confirm && (
              <Modal title="Delete this task?" onClose={() => setConfirm(false)}>
                <div className="modal-content">
                  <p>
                    This permanently removes “{t.title}”, its comments, and its checklist. This
                    cannot be undone.
                  </p>
                  <div className="modal-footer">
                    <button className="btn" onClick={() => setConfirm(false)}>
                      Keep task
                    </button>
                    <button
                      className="btn danger"
                      disabled={busy}
                      onClick={async () => {
                        if (await action('', 'DELETE')) {
                          toast('Task deleted.');
                          navigate('/board');
                        }
                      }}
                    >
                      Delete task
                    </button>
                  </div>
                </div>
              </Modal>
            )}
          </>
        )}
      </State>
    </div>
  );
}
