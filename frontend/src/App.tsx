import { useEffect, useState, lazy, Suspense } from 'react';
import { Navigate, Route, Routes, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  SquareCheckBig,
  Columns3,
  Users,
  CalendarDays,
  ChartNoAxesCombined,
  Bell,
  Settings,
  ChevronsUpDown,
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Command,
  ShieldCheck,
  HelpCircle,
  Check,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth, useResource, useToast } from './context';
import { api, send } from './lib/api';
import { Avatar, Modal } from './components/ui';
import { TaskForm } from './components/TaskForm';
import { AuthPage, Landing } from './pages/Auth';
import type { Notice } from './types';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Projects = lazy(() => import('./pages/Projects'));
const Board = lazy(() => import('./pages/Board'));
const MyTasks = lazy(() => import('./pages/MyTasks'));
const Team = lazy(() => import('./pages/Team'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Analytics = lazy(() => import('./pages/Analytics'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Admin = lazy(() => import('./pages/Admin'));
const TaskDetails = lazy(() => import('./pages/TaskDetails'));
const nav = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/my-tasks', label: 'My tasks', icon: SquareCheckBig },
  { to: '/board', label: 'Kanban board', icon: Columns3 },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/analytics', label: 'Analytics & reports', icon: ChartNoAxesCombined },
];
export function App() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="boot">
        <Brand />
        <div className="loading-line" />
        <p>Getting your workspace ready…</p>
      </div>
    );
  return (
    <Routes>
      <Route path="/welcome" element={<Landing />} />
      {['login', 'register', 'forgot', 'reset', 'verify', 'resend-verification'].map((mode) => (
        <Route
          key={mode}
          path={'/' + mode}
          element={user && mode === 'login' ? <Navigate to="/" /> : <AuthPage mode={mode} />}
        />
      ))}
      <Route path="/*" element={user ? <Workspace /> : <Navigate to="/login" replace />} />
    </Routes>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <span className="brand-symbol">
        <Check size={20} strokeWidth={3} />
      </span>
      TaskFlow<span className="brand-period">.</span>
    </span>
  );
}
function Workspace() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [create, setCreate] = useState(false);
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);
  const { data: notices } = useResource<Notice[]>('/workspace/notifications');
  const unread = notices?.filter((n) => !n.read).length || 0;
  const title =
    nav.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))
      ?.label ||
    {
      notifications: 'Notifications',
      settings: 'Settings',
      profile: 'My profile',
      admin: 'Administration',
      tasks: 'Task details',
    }[location.pathname.split('/')[1]] ||
    'Workspace';
  useEffect(() => {
    setMobile(false);
  }, [location.pathname]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearch((s) => !s);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  return (
    <div className={`app-shell ${collapsed ? 'collapsed' : ''} ${mobile ? 'mobile-open' : ''}`}>
      {mobile && (
        <button
          className="sidebar-scrim"
          aria-label="Close menu"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="sidebar">
        <Link to="/" className="brand-link">
          <Brand />
        </Link>
        <button className="workspace-switch" onClick={() => navigate('/settings')}>
          <span className="workspace-monogram">
            a<span>✦</span>
          </span>
          <span className="sidebar-text">
            <strong>{user!.organization.name}</strong>
            <small>
              Pro workspace <span className="pro-badge">PRO</span>
            </small>
          </span>
          <ChevronsUpDown size={15} />
        </button>
        <div className="nav-label sidebar-text">WORKSPACE</div>
        <nav>
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink to={to} end={to === '/'} key={to} title={collapsed ? label : undefined}>
              <Icon size={19} />
              <span className="sidebar-text">{label}</span>
              {to === '/my-tasks' && <span className="nav-dot sidebar-text" />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-tip sidebar-text">
            <span className="tip-icon">✦</span>
            <strong>A little more room to grow</strong>
            <p>
              Thoughtful tools.
              <br />
              Better work, together.
            </p>
            <Link to="/settings">
              Workspace settings <Settings size={13} />
            </Link>
          </div>
          <nav>
            <NavLink to="/notifications">
              <Bell size={18} />
              <span className="sidebar-text">Notifications</span>
              {unread > 0 && <span className="nav-count sidebar-text">{unread}</span>}
            </NavLink>
            {user!.role === 'ADMIN' && (
              <NavLink to="/admin">
                <ShieldCheck size={18} />
                <span className="sidebar-text">Administration</span>
              </NavLink>
            )}
            <NavLink to="/settings">
              <Settings size={18} />
              <span className="sidebar-text">Settings</span>
            </NavLink>
            <button onClick={() => setHelp(true)}>
              <HelpCircle size={18} />
              <span className="sidebar-text">Help & getting started</span>
            </button>
          </nav>
          <div className="sidebar-user">
            <Link to="/profile">
              <Avatar name={user!.name} />
              <span className="sidebar-text">
                <strong>{user!.name}</strong>
                <small>
                  {user!.role === 'ADMIN'
                    ? 'Workspace admin'
                    : user!.role === 'MANAGER'
                      ? 'Project manager'
                      : 'Team member'}
                </small>
              </span>
            </Link>
            <button
              aria-label="Sign out"
              className="icon-btn"
              onClick={() => logout().catch((e) => toast(e.message, 'error'))}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-btn desktop-toggle"
              aria-label="Toggle sidebar"
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <button
              className="icon-btn mobile-toggle"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <PanelLeftOpen size={20} />
            </button>
            <span className="crumb-workspace">Workspace</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <button className="search-trigger" onClick={() => setSearch(true)}>
              <Search size={16} />
              <span>Search anything…</span>
              <kbd>⌘ K</kbd>
            </button>
            <button
              className="icon-btn theme-toggle"
              aria-label="Toggle theme"
              onClick={() => {
                const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
                document.documentElement.dataset.theme = theme;
                localStorage.setItem('taskflow-theme', theme);
                api(
                  '/workspace/profile',
                  send('PATCH', { preferences: { ...user!.preferences, theme } }),
                ).catch((e) => toast(e.message, 'error'));
              }}
            >
              {document.documentElement.dataset.theme === 'dark' ? (
                <Sun size={18} />
              ) : (
                <Moon size={18} />
              )}
            </button>
            <Link
              to="/notifications"
              className="icon-btn notification-icon"
              aria-label={`${unread} unread notifications`}
            >
              <Bell size={19} />
              {unread > 0 && <i />}
            </Link>
            <span className="top-divider" />
            <Link to="/profile">
              <Avatar name={user!.name} size="small" />
            </Link>
          </div>
        </header>
        <main>
          <Suspense
            fallback={
              <div className="skeleton-grid">
                {[1, 2, 3, 4].map((i) => (
                  <div className="skeleton" key={i} />
                ))}
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<Dashboard onCreate={() => setCreate(true)} />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:id" element={<Board />} />
              <Route path="/board" element={<Board />} />
              <Route path="/tasks/:id" element={<TaskDetails />} />
              <Route path="/my-tasks" element={<MyTasks />} />
              <Route path="/team" element={<Team />} />
              <Route path="/calendar" element={<Calendar />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/profile" element={<SettingsPage profile />} />
              <Route path="/admin" element={<Admin />} />
              <Route
                path="*"
                element={
                  <div className="not-found">
                    <span>404</span>
                    <h1>This page wandered off.</h1>
                    <p>Let’s get you back into flow.</p>
                    <Link className="btn primary" to="/">
                      Back to overview
                    </Link>
                  </div>
                }
              />
            </Routes>
          </Suspense>
        </main>
        <footer className="app-footer">
          <span>
            <span className="online-dot" /> A little clarity. A lot of possibility.
          </span>
          <span>Made for work that matters.</span>
        </footer>
      </div>
      {create && (
        <TaskForm
          onClose={() => setCreate(false)}
          onSaved={() => {
            setCreate(false);
            window.dispatchEvent(new Event('workspace-updated'));
          }}
        />
      )}
      {search && <SearchDialog onClose={() => setSearch(false)} />}
      {help && (
        <Modal title="Welcome to TaskFlow" onClose={() => setHelp(false)}>
          <div className="modal-content help-content">
            <span className="eyebrow">MAKE ROOM FOR GREAT WORK</span>
            <h2>Your team’s next chapter starts here.</h2>
            <p>
              Create a project, invite your team, and break big ideas into manageable tasks. Move
              work across the board as it progresses.
            </p>
            <ol>
              <li>Open Projects and create your first project.</li>
              <li>Add tasks, owners, priorities, and due dates.</li>
              <li>Use the Kanban board to move work through review.</li>
              <li>Visit Analytics to see how your team is doing.</li>
            </ol>
            <a
              className="btn"
              href="http://127.0.0.1:4000/api/docs"
              target="_blank"
              rel="noreferrer"
            >
              Explore API documentation
            </a>
          </div>
        </Modal>
      )}
    </div>
  );
}
function SearchDialog({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{
    tasks: { id: string; title: string; number: number }[];
    projects: { id: string; name: string }[];
    users: { id: string; name: string; email: string }[];
  } | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    if (!q.trim()) {
      setResults(null);
      return;
    }
    const t = setTimeout(
      () =>
        api('/workspace/search?q=' + encodeURIComponent(q))
          .then((r) => {
            if (active) {
              setResults(r.data);
              setError('');
            }
          })
          .catch((e) => {
            if (active) setError(e.message);
          }),
      250,
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <Modal title="Search your workspace" onClose={onClose}>
      <div className="modal-content">
        <div className="search-input">
          <Search size={18} />
          <input
            autoFocus
            placeholder="Projects, tasks, or teammates…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd>ESC</kbd>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="search-results">
          {results ? (
            <>
              {results.projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    navigate('/projects/' + p.id);
                    onClose();
                  }}
                >
                  <FolderKanban size={18} />
                  <span>
                    {p.name}
                    <small>Project</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
              {results.tasks.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    navigate('/tasks/' + t.id);
                    onClose();
                  }}
                >
                  <SquareCheckBig size={18} />
                  <span>
                    {t.title}
                    <small>Task #{t.number}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
              {results.users.map((u) => (
                <button
                  key={u.id}
                  onClick={() => {
                    navigate('/team');
                    onClose();
                  }}
                >
                  <Avatar name={u.name} />
                  <span>
                    {u.name}
                    <small>{u.email}</small>
                  </span>
                </button>
              ))}
              {!results.tasks.length && !results.projects.length && !results.users.length && (
                <p className="muted">No results for “{q}”.</p>
              )}
            </>
          ) : (
            <p className="muted">Find what you need. Get back to what matters.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
