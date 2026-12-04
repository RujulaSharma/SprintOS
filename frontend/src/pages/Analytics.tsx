import { Download, FileText, ChartNoAxesCombined, CheckCheck, Clock3, Users } from 'lucide-react';
import { useResource, useToast } from '../context';
import { Overview, Project, statusName } from '../types';
import { State, Avatar, Badge, Empty, date } from '../components/ui';
import { ProgressChart, StatusChart, WorkloadChart, chartColors } from '../components/charts';
import { download } from '../lib/api';
export default function Analytics() {
  const r = useResource<Overview>('/workspace/overview');
  const { data: projects } = useResource<Project[]>('/projects');
  const toast = useToast();
  const d = r.data;
  async function pdf() {
    if (!d) return;
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF();
      doc.setFontSize(25);
      doc.text('SprintOS | Workspace report', 18, 25);
      doc.setFontSize(11);
      doc.text('Generated ' + new Date().toLocaleString(), 18, 37);
      let y = 52;
      for (const [key, value] of Object.entries(d.stats)) {
        doc.text(`${key.replace(/([A-Z])/g, ' $1')}: ${value}`, 18, y);
        y += 8;
      }
      y += 12;
      doc.setFontSize(16);
      doc.text('Team workload', 18, y);
      y += 12;
      doc.setFontSize(11);
      for (const m of d.workload) {
        if (y > 275) {
          doc.addPage();
          y = 22;
        }
        doc.text(
          `${m.name}: ${m.assigned} assigned | ${m.completed} completed | ${m.hours}h remaining`,
          18,
          y,
        );
        y += 9;
      }
      doc.save('sprintos-report.pdf');
      toast('Report downloaded.');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">TURN ACTIVITY INTO CLARITY</div>
          <h1>A little perspective</h1>
          <p>Understand the momentum. Make space for what comes next.</p>
        </div>
        <div className="heading-actions">
          <button
            className="btn"
            onClick={() =>
              download('/workspace/reports/csv', 'sprintos-report.csv').catch((e) =>
                toast(e.message, 'error'),
              )
            }
          >
            <Download size={16} />
            Export CSV
          </button>
          <button className="btn primary" onClick={pdf} disabled={!d}>
            <FileText size={16} />
            Download report
          </button>
        </div>
      </div>
      <State {...r} retry={r.reload}>
        {d && (
          <>
            <div className="stats-grid">
              {[
                {
                  label: 'Completion rate',
                  value: d.stats.completionRate + '%',
                  Icon: ChartNoAxesCombined,
                  color: 'purple',
                },
                {
                  label: 'Tasks completed',
                  value: d.stats.completed,
                  Icon: CheckCheck,
                  color: 'green',
                },
                { label: 'Overdue tasks', value: d.stats.overdue, Icon: Clock3, color: 'orange' },
                { label: 'Team members', value: d.workload.length, Icon: Users, color: 'blue' },
              ].map((s) => (
                <article key={s.label} className={'stat-card ' + s.color}>
                  <div className="stat-top">
                    <span>{s.label}</span>
                    <span className="stat-icon">
                      <s.Icon size={19} />
                    </span>
                  </div>
                  <strong className="stat-number">{s.value}</strong>
                  <p className="stat-detail">Across your workspace</p>
                </article>
              ))}
            </div>
            <div className="analytics-grid">
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Completion trends</h2>
                    <p>Your last six months, in perspective.</p>
                  </div>
                </div>
                <div className="progress-chart">
                  <ProgressChart data={d.trend} />
                </div>
                <div className="chart-legend">
                  <span>
                    <i style={{ background: '#7b71df' }} />
                    Completed
                  </span>
                  <span>
                    <i style={{ background: '#bbc3d5' }} />
                    Created
                  </span>
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Work, shared</h2>
                    <p>Assigned and completed tasks by teammate.</p>
                  </div>
                </div>
                <WorkloadChart data={d.workload} />
              </section>
              <section className="panel analytics-distribution">
                <div className="panel-heading">
                  <div>
                    <h2>The shape of your work</h2>
                    <p>Where things stand right now.</p>
                  </div>
                </div>
                <StatusChart data={d.statuses} total={d.stats.tasks} />
                <div className="status-legend">
                  {d.statuses.map((s, i) => (
                    <div key={s.name}>
                      <span>
                        <i style={{ background: chartColors[i] }} />
                        {statusName[s.name]}
                      </span>
                      <strong>{s.value}</strong>
                    </div>
                  ))}
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Project completion</h2>
                    <p>The big picture, project by project.</p>
                  </div>
                </div>
                <div className="analytics-projects">
                  {projects?.map((p) => (
                    <div key={p.id}>
                      <span>
                        <i style={{ background: p.color }} />
                        {p.name}
                        <strong>{p.progress}%</strong>
                      </span>
                      <div className="progress-track">
                        <i style={{ background: p.color, width: p.progress + '%' }} />
                      </div>
                      <small>
                        {p._count.tasks} tasks · {p.status.toLowerCase().replace('_', ' ')}
                      </small>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>A healthy team, a healthy pace</h2>
                  <p>Workload, capacity, and tasks that need a little attention.</p>
                </div>
              </div>
              <div className="project-table-wrap">
                <table className="project-table">
                  <thead>
                    <tr>
                      <th>Teammate</th>
                      <th>Assigned</th>
                      <th>Completed</th>
                      <th>Overdue</th>
                      <th>Work ahead</th>
                      <th>Capacity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.workload.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <span className="member-line">
                            <Avatar name={m.name} size="small" />
                            {m.name}
                          </span>
                        </td>
                        <td>{m.assigned}</td>
                        <td>{m.completed}</td>
                        <td>
                          <Badge tone={m.overdue ? 'orange' : 'green'}>{m.overdue}</Badge>
                        </td>
                        <td>{m.hours}h</td>
                        <td>
                          <Badge tone={m.hours > 40 ? 'orange' : 'green'}>
                            {m.hours > 40 ? 'Over capacity' : 'Balanced'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </State>
    </div>
  );
}
