import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { ShieldCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth, useResource, useToast } from '../context';
import { api, send } from '../lib/api';
import { Member, Activity } from '../types';
import { Avatar, Select, State, relative, Badge } from '../components/ui';
export default function Admin() {
  const { user } = useAuth();
  const r = useResource<Member[]>('/workspace/members');
  const [audit, setAudit] = useState(false);
  const [page, setPage] = useState(1);
  const logs = useResource<Activity[]>('/workspace/audit?page=' + page);
  const toast = useToast();
  if (user?.role !== 'ADMIN') return <Navigate to="/" />;
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A LITTLE CARE BEHIND THE SCENES</div>
          <h1>Workspace administration</h1>
          <p>The right access. A clear history. A workspace you can trust.</p>
        </div>
        <span className="admin-seal">
          <ShieldCheck size={17} />
          Administrator access
        </span>
      </div>
      <div className="toolbar">
        <div className="filter-tabs">
          <button className={!audit ? 'active' : ''} onClick={() => setAudit(false)}>
            People & permissions
          </button>
          <button className={audit ? 'active' : ''} onClick={() => setAudit(true)}>
            Audit trail
          </button>
        </div>
      </div>
      {audit ? (
        <State {...logs} retry={logs.reload}>
          <section className="panel">
            <div className="panel-heading">
              <h2>The workspace story</h2>
              <Badge>Page {page}</Badge>
            </div>
            <div className="audit-list">
              {logs.data?.map((a) => (
                <div className="audit-row" key={a.id}>
                  <Avatar name={a.user.name} size="small" />
                  <div>
                    <strong>{a.user.name}</strong>
                    <p>{a.action}</p>
                    <code>{a.entityId}</code>
                  </div>
                  <small>{relative(a.createdAt)}</small>
                </div>
              ))}
            </div>
            <div className="pagination">
              <button className="btn" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft size={15} />
                Previous
              </button>
              <span>Page {page}</span>
              <button
                className="btn"
                disabled={(logs.data?.length || 0) < 30}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </section>
        </State>
      ) : (
        <State {...r} retry={r.reload}>
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Give everyone the right room to work</h2>
                <p>Admins manage the workspace. Managers lead projects. Members contribute.</p>
              </div>
            </div>
            <div className="project-table-wrap">
              <table className="project-table">
                <thead>
                  <tr>
                    <th>Teammate</th>
                    <th>Email</th>
                    <th>Account</th>
                    <th>Workspace role</th>
                  </tr>
                </thead>
                <tbody>
                  {r.data?.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <span className="member-line">
                          <Avatar name={m.name} size="small" />
                          {m.name}
                          {m.id === user.id && <small>(you)</small>}
                        </span>
                      </td>
                      <td>{m.email}</td>
                      <td>
                        <Badge tone={m.verified ? 'green' : 'orange'}>
                          {m.verified ? 'Verified' : 'Invitation pending'}
                        </Badge>
                      </td>
                      <td>
                        <Select
                          aria-label={'Role for ' + m.name}
                          value={m.role}
                          disabled={m.id === user.id}
                          onChange={async (e) => {
                            try {
                              await api(
                                '/workspace/members/' + m.id,
                                send('PATCH', { role: e.target.value }),
                              );
                              r.reload();
                              toast('Workspace role updated.');
                            } catch (e) {
                              toast((e as Error).message, 'error');
                            }
                          }}
                        >
                          <option value="ADMIN">Admin</option>
                          <option value="MANAGER">Manager</option>
                          <option value="EMPLOYEE">Member</option>
                        </Select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </State>
      )}
    </div>
  );
}
