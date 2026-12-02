import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  FolderKanban,
  CalendarDays,
  ChevronRight,
  LayoutGrid,
  List,
} from 'lucide-react';
import { useAuth, useResource, useToast } from '../context';
import { api, send } from '../lib/api';
import { Avatar, Badge, Empty, Modal, Select, State, date } from '../components/ui';
import { Project } from '../types';
export default function Projects() {
  const r = useResource<Project[]>('/projects');
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('ALL');
  const [create, setCreate] = useState(false);
  const [view, setView] = useState('grid');
  const projects = r.data?.filter(
    (p) =>
      (status === 'ALL' ? p.status !== 'ARCHIVED' : p.status === status) &&
      p.name.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A PLACE FOR EVERY BIG IDEA</div>
          <h1>
            Projects <span className="heading-count">{r.data?.length || 0}</span>
          </h1>
          <p>Bring the big picture into focus. One project at a time.</p>
        </div>
        {user?.role !== 'EMPLOYEE' && (
          <button className="btn primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            New project
          </button>
        )}
      </div>
      <div className="toolbar">
        <div className="filter-tabs">
          {['ALL', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'].map((s) => (
            <button key={s} className={status === s ? 'active' : ''} onClick={() => setStatus(s)}>
              {s === 'ALL'
                ? 'All projects'
                : s === 'ACTIVE'
                  ? 'In progress'
                  : s === 'ON_HOLD'
                    ? 'On hold'
                    : s[0] + s.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <div className="search-input compact">
            <Search size={16} />
            <input
              aria-label="Search projects"
              placeholder="Search projects…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="view-switch">
            <button
              className={view === 'grid' ? 'active' : ''}
              aria-label="Grid view"
              onClick={() => setView('grid')}
            >
              <LayoutGrid size={16} />
            </button>
            <button
              className={view === 'list' ? 'active' : ''}
              aria-label="List view"
              onClick={() => setView('list')}
            >
              <List size={17} />
            </button>
          </div>
        </div>
      </div>
      <State {...r} retry={r.reload}>
        {projects?.length ? (
          <div className={`project-grid ${view === 'list' ? 'list-view' : ''}`}>
            {projects.map((p) => (
              <Link to={'/projects/' + p.id} key={p.id} className="project-card">
                <div className="project-card-top">
                  <span
                    className="project-icon large"
                    style={{ background: p.color + '18', color: p.color }}
                  >
                    <FolderKanban size={25} />
                  </span>
                  <Badge
                    tone={
                      p.status === 'COMPLETED'
                        ? 'green'
                        : p.status === 'ACTIVE'
                          ? 'purple'
                          : 'orange'
                    }
                  >
                    {p.status === 'ACTIVE'
                      ? 'In progress'
                      : p.status.toLowerCase().replace('_', ' ')}
                  </Badge>
                </div>
                <span className="project-key">{p.key}</span>
                <h2>{p.name}</h2>
                <p>{p.description || 'A new project, full of possibility.'}</p>
                <div className="project-card-progress">
                  <span>
                    Progress <strong>{p.progress}%</strong>
                  </span>
                  <div className="progress-track">
                    <i style={{ width: p.progress + '%', background: p.color }} />
                  </div>
                  <small>{p._count.tasks} tasks across your board</small>
                </div>
                <div className="project-card-footer">
                  <div className="avatar-group">
                    {p.members.slice(0, 4).map((m) => (
                      <Avatar name={m.user.name} size="tiny" key={m.user.id} />
                    ))}
                  </div>
                  <span>
                    <CalendarDays size={13} />
                    {date(p.endDate)}
                  </span>
                  <ChevronRight size={15} />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Empty
            title={q ? 'No matching projects' : 'Your next big idea starts here'}
            text={
              q ? 'Try another search.' : 'Create a project and give your team a shared direction.'
            }
          />
        )}
      </State>
      {create && (
        <ProjectForm
          onClose={() => setCreate(false)}
          onSaved={() => {
            setCreate(false);
            r.reload();
          }}
        />
      )}
    </div>
  );
}
export function ProjectForm({
  onClose,
  onSaved,
  project,
}: {
  onClose: () => void;
  onSaved: () => void;
  project?: Project;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(
        '/projects' + (project ? '/' + project.id : ''),
        send(project ? 'PATCH' : 'POST', {
          ...f,
          endDate: f.endDate ? new Date(String(f.endDate) + 'T12:00:00').toISOString() : null,
        }),
      );
      toast(project ? 'Project updated.' : 'Your next chapter has a home.');
      onSaved();
      window.dispatchEvent(new Event('workspace-updated'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={project ? 'Edit project' : 'A new project'} onClose={onClose}>
      <form onSubmit={submit} className="modal-content form-stack">
        <p className="muted">Give your team a clear direction and a little room to create.</p>
        <label>
          Project name
          <input
            name="name"
            defaultValue={project?.name}
            placeholder="Something worth working on"
            required
            minLength={2}
          />
        </label>
        <div className="form-row">
          <label>
            Project key
            <input
              name="key"
              defaultValue={project?.key}
              placeholder="WEB"
              required
              pattern="[A-Z]{2,8}"
              maxLength={8}
              title="2–8 uppercase letters"
            />
          </label>
          <label>
            Color
            <Select name="color" defaultValue={project?.color || '#7871e8'}>
              <option value="#7871e8">Indigo</option>
              <option value="#52a497">Sage</option>
              <option value="#d69a5d">Amber</option>
              <option value="#7f9dcc">Blue</option>
              <option value="#c77e9e">Rose</option>
            </Select>
          </label>
        </div>
        <label>
          Description
          <textarea
            rows={4}
            name="description"
            defaultValue={project?.description}
            placeholder="What are we making, and why does it matter?"
          />
        </label>
        <div className="form-row">
          <label>
            Target date
            <input type="date" name="endDate" defaultValue={project?.endDate?.slice(0, 10)} />
          </label>
          <label>
            Status
            <Select name="status" defaultValue={project?.status || 'ACTIVE'}>
              {['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'].map((s) => (
                <option key={s} value={s}>
                  {s.toLowerCase().replace('_', ' ')}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button className="btn" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : project ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
