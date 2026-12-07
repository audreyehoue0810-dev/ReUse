import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, MessageSquare, ArrowRightLeft, ShieldAlert } from 'lucide-react';
import { notificationService } from '../services/notificationService';
import { useSocket } from '../context/SocketContext';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

export default function NotificationsPage() {
  const { socket, refreshUnreadCounts } = useSocket();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadNotifications() {
    setLoading(true);
    try {
      const data = await notificationService.listNotifications();
      setNotifications(data.notifications || []);
      await refreshUnreadCounts();
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onNewNotif = (notif) => {
      setNotifications((prev) => [{ ...notif, is_read: false }, ...prev]);
    };
    socket.on('notification:new', onNewNotif);
    return () => socket.off('notification:new', onNewNotif);
  }, [socket]);

  async function handleMarkRead(id) {
    await notificationService.markAsRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    refreshUnreadCounts();
  }

  async function handleMarkAllRead() {
    await notificationService.markAllAsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    refreshUnreadCounts();
  }

  function renderIcon(type) {
    if (type === 'message') return <MessageSquare className="w-4 h-4 text-reuse-olive" />;
    if (type === 'moderation') return <ShieldAlert className="w-4 h-4 text-amber-600" />;
    return <ArrowRightLeft className="w-4 h-4 text-reuse-olive" />;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="lime">Centre d’alertes</Badge>
          <h1 className="font-display text-3xl font-extrabold text-reuse-black mt-1">
            Notifications
          </h1>
        </div>

        {notifications.some((n) => !n.is_read) && (
          <Button variant="outline" size="sm" onClick={handleMarkAllRead}>
            <CheckCheck className="w-4 h-4" />
            Tout marquer comme lu
          </Button>
        )}
      </div>

      {loading ? (
        <div className="py-14 text-center text-sm text-reuse-gray">Chargement...</div>
      ) : notifications.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <Bell className="w-8 h-8 text-reuse-olive mx-auto" />
          <p className="font-display font-bold text-lg">Aucune notification pour le moment</p>
          <p className="text-sm text-reuse-gray">
            Tu seras alerté ici pour tes nouveaux messages et propositions.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((notif) => (
            <Card
              key={notif.id}
              className={`p-4 flex items-start justify-between gap-4 transition-colors ${
                !notif.is_read ? 'border-reuse-olive/40 bg-white' : 'bg-white/75 opacity-85'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-reuse-lime/60 flex items-center justify-center shrink-0 mt-0.5">
                  {renderIcon(notif.type)}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm text-reuse-black">{notif.title}</p>
                    {!notif.is_read && (
                      <span className="w-2 h-2 rounded-full bg-reuse-heart inline-block" />
                    )}
                  </div>
                  <p className="text-xs text-reuse-gray">{notif.content}</p>
                  <p className="text-[11px] text-reuse-gray/70">
                    {new Date(notif.created_at).toLocaleString('fr-FR')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {notif.link && (
                  <Link
                    to={notif.link}
                    onClick={() => !notif.is_read && handleMarkRead(notif.id)}
                  >
                    <Button variant="outline" size="sm">
                      Ouvrir
                    </Button>
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
