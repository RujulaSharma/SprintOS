import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Plus,
  Search,
  SlidersHorizontal,
  MessageSquare,
  Paperclip,
  CalendarDays,
  Flag,
  GripVertical,
  Settings,
  Check,
  LayoutList,
  Columns3,
} from 'lucide-react';
import { useAuth, useResource, useToast } from '../context';
import { api, send } from '../lib/api';
import { Avatar, Badge, Empty, Select, State, date, Modal } from '../components/ui';
import { TaskForm } from '../components/TaskForm';
import { ProjectForm } from './Projects';
import { Project, Task, Status, statuses, statusName } from '../types';
const colors: Record<Status, string> = {
  BACKLOG: '#a5a7b2',
  TODO: '#839cce',
  IN_PROGRESS: '#8d7ce0',
  IN_REVIEW: '#dbb265',
  COMPLETED: '#69ad93',
};
export default function Board() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const [project, setProject] = useState(id || '');
  useEffect(() => {
    setProject(id || '');
  }, [id]);
  const [q, setQ] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [filters, setFilters] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  const [view, setView] = useState('board');
  const [moving, setMoving] = useState(false);
  const toast = useToast();
  const { data: projects, reload: reloadProjects } = useResource<Project[]>('/projects');
  const { data: members } = useResource<{ id: string; name: string }[]>('/workspace/members');
  const r = useResource<Task[]>(
    '/tasks?limit=200' +
      (project ? '&projectId=' + project : '') +
      (priority ? '&priority=' + priority : '') +
      (assignee ? '&assigneeId=' + assignee : ''),
    true,
  );
  const p = projects?.find((p) => p.id === project);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const tasks = r.data?.filter((t) => t.title.toLowerCase().includes(q.toLowerCase()));
  async function move(e: DragEndEvent) {
    if (!e.over || !tasks || moving) return;
    const task = tasks.find((t) => t.id === e.active.id);
    if (!task) return;
    const target = tasks.find((t) => t.id === e.over!.id);
    const status =
      target?.status || (statuses.includes(e.over.id as Status) ? (e.over.id as Status) : null);
    if (!status) return;
    const column = tasks
      .filter((t) => t.status === status && t.id !== task.id)
      .sort((a, b) => a.position - b.position);
    const index = target ? column.findIndex((t) => t.id === target.id) : column.length;
    const before = column[index - 1]?.position ?? (column[0]?.position ?? 0) - 2000;
    const after = column[index]?.position ?? before + 2000;
    setMoving(true);
    try {
      await api('/tasks/' + task.id, send('PATCH', { status, position: (before + after) / 2 }));
      await r.reload();
      toast('Moved to ' + statusName[status].toLowerCase() + '.');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setMoving(false);
    }
  }
  return (
    <div className="page board-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">MAKE THE NEXT MOVE</div>
          <h1>
            {p?.name || 'Your work, in motion'}
            {p && <span className="heading-count">{p.key}</span>}
          </h1>
          <p>{p?.description || 'From a little idea to a job well done. Keep it all moving.'}</p>
        </div>
        <div className="heading-actions">
          {p && (
            <button className="btn" onClick={() => setDetails(true)}>
              Project details
            </button>
          )}
          {p && user?.role !== 'EMPLOYEE' && (
            <button
              className="icon-btn"
              aria-label="Project settings"
              onClick={() => setEditing(true)}
            >
              <Settings size={19} />
            </button>
          )}
          {user?.role !== 'EMPLOYEE' && (
            <button className="btn primary" onClick={() => setAdding('TODO')}>
              <Plus size={17} />
              Create task
            </button>
          )}
        </div>
      </div>
      <div className="toolbar board-toolbar">
        <div className="toolbar-left">
          <div className="view-switch labelled">
            <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')}>
              <Columns3 size={16} />
              Board
            </button>
            <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>
              <LayoutList size={16} />
              List
            </button>
          </div>
          <Select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            aria-label="Filter project"
          >
            <option value="">All projects</option>
            {projects
              ?.filter((p) => p.status !== 'ARCHIVED')
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </Select>
        </div>
        <div className="toolbar-right">
          <div className="search-input compact">
            <Search size={16} />
            <input
              aria-label="Search tasks"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tasks…"
            />
          </div>
          <button
            className={`btn ${filters ? 'selected' : ''}`}
            onClick={() => setFilters((v) => !v)}
          >
            <SlidersHorizontal size={15} />
            Filters
            {(priority || assignee) && (
              <span className="filter-count">{Number(!!priority) + Number(!!assignee)}</span>
            )}
          </button>
        </div>
      </div>
      {filters && (
        <div className="filter-bar">
          <Select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            aria-label="Priority"
          >
            <option value="">All priorities</option>
            {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
          <Select
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            aria-label="Assignee"
          >
            <option value="">All assignees</option>
            {members?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
          <button
            className="text-button"
            onClick={() => {
              setPriority('');
              setAssignee('');
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      <State {...r} retry={r.reload}>
        {view === 'board' ? (
          <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={move}>
            <div className="kanban-board" aria-busy={moving}>
              {statuses.map((s) => (
                <Column
                  key={s}
                  status={s}
                  tasks={tasks?.filter((t) => t.status === s) || []}
                  highlight={params.get('status') === s}
                  onAdd={user?.role !== 'EMPLOYEE' ? () => setAdding(s) : undefined}
                />
              ))}
            </div>
          </DndContext>
        ) : (
          <div className="panel task-list">
            {tasks?.length ? (
              tasks.map((t) => (
                <Link key={t.id} to={'/tasks/' + t.id} className="task-list-row">
                  <span
                    className="status-circle"
                    style={{
                      borderColor: colors[t.status],
                      background: t.status === 'COMPLETED' ? colors[t.status] : 'transparent',
                    }}
                  >
                    {t.status === 'COMPLETED' && <Check size={12} />}
                  </span>
                  <span className="task-list-key">
                    {t.project.key}-{t.number}
                  </span>
                  <strong>{t.title}</strong>
                  <Badge tone={t.status === 'COMPLETED' ? 'green' : 'purple'}>
                    {statusName[t.status]}
                  </Badge>
                  <Badge
                    tone={
                      t.priority === 'URGENT' ? 'red' : t.priority === 'HIGH' ? 'orange' : 'neutral'
                    }
                  >
                    {t.priority.toLowerCase()}
                  </Badge>
                  <span className="list-date">{date(t.dueDate)}</span>
                  {t.assignee && <Avatar name={t.assignee.name} size="tiny" />}
                </Link>
              ))
            ) : (
              <Empty title="No tasks match these filters" />
            )}
          </div>
        )}
      </State>
      {adding && (
        <TaskForm
          status={adding}
          projectId={project || undefined}
          onClose={() => setAdding(null)}
          onSaved={() => {
            setAdding(null);
            r.reload();
          }}
        />
      )}
      {editing && p && (
        <ProjectForm
          project={p}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            reloadProjects();
          }}
        />
      )}
      {details && p && (
        <ProjectDetails
          project={p}
          onClose={() => setDetails(false)}
          onSaved={() => {
            setDetails(false);
            reloadProjects();
          }}
        />
      )}
      <div className="board-footnote">
        <span className="live-dot" />
        Changes sync across your team in real time
        <span>Drag to move · Open a card for the details</span>
      </div>
    </div>
  );
}
function Column({
  status,
  tasks,
  onAdd,
  highlight,
}: {
  status: Status;
  tasks: Task[];
  onAdd?: () => void;
  highlight: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      className={`kanban-column ${isOver ? 'drag-over' : ''} ${highlight ? 'highlight' : ''}`}
    >
      <div className="column-heading">
        <span className="column-dot" style={{ background: colors[status] }} />
        <h2>{statusName[status]}</h2>
        <span className="column-count">{tasks.length}</span>
        {onAdd && (
          <button className="icon-btn" aria-label={'Add to ' + statusName[status]} onClick={onAdd}>
            <Plus size={16} />
          </button>
        )}
      </div>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="column-cards">
          {tasks.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </div>
      </SortableContext>
      {onAdd && (
        <button className="add-task" onClick={onAdd}>
          <Plus size={15} />
          Add task
        </button>
      )}
      {!tasks.length && <div className="column-empty">A little room for what’s next.</div>}
    </section>
  );
}
function TaskCard({ task: t }: { task: Task }) {
  const { user } = useAuth();
  const draggable = user?.role !== 'EMPLOYEE' || user.id === t.assigneeId;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: t.id,
    disabled: !draggable,
  });
  const overdue = t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'COMPLETED';
  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      className="task-card"
    >
      <div className="task-card-top">
        <span>
          {t.project.key}-{t.number}
        </span>
        {draggable && (
          <button
            {...attributes}
            {...listeners}
            className="drag-handle"
            aria-label={'Move ' + t.title}
          >
            <GripVertical size={15} />
          </button>
        )}
      </div>
      <Link to={'/tasks/' + t.id} className="task-title">
        {t.title}
      </Link>
      <div className="task-labels">
        {t.labels.slice(0, 2).map((l) => (
          <span key={l.label.id} style={{ background: l.label.color + '15', color: l.label.color }}>
            {l.label.name}
          </span>
        ))}
        <span className={'priority-label ' + t.priority.toLowerCase()}>
          <Flag size={10} />
          {t.priority[0] + t.priority.slice(1).toLowerCase()}
        </span>
      </div>
      {t._count.subtasks > 0 && (
        <div className="checklist-summary">
          <SquareIcon />
          Checklist <span>{t._count.subtasks} items</span>
        </div>
      )}
      <div className="task-card-footer">
        <span className={`task-date ${overdue ? 'overdue' : ''}`}>
          <CalendarDays size={12} />
          {date(t.dueDate)}
        </span>
        <span className="task-meta">
          {t._count.comments > 0 && (
            <span>
              <MessageSquare size={12} />
              {t._count.comments}
            </span>
          )}
          {t._count.attachments > 0 && (
            <span>
              <Paperclip size={12} />
              {t._count.attachments}
            </span>
          )}
        </span>
        {t.assignee && <Avatar name={t.assignee.name} size="tiny" />}
      </div>
    </article>
  );
}
function SquareIcon() {
  return (
    <span className="tiny-square">
      <Check size={9} />
    </span>
  );
}
function ProjectDetails({
  project: p,
  onClose,
  onSaved,
}: {
  project: Project;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const r = useResource<any>('/projects/' + p.id);
  const { data: members } = useResource<{ id: string; name: string }[]>('/workspace/members');
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  async function action(path: string, method: string, body?: unknown) {
    try {
      await api('/projects/' + p.id + path, send(method, body));
      toast('Project updated.');
      r.reload();
      if (!path) onSaved();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }
  return (
    <Modal title="Project details" onClose={onClose}>
      <div className="modal-content form-stack">
        <h2>{p.name}</h2>
        <p className="muted">{p.description}</p>
        <div className="detail-summary">
          <span>{p.progress}% complete</span>
          <span>{p._count.tasks} tasks</span>
          <span>Target: {date(p.endDate)}</span>
        </div>
        <h3>Project team</h3>
        {r.data?.members?.map((m: any) => (
          <div className="member-line" key={m.user.id}>
            <Avatar name={m.user.name} size="small" />
            <span>{m.user.name}</span>
            <Badge>{m.isManager ? 'Project manager' : 'Member'}</Badge>
          </div>
        ))}
        {user?.role !== 'EMPLOYEE' && (
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              action('/members', 'POST', {
                userId: f.get('userId'),
                isManager: f.get('isManager') === 'on',
              });
            }}
          >
            <Select name="userId" required>
              <option value="">Add member…</option>
              {members?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <label className="checkbox-label">
              <input type="checkbox" name="isManager" />
              Manager
            </label>
            <button className="btn">Add</button>
          </form>
        )}
        <h3>Milestones</h3>
        {r.data?.milestones?.map((m: any) => (
          <label className="checklist-item" key={m.id}>
            <input
              type="checkbox"
              checked={m.completed}
              disabled={user?.role === 'EMPLOYEE'}
              onChange={() => action('/milestones/' + m.id, 'PATCH', { completed: !m.completed })}
            />
            <span>{m.title}</span>
            <small>{date(m.dueDate)}</small>
          </label>
        ))}
        {user?.role !== 'EMPLOYEE' && (
          <>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                action('/milestones', 'POST', {
                  title: f.get('title'),
                  dueDate: new Date(String(f.get('dueDate')) + 'T12:00:00').toISOString(),
                });
                e.currentTarget.reset();
              }}
            >
              <div className="form-row">
                <input name="title" placeholder="New milestone" required minLength={2} />
                <input name="dueDate" type="date" required />
              </div>
              <button className="btn">Add milestone</button>
            </form>
            <div className="danger-zone">
              <h3>Project lifecycle</h3>
              <p>Archive a project to keep its history, or permanently delete it and its tasks.</p>
              <div className="heading-actions">
                <button
                  className="btn"
                  onClick={() =>
                    action('', 'PATCH', { status: p.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED' })
                  }
                >
                  {p.status === 'ARCHIVED' ? 'Restore project' : 'Archive project'}
                </button>
                <button className="btn danger" onClick={() => setConfirm(true)}>
                  Delete project
                </button>
              </div>
              {confirm && (
                <div className="form-error">
                  Delete {p.name} and all of its tasks? This cannot be undone.
                  <button className="btn danger" onClick={() => action('', 'DELETE')}>
                    Confirm deletion
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
