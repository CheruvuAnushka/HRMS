import { useEffect, useState } from 'react';
import { Bell, CheckSquare } from 'lucide-react';
import api from '../../services/api';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const markAsRead = async (id: string) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications(notifications.map(n => n.id === id ? { ...n, isRead: true } : n));
    } catch (err) { }
  };

  const markAllAsRead = async () => {
    try {
      await api.put('/notifications/mark-all-read');
      setNotifications(notifications.map(n => ({ ...n, isRead: true })));
    } catch (err) { }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Notifications</h1>
          <p className="text-sm text-text-muted mt-1">Stay updated with your activities</p>
        </div>
        <button
          onClick={markAllAsRead}
          className="flex items-center gap-2 px-4 py-2 bg-surface text-text-secondary border border-border rounded-lg hover:bg-surface-hover transition-colors text-sm"
        >
          <CheckSquare size={16} /> Mark all as read
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="text-center py-20 text-text-muted bg-surface-card rounded-xl border border-border">
          <Bell size={48} className="mx-auto mb-4 opacity-20" />
          <p>No notifications yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((notif) => (
            <div
              key={notif.id}
              className={`p-4 rounded-xl border transition-colors ${
                notif.isRead ? 'bg-surface-card border-border' : 'bg-primary-500/5 border-primary-500/20'
              }`}
            >
              <div className="flex justify-between items-start gap-4">
                <div className="flex gap-4">
                  <div className={`mt-1 p-2 rounded-lg ${notif.isRead ? 'bg-surface border border-border text-text-muted' : 'bg-primary-500/20 text-primary-500'}`}>
                    <Bell size={20} />
                  </div>
                  <div>
                    <h3 className={`text-sm ${notif.isRead ? 'text-text-primary font-medium' : 'text-primary-400 font-bold'}`}>
                      {notif.title}
                    </h3>
                    <p className="text-sm text-text-secondary mt-1">{notif.message}</p>
                    <p className="text-xs text-text-muted mt-2">
                      {new Date(notif.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
                {!notif.isRead && (
                  <button
                    onClick={() => markAsRead(notif.id)}
                    className="text-xs text-primary-500 hover:text-primary-400 font-medium whitespace-nowrap"
                  >
                    Mark as read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
