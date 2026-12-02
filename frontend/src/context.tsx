import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  ReactNode,
  useCallback,
} from 'react';
import { io } from 'socket.io-client';
import { api, setToken, getToken, send } from './lib/api';
import type { User } from './types';
const Auth = createContext<{
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
}>({} as never);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const r = await api<User>('/auth/me');
    setUser(r.data);
  }, []);
  useEffect(() => {
    api<{ accessToken: string }>('/auth/refresh', send('POST'), false)
      .then((r) => {
        setToken(r.data.accessToken);
        return reload();
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    const expired = () => setUser(null);
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, [reload]);
  async function login(email: string, password: string) {
    const r = await api<{ accessToken: string }>(
      '/auth/login',
      send('POST', { email, password }),
      false,
    );
    setToken(r.data.accessToken);
    await reload();
  }
  async function logout() {
    await api('/auth/logout', send('POST'), false);
    setToken('');
    setUser(null);
  }
  useEffect(() => {
    if (!user) return;
    document.documentElement.dataset.theme =
      user.preferences.theme || localStorage.getItem('taskflow-theme') || 'light';
    const socket = io({ auth: (cb) => cb({ token: getToken() }) });
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    const reconnect = () => {
      clearTimeout(reconnectTimer);
      socket.disconnect();
      if (getToken()) socket.connect();
    };
    window.addEventListener('access-token-updated', reconnect);
    socket.on('workspace:updated', () => window.dispatchEvent(new Event('workspace-updated')));
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect')
        reconnectTimer = setTimeout(() => {
          if (getToken()) socket.connect();
        }, 1000);
    });
    return () => {
      clearTimeout(reconnectTimer);
      window.removeEventListener('access-token-updated', reconnect);
      socket.disconnect();
    };
  }, [user]);
  return <Auth.Provider value={{ user, loading, login, logout, reload }}>{children}</Auth.Provider>;
}
export const useAuth = () => useContext(Auth);
const ToastContext = createContext<(text: string, type?: 'success' | 'error') => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; text: string; type: string }[]>([]);
  const toast = useCallback((text: string, type = 'success') => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, text, type }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {items.map((t) => (
          <div className={`toast ${t.type}`} key={t.id}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);
export function useResource<T>(path: string, allPages = false) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<{ total: number; page: number; pages: number } | undefined>();
  const generation = useRef(0);
  const load = useCallback(async () => {
    const requestId = ++generation.current;
    setError('');
    try {
      const result = await api<T>(path);
      if (allPages && Array.isArray(result.data) && result.meta) {
        for (let page = 2; page <= result.meta.pages; page++) {
          const next = await api<unknown[]>(path + '&page=' + page);
          result.data.push(...next.data);
        }
      }
      if (requestId === generation.current) {
        setData(result.data);
        setMeta(result.meta);
      }
    } catch (e) {
      if (requestId === generation.current) setError((e as Error).message);
    } finally {
      if (requestId === generation.current) setLoading(false);
    }
  }, [path, allPages]);
  useEffect(() => {
    setLoading(true);
    void load();
    window.addEventListener('workspace-updated', load);
    return () => {
      generation.current++;
      window.removeEventListener('workspace-updated', load);
    };
  }, [load]);
  return { data, error, loading, meta, reload: load };
}
