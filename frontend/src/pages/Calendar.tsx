import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CalendarDays, Flag } from 'lucide-react';
import { useResource } from '../context';
import { Task, Overview } from '../types';
import { Badge, State, date } from '../components/ui';
export default function Calendar() {
  const r = useResource<Task[]>('/tasks?limit=200', true);
  const { data: overview } = useResource<Overview>('/workspace/overview');
  const [anchor, setAnchor] = useState(new Date());
  const [view, setView] = useState('Month');
  const today = new Date();
  const base = new Date(
    anchor.getFullYear(),
    anchor.getMonth(),
    view === 'Month' ? 1 : anchor.getDate(),
  );
  base.setDate(base.getDate() - base.getDay());
  const days = Array.from(
    { length: view === 'Month' ? 42 : 7 },
    (_, i) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + i),
  );
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const shift = (n: number) =>
    setAnchor(
      new Date(
        anchor.getFullYear(),
        anchor.getMonth() + (view === 'Month' ? n : 0),
        view === 'Month' ? 1 : anchor.getDate() + n * 7,
      ),
    );
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A LITTLE ROOM TO PLAN AHEAD</div>
          <h1>The days ahead</h1>
          <p>Deadlines, milestones, and a clear view of what’s next.</p>
        </div>
        <div className="heading-actions">
          <div className="view-switch labelled">
            {['Month', 'Week'].map((v) => (
              <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
                {v}
              </button>
            ))}
          </div>
          <button className="btn" onClick={() => setAnchor(new Date())}>
            Today
          </button>
        </div>
      </div>
      <State {...r} retry={r.reload}>
        <section className="panel calendar-panel">
          <div className="calendar-heading">
            <h2>
              <CalendarDays size={20} />
              {anchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <div>
              <button className="icon-btn" aria-label="Previous period" onClick={() => shift(-1)}>
                <ChevronLeft size={19} />
              </button>
              <button className="icon-btn" aria-label="Next period" onClick={() => shift(1)}>
                <ChevronRight size={19} />
              </button>
            </div>
          </div>
          <div className="calendar-weekdays">
            {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
              (d) => (
                <span key={d}>{d}</span>
              ),
            )}
          </div>
          <div className={'calendar-grid ' + (view === 'Week' ? 'week' : '')}>
            {days.map((d) => {
              const tasks =
                r.data?.filter((t) => t.dueDate && key(new Date(t.dueDate)) === key(d)) || [];
              const milestones =
                overview?.milestones.filter((m) => key(new Date(m.dueDate)) === key(d)) || [];
              return (
                <div
                  key={d.toISOString()}
                  className={
                    'calendar-day ' + (d.getMonth() !== anchor.getMonth() ? 'other-month' : '')
                  }
                >
                  <span className={key(d) === key(today) ? 'today' : ''}>{d.getDate()}</span>
                  {tasks.map((t) => (
                    <Link
                      key={t.id}
                      to={'/tasks/' + t.id}
                      style={{
                        background: t.project.color + '12',
                        borderLeftColor: t.project.color,
                        color: t.project.color,
                      }}
                      className={'calendar-task ' + (t.status === 'COMPLETED' ? 'completed' : '')}
                      title={t.title}
                    >
                      {t.title}
                    </Link>
                  ))}
                  {milestones.map((m) => (
                    <div className="calendar-milestone" title={m.project.name} key={m.id}>
                      <Flag size={10} />
                      {m.title}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="calendar-footer">
            <span>
              <span className="online-dot" /> Task deadlines
            </span>
            <span>
              <Flag size={12} />
              Project milestones
            </span>
            <small>Dates shown in your local time</small>
          </div>
        </section>
      </State>
    </div>
  );
}
