import { useState, FormEvent } from 'react';
import { Plus, Search, Mail, Users, Clock3, CheckCheck } from 'lucide-react';
import { useAuth, useResource, useToast } from '../context';
import { api, send } from '../lib/api';
import { Avatar, Badge, Modal, Select, State, Empty } from '../components/ui';
import { Member, Overview } from '../types';
export default function Team() {
  const { user } = useAuth();
  const r = useResource<Member[]>('/workspace/members');
  const { data: overview } = useResource<Overview>('/workspace/overview');
  const teams = useResource<
    {
      id: string;
      name: string;
      department: string;
      members: { user: { id: string; name: string } }[];
    }[]
  >('/workspace/teams');
  const [q, setQ] = useState('');
  const [invite, setInvite] = useState(false);
  const [create, setCreate] = useState(false);
  const [tab, setTab] = useState('Members');
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">GOOD WORK IS A TEAM SPORT</div>
          <h1>
            Better, together <span className="greeting-spark">✳</span>
          </h1>
          <p>A little connection. A shared sense of possibility.</p>
        </div>
        <div className="heading-actions">
          {user?.role === 'ADMIN' && (
            <button className="btn" onClick={() => setCreate(true)}>
              <Users size={16} />
              Create team
            </button>
          )}
          {user?.role !== 'EMPLOYEE' && (
            <button className="btn primary" onClick={() => setInvite(true)}>
              <Plus size={16} />
              Invite teammate
            </button>
          )}
        </div>
      </div>
      <div className="team-summary">
        <div>
          <span className="stat-icon purple">
            <Users size={20} />
          </span>
          <span>
            <strong>{r.data?.length || 0}</strong>
            <small>People, one shared direction</small>
          </span>
        </div>
        <div>
          <span className="stat-icon green">
            <CheckCheck size={20} />
          </span>
          <span>
            <strong>{overview?.stats.completed || 0}</strong>
            <small>Tasks completed together</small>
          </span>
        </div>
        <div>
          <span className="stat-icon orange">
            <Clock3 size={20} />
          </span>
          <span>
            <strong>{overview?.workload.reduce((s, m) => s + m.hours, 0) || 0}h</strong>
            <small>Estimated work ahead</small>
          </span>
        </div>
      </div>
      <div className="toolbar">
        <div className="filter-tabs">
          {['Members', 'Teams', 'Workload'].map((t) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="search-input compact">
          <Search size={16} />
          <input
            aria-label="Search teammates"
            placeholder="Find a teammate…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      <State {...r} retry={r.reload}>
        {tab === 'Teams' ? (
          <div className="project-grid">
            {teams.data?.map((t) => (
              <article className="panel team-card" key={t.id}>
                <span className="project-icon large">
                  <Users size={24} />
                </span>
                <h2>{t.name}</h2>
                <Badge tone="purple">{t.department}</Badge>
                <p>{t.members.length} people, moving together</p>
                <div className="avatar-group">
                  {t.members.map((m) => (
                    <Avatar name={m.user.name} key={m.user.id} size="small" />
                  ))}
                </div>
              </article>
            ))}
          </div>
        ) : tab === 'Workload' ? (
          <div className="panel workload-table">
            <div className="panel-heading">
              <h2>A healthy balance</h2>
              <span className="subtle-label">40-hour reference capacity</span>
            </div>
            {overview?.workload
              .filter((m) => m.name.toLowerCase().includes(q.toLowerCase()))
              .map((m) => (
                <div className="workload-full-row" key={m.id}>
                  <Avatar name={m.name} />
                  <span>
                    <strong>{m.name}</strong>
                    <small>
                      {m.assigned - m.completed} open tasks · {m.completed} completed
                    </small>
                  </span>
                  <div className="progress-track">
                    <i
                      style={{
                        width: Math.min((m.hours / 40) * 100, 100) + '%',
                        background: m.hours > 40 ? '#d69a5d' : '#8e81df',
                      }}
                    />
                  </div>
                  <strong>{m.hours}h</strong>
                  <Badge tone={m.hours > 40 ? 'orange' : 'green'}>
                    {m.hours > 40 ? 'Over capacity' : 'Balanced'}
                  </Badge>
                </div>
              ))}
          </div>
        ) : (
          <div className="member-grid">
            {r.data
              ?.filter(
                (m) =>
                  m.name.toLowerCase().includes(q.toLowerCase()) ||
                  m.email.toLowerCase().includes(q.toLowerCase()),
              )
              .map((m) => {
                const load = overview?.workload.find((w) => w.id === m.id);
                return (
                  <article className="member-card" key={m.id}>
                    <div className="member-card-top">
                      <Avatar name={m.name} size="large" />
                      <Badge
                        tone={
                          m.role === 'ADMIN' ? 'purple' : m.role === 'MANAGER' ? 'blue' : 'neutral'
                        }
                      >
                        {m.role === 'ADMIN' ? 'Admin' : m.role === 'MANAGER' ? 'Manager' : 'Member'}
                      </Badge>
                    </div>
                    <h2>
                      {m.name}
                      {m.id === user?.id && <small> (you)</small>}
                    </h2>
                    <a className="member-email" href={'mailto:' + m.email}>
                      <Mail size={13} />
                      {m.email}
                    </a>
                    <div className="member-stats">
                      <span>
                        <strong>{load?.assigned || 0}</strong>Assigned
                      </span>
                      <span>
                        <strong>{load?.completed || 0}</strong>Completed
                      </span>
                      <span>
                        <strong>{load?.hours || 0}h</strong>Work ahead
                      </span>
                    </div>
                    <div className="member-card-footer">
                      <span className={m.verified ? 'member-active' : 'member-pending'}>
                        <i />
                        {m.verified ? 'Active in workspace' : 'Invitation pending'}
                      </span>
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </State>
      {invite && (
        <InviteForm
          onClose={() => setInvite(false)}
          onSaved={() => {
            setInvite(false);
            r.reload();
          }}
        />
      )}
      {create && (
        <TeamForm
          members={r.data || []}
          onClose={() => setCreate(false)}
          onSaved={() => {
            setCreate(false);
            teams.reload();
            setTab('Teams');
          }}
        />
      )}
    </div>
  );
}
function InviteForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api(
        '/workspace/members/invite',
        send('POST', Object.fromEntries(new FormData(e.currentTarget))),
      );
      toast(r.data.message);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Make room for someone great" onClose={onClose}>
      <form className="modal-content form-stack" onSubmit={submit}>
        <p className="muted">Invite a teammate to share the progress.</p>
        <label>
          Full name
          <input name="name" placeholder="Sophie Chen" required minLength={2} />
        </label>
        <label>
          Email address
          <input type="email" name="email" placeholder="sophie@company.com" required />
        </label>
        <label>
          Workspace role
          <Select name="role">
            <option value="EMPLOYEE">Member — contribute to assigned tasks</option>
            {user?.role === 'ADMIN' && (
              <>
                <option value="MANAGER">Manager — manage projects and tasks</option>
                <option value="ADMIN">Admin — manage the workspace</option>
              </>
            )}
          </Select>
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send invitation'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function TeamForm({
  members,
  onClose,
  onSaved,
}: {
  members: Member[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await api(
        '/workspace/teams',
        send('POST', {
          name: f.get('name'),
          department: f.get('department'),
          memberIds: f.getAll('members'),
        }),
      );
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Create a team" onClose={onClose}>
      <form className="modal-content form-stack" onSubmit={submit}>
        <label>
          Team name
          <input name="name" placeholder="Product & Design" required minLength={2} />
        </label>
        <label>
          Department
          <input name="department" placeholder="Product" required minLength={2} />
        </label>
        <label>Bring people together</label>
        {members.map((m) => (
          <label className="checkbox-label" key={m.id}>
            <input name="members" type="checkbox" value={m.id} />
            <Avatar name={m.name} size="tiny" />
            {m.name}
          </label>
        ))}
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            Create team
          </button>
        </div>
      </form>
    </Modal>
  );
}
