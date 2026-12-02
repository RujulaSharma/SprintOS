import { Link } from 'react-router-dom';
import {
  Plus,
  CalendarDays,
  ChevronRight,
  FolderKanban,
  CheckCheck,
  ListTodo,
  Clock3,
  ArrowUpRight,
  MoreHorizontal,
  ArrowDownToLine,
  Sparkles,
  Flag,
  Check,
} from 'lucide-react';
import { useAuth, useResource, useToast } from '../context';
import { Avatar, Badge, date, relative, State, Empty } from '../components/ui';
import { ProgressChart, StatusChart, chartColors } from '../components/charts';
import { Overview, Project, statusName } from '../types';
import { download } from '../lib/api';
export default function Dashboard({ onCreate }: { onCreate: () => void }) {
  const { user } = useAuth();
  const resource = useResource<Overview>('/workspace/overview');
  const { data: projects } = useResource<Project[]>('/projects');
  const toast = useToast();
  const d = resource.data;
  const today = new Date();
  const hour = today.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <div className="page dashboard-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="online-dot" /> YOUR WORKSPACE, AT A GLANCE
          </div>
          <h1>
            {greeting}, {user?.name.split(' ')[0]} <span className="greeting-spark">✳</span>
          </h1>
          <p>Here’s what’s moving. Let’s make good things happen.</p>
        </div>
        <div className="heading-actions">
          <span className="date-chip">
            <CalendarDays size={15} />
            {date(today.toISOString(), {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
          {user?.role !== 'EMPLOYEE' && (
            <button className="btn primary" onClick={onCreate}>
              <Plus size={17} />
              Create task
            </button>
          )}
        </div>
      </div>
      <State {...resource} retry={resource.reload}>
        {d && (
          <>
            <div className="overview-tabs">
              <span>
                Overview <span className="tab-count">{d.stats.activeProjects}</span>
              </span>
              <Link to="/analytics">Performance</Link>
              <div className="tabs-trailing">
                <span className="live-dot" />
                Live workspace data
                <button
                  className="text-button"
                  onClick={() =>
                    download('/workspace/reports/csv', 'taskflow-report.csv').catch((e) =>
                      toast(e.message, 'error'),
                    )
                  }
                >
                  <ArrowDownToLine size={14} />
                  Export
                </button>
              </div>
            </div>
            <div className="stats-grid">
              {[
                {
                  label: 'Total projects',
                  value: d.stats.projects,
                  detail: `${d.stats.activeProjects} projects in motion`,
                  Icon: FolderKanban,
                  color: 'purple',
                  tag: 'Across your workspace',
                },
                {
                  label: 'Completed tasks',
                  value: d.stats.completed,
                  detail: `${d.stats.completionRate}% of all tasks`,
                  Icon: CheckCheck,
                  color: 'green',
                  tag: 'Every step counts',
                },
                {
                  label: 'Pending tasks',
                  value: d.stats.pending,
                  detail: 'A little focus goes a long way',
                  Icon: ListTodo,
                  color: 'blue',
                  tag: 'Let’s keep things moving',
                },
                {
                  label: 'Overdue tasks',
                  value: d.stats.overdue,
                  detail: d.stats.overdue
                    ? 'Ready for a little attention'
                    : 'Everything is on schedule',
                  Icon: Clock3,
                  color: 'orange',
                  tag: 'Keep an eye on these',
                },
              ].map(({ label, value, detail, Icon, color, tag }) => (
                <article className={`stat-card ${color}`} key={label}>
                  <div className="stat-top">
                    <span>{label}</span>
                    <span className="stat-icon">
                      <Icon size={19} />
                    </span>
                  </div>
                  <div className="stat-number">
                    {value}
                    <span>{tag}</span>
                  </div>
                  <div className="stat-detail">
                    <span className={`stat-indicator ${color}`}>
                      <ArrowUpRight size={13} />
                    </span>
                    {detail}
                  </div>
                </article>
              ))}
            </div>
            <div className="dashboard-charts">
              <section className="panel progress-panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Progress over time <span className="panel-dot" />
                    </h2>
                    <p>Small steps. Meaningful momentum.</p>
                  </div>
                  <span className="period-label">Last 6 months</span>
                </div>
                <div className="chart-legend">
                  <span>
                    <i style={{ background: '#7b71df' }} />
                    Completed tasks
                  </span>
                  <span>
                    <i style={{ background: '#bbc3d5' }} />
                    Created tasks
                  </span>
                </div>
                <div className="progress-chart">
                  <ProgressChart data={d.trend} />
                </div>
                <div className="chart-footer">
                  <Sparkles size={14} />
                  {d.stats.completed
                    ? `${d.stats.completed} tasks completed. Look how far you’ve come.`
                    : 'Your progress story starts with the first completed task.'}
                </div>
              </section>
              <section className="panel status-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Task distribution</h2>
                    <p>A little perspective on your pipeline.</p>
                  </div>
                  <Link className="icon-btn" aria-label="View board" to="/board">
                    <MoreHorizontal size={19} />
                  </Link>
                </div>
                <StatusChart data={d.statuses} total={d.stats.tasks} />
                <div className="status-legend">
                  {d.statuses.map((s, i) => (
                    <Link to={'/board?status=' + s.name} key={s.name}>
                      <span>
                        <i style={{ background: chartColors[i] }} />
                        {statusName[s.name]}
                      </span>
                      <strong>{s.value}</strong>
                      <small>
                        {d.stats.tasks ? Math.round((s.value / d.stats.tasks) * 100) : 0}%
                      </small>
                    </Link>
                  ))}
                </div>
              </section>
            </div>
            <section className="panel projects-panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    Projects in motion{' '}
                    <Badge tone="purple">
                      {projects?.filter((p) => p.status !== 'ARCHIVED').length || 0} projects
                    </Badge>
                  </h2>
                  <p>A shared direction. A clear next step.</p>
                </div>
                <Link className="text-button" to="/projects">
                  View all projects
                  <ChevronRight size={15} />
                </Link>
              </div>
              {projects?.length ? (
                <div className="project-table-wrap">
                  <table className="project-table">
                    <thead>
                      <tr>
                        <th>Project name</th>
                        <th>Status</th>
                        <th>Progress</th>
                        <th>Team</th>
                        <th>Due date</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {projects
                        .filter((p) => p.status !== 'ARCHIVED')
                        .slice(0, 4)
                        .map((p) => (
                          <tr key={p.id}>
                            <td>
                              <Link className="project-name-cell" to={'/projects/' + p.id}>
                                <span
                                  className="project-icon"
                                  style={{ background: p.color + '18', color: p.color }}
                                >
                                  <FolderKanban size={19} />
                                </span>
                                <span>
                                  <strong>{p.name}</strong>
                                  <small>
                                    {p._count.tasks} tasks · {p.key}
                                  </small>
                                </span>
                              </Link>
                            </td>
                            <td>
                              <Badge
                                tone={
                                  p.status === 'COMPLETED'
                                    ? 'green'
                                    : p.status === 'ON_HOLD'
                                      ? 'orange'
                                      : 'purple'
                                }
                              >
                                <span className="badge-dot" />
                                {p.status === 'ACTIVE'
                                  ? 'In progress'
                                  : p.status === 'ON_HOLD'
                                    ? 'On hold'
                                    : 'Completed'}
                              </Badge>
                            </td>
                            <td>
                              <div className="table-progress">
                                <div className="progress-track">
                                  <i style={{ width: p.progress + '%', background: p.color }} />
                                </div>
                                <span>{p.progress}%</span>
                              </div>
                            </td>
                            <td>
                              <div className="avatar-group">
                                {p.members.slice(0, 3).map((m) => (
                                  <Avatar key={m.user.id} name={m.user.name} size="tiny" />
                                ))}
                                {p.members.length > 3 && (
                                  <span className="avatar-more">+{p.members.length - 3}</span>
                                )}
                              </div>
                            </td>
                            <td className="table-date">
                              <CalendarDays size={13} />
                              {date(p.endDate)}
                            </td>
                            <td>
                              <Link
                                to={'/projects/' + p.id}
                                className="icon-btn"
                                aria-label={'Open ' + p.name}
                              >
                                <ChevronRight size={16} />
                              </Link>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty
                  title="A fresh page for your next big idea"
                  action={
                    <Link to="/projects" className="btn">
                      Create a project
                    </Link>
                  }
                />
              )}
            </section>
            <div className="dashboard-bottom">
              <section className="panel activity-panel">
                <div className="panel-heading">
                  <div>
                    <h2>The latest, together</h2>
                    <p>Good work leaves a little trail.</p>
                  </div>
                  <span className="subtle-label">Recent activity</span>
                </div>
                <div className="activity-list">
                  {d.activity.length ? (
                    d.activity.slice(0, 4).map((a) => (
                      <div className="activity-row" key={a.id}>
                        <Avatar name={a.user.name} size="small" />
                        <div>
                          <p>
                            <strong>{a.user.name}</strong> {a.action}
                          </p>
                          <small>{relative(a.createdAt)}</small>
                        </div>
                        <span className="activity-tick">
                          <Check size={12} />
                        </span>
                      </div>
                    ))
                  ) : (
                    <Empty
                      title="Your story starts here"
                      text="Project and task updates will appear here."
                    />
                  )}
                </div>
              </section>
              <section className="panel workload-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Team workload</h2>
                    <p>Finding a healthy balance.</p>
                  </div>
                  <Link className="icon-btn" to="/team" aria-label="View team">
                    <ArrowUpRight size={18} />
                  </Link>
                </div>
                <div className="workload-list">
                  {d.workload.slice(0, 4).map((m) => (
                    <div className="workload-row" key={m.id}>
                      <Avatar name={m.name} size="tiny" />
                      <span>{m.name.split(' ')[0]}</span>
                      <div className="progress-track">
                        <i
                          style={{
                            width: Math.min((m.hours / 40) * 100, 100) + '%',
                            background: m.hours > 40 ? '#d9a064' : '#9a90e6',
                          }}
                        />
                      </div>
                      <small>
                        {m.hours}h <span>/ 40h</span>
                      </small>
                    </div>
                  ))}
                </div>
                <div className="workload-note">
                  <span className="live-dot" />
                  Based on estimated hours for open tasks
                </div>
              </section>
            </div>
            <div className="dashboard-note">
              <span>✦</span> A little clarity makes room for great work.
            </div>
          </>
        )}
      </State>
    </div>
  );
}
