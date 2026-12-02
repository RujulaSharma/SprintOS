import { Link } from 'react-router-dom';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { useResource, useToast } from '../context';
import { api, send } from '../lib/api';
import { Notice } from '../types';
import { State, Empty, relative } from '../components/ui';
export default function Notifications() {
  const r = useResource<Notice[]>('/workspace/notifications');
  const toast = useToast();
  async function mark(id?: string) {
    try {
      await api('/workspace/notifications', send('PATCH', id ? { id } : {}));
      r.reload();
      window.dispatchEvent(new Event('workspace-updated'));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">STAY IN THE LOOP</div>
          <h1>
            Your updates{' '}
            <span className="heading-count">{r.data?.filter((n) => !n.read).length || 0}</span>
          </h1>
          <p>A little nudge when something moves.</p>
        </div>
        <button className="btn" onClick={() => mark()}>
          <CheckCheck size={16} />
          Mark all as read
        </button>
      </div>
      <State {...r} retry={r.reload}>
        <section className="panel notifications-list">
          {r.data?.length ? (
            r.data.map((n) => (
              <article className={'notification-row ' + (!n.read ? 'unread' : '')} key={n.id}>
                <span className="notification-symbol">
                  <Bell size={20} />
                </span>
                <div>
                  <h3>
                    {n.title}
                    {!n.read && <i />}
                  </h3>
                  <p>{n.message}</p>
                  <small>{relative(n.createdAt)}</small>
                </div>
                {n.taskId && (
                  <Link
                    to={'/tasks/' + n.taskId}
                    className="icon-btn"
                    aria-label="Open task"
                    onClick={() => mark(n.id)}
                  >
                    <ChevronRight size={18} />
                  </Link>
                )}
                {!n.read && (
                  <button className="text-button" onClick={() => mark(n.id)}>
                    Mark read
                  </button>
                )}
              </article>
            ))
          ) : (
            <Empty
              title="All quiet, in a good way"
              text="Task assignments, mentions, and updates will appear here."
            />
          )}
        </section>
      </State>
    </div>
  );
}
