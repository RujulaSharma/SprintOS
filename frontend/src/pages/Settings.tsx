import { FormEvent, useState } from 'react';
import { UserRound, Building2, LockKeyhole, Bell, Palette, Check, Sun, Moon } from 'lucide-react';
import { useAuth, useToast } from '../context';
import { api, send } from '../lib/api';
import { Avatar, Badge } from '../components/ui';
export default function SettingsPage({ profile = false }: { profile?: boolean }) {
  const { user, reload, logout } = useAuth();
  const [tab, setTab] = useState(profile ? 'Profile' : 'Workspace');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const tabs = [
    { name: 'Profile', Icon: UserRound },
    { name: 'Workspace', Icon: Building2 },
    { name: 'Security', Icon: LockKeyhole },
    { name: 'Notifications', Icon: Bell },
    { name: 'Appearance', Icon: Palette },
  ];
  async function save(path: string, body: unknown) {
    setBusy(true);
    setError('');
    try {
      await api('/workspace/' + path, send(path === 'password' ? 'POST' : 'PATCH', body));
      if (path === 'password') {
        await logout();
        toast('Password updated. Sign in with your new password.');
        return;
      }
      await reload();
      toast('All saved. A little more you.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>, path: string) {
    e.preventDefault();
    save(path, Object.fromEntries(new FormData(e.currentTarget)));
  }
  return (
    <div className="page settings-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">MAKE YOURSELF AT HOME</div>
          <h1>{profile ? 'Your corner of the workspace' : 'A workspace that feels right'}</h1>
          <p>A few thoughtful settings. A better everyday experience.</p>
        </div>
      </div>
      <div className="settings-layout">
        <nav className="settings-nav">
          {tabs.map(({ name, Icon }) => (
            <button
              key={name}
              className={tab === name ? 'active' : ''}
              onClick={() => {
                setTab(name);
                setError('');
              }}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <section className="panel settings-content">
          {tab === 'Profile' && (
            <>
              <h2>The person behind the progress</h2>
              <p className="muted">Let your teammates know who you are.</p>
              <div className="profile-overview">
                <Avatar name={user!.name} size="large" />
                <span>
                  <strong>{user!.name}</strong>
                  <small>{user!.email}</small>
                </span>
                <Badge tone="purple">{user!.role.toLowerCase()}</Badge>
              </div>
              <form className="form-stack" onSubmit={(e) => submit(e, 'profile')}>
                <label>
                  Full name
                  <input
                    name="name"
                    defaultValue={user!.name}
                    required
                    minLength={2}
                    maxLength={80}
                  />
                </label>
                <label>
                  Email address
                  <input value={user!.email} disabled />
                  <small>Email is your verified account identity.</small>
                </label>
                <div className="modal-footer">
                  <button className="btn primary" disabled={busy}>
                    Save profile
                  </button>
                </div>
              </form>
            </>
          )}
          {tab === 'Workspace' && (
            <>
              <h2>A shared place to do great work</h2>
              <p className="muted">The basics of your team’s home base.</p>
              <form className="form-stack" onSubmit={(e) => submit(e, 'organization')}>
                <label>
                  Workspace name
                  <input
                    name="name"
                    defaultValue={user!.organization.name}
                    required
                    minLength={2}
                    disabled={user!.role !== 'ADMIN'}
                  />
                </label>
                <label>
                  Workspace ID
                  <input value={user!.organization.id} disabled />
                </label>
                <div className="settings-info">
                  <Building2 size={20} />
                  <p>
                    Projects, people, and data stay inside your organization. Only administrators
                    can update workspace settings.
                  </p>
                </div>
                {user!.role === 'ADMIN' && (
                  <div className="modal-footer">
                    <button className="btn primary" disabled={busy}>
                      Save workspace
                    </button>
                  </div>
                )}
              </form>
            </>
          )}
          {tab === 'Security' && (
            <>
              <h2>A little peace of mind</h2>
              <p className="muted">Keep your account protected with a strong, unique password.</p>
              <form className="form-stack" onSubmit={(e) => submit(e, 'password')}>
                <label>
                  Current password
                  <input
                    name="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <label>
                  New password
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                    maxLength={128}
                  />
                  <small>At least 10 characters. Make it something only you know.</small>
                </label>
                <div className="settings-info">
                  <LockKeyhole size={20} />
                  <p>
                    Changing your password signs out your active sessions. You’ll sign in again with
                    your new password.
                  </p>
                </div>
                <div className="modal-footer">
                  <button className="btn primary" disabled={busy}>
                    Update password
                  </button>
                </div>
              </form>
            </>
          )}
          {tab === 'Notifications' && (
            <>
              <h2>A little less noise</h2>
              <p className="muted">Choose your notification preferences.</p>
              {[
                {
                  key: 'taskNotifications' as const,
                  title: 'Task notifications',
                  text: 'Show assignment and mention updates in your inbox.',
                },
              ].map((item) => (
                <label className="preference-row" key={item.key}>
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.text}</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    disabled={busy}
                    checked={user!.preferences[item.key] !== false}
                    onChange={(e) =>
                      save('profile', {
                        preferences: { ...user!.preferences, [item.key]: e.target.checked },
                      })
                    }
                  />
                </label>
              ))}
              <p className="settings-info">
                Account verification and password recovery emails are always sent for account
                security.
              </p>
            </>
          )}
          {tab === 'Appearance' && (
            <>
              <h2>A different kind of light</h2>
              <p className="muted">Choose the view that feels best for you.</p>
              <div className="theme-cards">
                {[
                  { theme: 'light', Icon: Sun, title: 'Light & clear' },
                  { theme: 'dark', Icon: Moon, title: 'Calm after hours' },
                ].map(({ theme, Icon, title }) => (
                  <button
                    key={theme}
                    className={
                      'theme-card ' +
                      theme +
                      ' ' +
                      ((user!.preferences.theme || 'light') === theme ? 'selected' : '')
                    }
                    onClick={() => {
                      document.documentElement.dataset.theme = theme;
                      localStorage.setItem('taskflow-theme', theme);
                      save('profile', { preferences: { ...user!.preferences, theme } });
                    }}
                    disabled={busy}
                  >
                    <div className="theme-preview">
                      <i />
                      <span>
                        <b />
                        <b />
                        <b />
                      </span>
                    </div>
                    <span>
                      <Icon size={17} />
                      {title}
                      {(user!.preferences.theme || 'light') === theme && <Check size={16} />}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {busy && (
            <p className="muted" role="status">
              Saving your changes…
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
