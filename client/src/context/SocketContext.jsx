import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { messageService } from '../services/messageService';
import { notificationService } from '../services/notificationService';

const SocketContext = createContext(null);

const HAS_DEDICATED_SOCKET_BACKEND = Boolean(import.meta.env.DEV || import.meta.env.VITE_API_URL);
const SOCKET_ORIGIN = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '')
).replace(/\/api\/?$/, '');

export function SocketProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const refreshUnreadCounts = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadNotifications(0);
      setUnreadMessages(0);
      return;
    }

    try {
      const [notifData, convs] = await Promise.all([
        notificationService.listNotifications(),
        messageService.listConversations(),
      ]);
      setUnreadNotifications(notifData.unreadCount || 0);
      const msgCount = (convs || []).reduce((acc, c) => acc + (c.unread_count || 0), 0);
      setUnreadMessages(msgCount);
    } catch {
      // Silencieux si non connecté ou réseau
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshUnreadCounts();
  }, [refreshUnreadCounts]);

  useEffect(() => {
    if (!isAuthenticated || !HAS_DEDICATED_SOCKET_BACKEND || !SOCKET_ORIGIN) {
      setSocket(null);
      return;
    }

    const token = localStorage.getItem('reuse_token');
    const clientSocket = io(SOCKET_ORIGIN, {
      auth: { token },
    });

    clientSocket.on('notification:new', () => {
      setUnreadNotifications((prev) => prev + 1);
    });

    clientSocket.on('message:notify', () => {
      setUnreadMessages((prev) => prev + 1);
    });

    setSocket(clientSocket);

    return () => {
      clientSocket.disconnect();
    };
  }, [isAuthenticated]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        unreadNotifications,
        unreadMessages,
        refreshUnreadCounts,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket doit être utilisé dans SocketProvider');
  }
  return ctx;
}
