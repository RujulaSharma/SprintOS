let accessToken = '';
let refreshing: Promise<string> | null = null;
export function setToken(value: string) {
  accessToken = value;
  window.dispatchEvent(new Event('access-token-updated'));
}
export function getToken() {
  return accessToken;
}
async function refresh() {
  if (!refreshing)
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error);
        setToken(body.data.accessToken);
        return accessToken;
      })
      .finally(() => {
        refreshing = null;
      });
  return refreshing;
}
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<{ data: T; meta?: { total: number; page: number; pages: number } }> {
  let response: Response;
  try {
    response = await fetch('/api' + path, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Cannot reach TaskFlow. Check that the API server is running.');
  }
  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    try {
      await refresh();
      return api(path, options, false);
    } catch {
      setToken('');
      window.dispatchEvent(new Event('session-expired'));
      throw new Error('Your session expired. Please sign in again.');
    }
  }
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'The request could not be completed.');
  return body;
}
export const send = (method: string, body?: unknown) => ({
  method,
  ...(body ? { body: JSON.stringify(body) } : {}),
});
export async function download(path: string, name: string) {
  let r = await fetch('/api' + path, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (r.status === 401) {
    await refresh();
    r = await fetch('/api' + path, { headers: { Authorization: `Bearer ${accessToken}` } });
  }
  if (!r.ok) throw new Error('Download failed.');
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
