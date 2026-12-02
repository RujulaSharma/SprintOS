import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CalendarDays, Plus, Search, Flag, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth, useResource, useToast } from '../context';
import { Task, statusName } from '../types';
import { api, send } from '../lib/api';
import { Badge, State, Empty, date, Select } from '../components/ui';
import { TaskForm } from '../components/TaskForm';
export default function MyTasks() {
  const { user } = useAuth();
  const [tab, setTab] = useState('Upcoming');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('dueDate');
  const [priority, setPriority] = useState('');
  const [create, setCreate] = useState(false);
  const toast = useToast();
  const r = useResource<Task[]>(
    '/tasks?limit=20&page=' +
      page +
      '&assigneeId=' +
      user!.id +
      '&sort=' +
      sort +
      (tab === 'Completed'
        ? '&status=COMPLETED'
        : tab === 'Overdue'
          ? '&overdue=true'
          : '&excludeCompleted=true') +
      (q ? '&search=' + encodeURIComponent(q) : '') +
      (priority ? '&priority=' + priority : ''),
  );
  async function toggle(t: Task) {
    try {
      await api(
        '/tasks/' + t.id,
        send('PATCH', { status: t.status === 'COMPLETED' ? 'TODO' : 'COMPLETED' }),
      );
      r.reload();
      toast(t.status === 'COMPLETED' ? 'Task reopened.' : 'One more thing, done. Nice work.');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A LITTLE FOCUS GOES A LONG WAY</div>
          <h1>
            My tasks <span className="greeting-spark">✳</span>
          </h1>
          <p>Your priorities, your pace. Make room for what matters.</p>
        </div>
        {user?.role !== 'EMPLOYEE' && (
          <button className="btn primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            Create task
          </button>
        )}
      </div>
      <div className="toolbar">
        <div className="filter-tabs">
          {['Upcoming', 'Overdue', 'Completed'].map((t) => (
            <button
              key={t}
              className={tab === t ? 'active' : ''}
              onClick={() => {
                setTab(t);
                setPage(1);
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <div className="search-input compact">
            <Search size={16} />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Find a task…"
              aria-label="Find a task"
            />
          </div>
          <Select
            aria-label="Task priority"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All priorities</option>
            {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
          <Select
            aria-label="Sort tasks"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="dueDate">Due date</option>
            <option value="createdAt">Created date</option>
            <option value="position">Board position</option>
          </Select>
        </div>
      </div>
      <State {...r} retry={r.reload}>
        <div className="panel personal-tasks">
          {r.data?.length ? (
            r.data.map((t) => (
              <div className="personal-task-row" key={t.id}>
                <button
                  aria-label={t.status === 'COMPLETED' ? 'Reopen task' : 'Complete task'}
                  onClick={() => toggle(t)}
                  className={'complete-task ' + (t.status === 'COMPLETED' ? 'done' : '')}
                >
                  {t.status === 'COMPLETED' && <Check size={13} />}
                </button>
                <Link className="personal-task-name" to={'/tasks/' + t.id}>
                  <strong>{t.title}</strong>
                  <span>
                    <i style={{ background: t.project.color }} />
                    {t.project.name}
                    <small>
                      {t.project.key}-{t.number}
                    </small>
                  </span>
                </Link>
                <Badge tone="purple">{statusName[t.status]}</Badge>
                <span className={'priority-label ' + t.priority.toLowerCase()}>
                  <Flag size={12} />
                  {t.priority.toLowerCase()}
                </span>
                <span
                  className={
                    'task-date ' +
                    (t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'COMPLETED'
                      ? 'overdue'
                      : '')
                  }
                >
                  <CalendarDays size={13} />
                  {date(t.dueDate)}
                </span>
              </div>
            ))
          ) : (
            <Empty
              title={tab === 'Completed' ? 'Your wins will live here' : 'A little breathing room'}
              text={
                tab === 'Overdue'
                  ? 'No overdue tasks. You’re right where you need to be.'
                  : 'No tasks match this view.'
              }
            />
          )}
          <div className="pagination">
            <button className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft size={15} />
              Previous
            </button>
            <span>
              {r.meta?.total || 0} tasks · Page {page} of {Math.max(1, r.meta?.pages || 1)}
            </span>
            <button
              className="btn"
              disabled={page >= (r.meta?.pages || 1)}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </State>
      {create && (
        <TaskForm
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
