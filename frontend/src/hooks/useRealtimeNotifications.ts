import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { apiRequest } from '../school-admin/api';
import type { NotificationItem } from '../school-admin/types';

interface UseRealtimeNotificationsOptions {
  accessToken: string;
  enabled?: boolean;
  limit?: number;
  filterItems?: (items: NotificationItem[]) => NotificationItem[];
  onIncoming?: (item: NotificationItem) => void;
}

export function useRealtimeNotifications({
  accessToken,
  enabled = true,
  limit = 25,
  filterItems,
  onIncoming,
}: UseRealtimeNotificationsOptions) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const filterRef = useRef(filterItems);
  filterRef.current = filterItems;
  const onIncomingRef = useRef(onIncoming);
  onIncomingRef.current = onIncoming;

  const loadNotifications = useCallback(async () => {
    if (!enabled || !accessToken) return;
    try {
      setLoading(true);
      const res = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
        `/notifications?limit=${limit}`,
        accessToken,
      );
      const visible = filterRef.current ? filterRef.current(res.items) : res.items;
      setNotifications(visible);
      setUnreadCount(
        filterRef.current ? visible.filter((n) => !n.isRead).length : res.unreadCount,
      );
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [accessToken, enabled, limit]);

  useEffect(() => {
    if (!enabled || !accessToken) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      return;
    }

    void loadNotifications();

    const socket = io('/notifications', {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      void loadNotifications();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('notification:sync', (data: { unreadCount?: number }) => {
      if (typeof data?.unreadCount === 'number' && !filterRef.current) {
        setUnreadCount(data.unreadCount);
      }
      void loadNotifications();
    });

    socket.on('notification:new', (payload: NotificationItem) => {
      if (!payload?.id) return;
      setNotifications((prev) => {
        if (prev.some((n) => n.id === payload.id)) return prev;
        const next = [payload, ...prev].slice(0, limit);
        return filterRef.current ? filterRef.current(next) : next;
      });
      if (!payload.isRead) {
        setUnreadCount((c) => c + 1);
      }
      onIncomingRef.current?.(payload);
    });

    socket.on('notification:unread-count', (data: { unreadCount?: number }) => {
      if (typeof data?.unreadCount === 'number' && !filterRef.current) {
        setUnreadCount(data.unreadCount);
      }
    });

    socket.on('notification:read', (data: { id?: string; unreadCount?: number }) => {
      if (data?.id) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === data.id ? { ...n, isRead: true } : n)),
        );
      }
      if (typeof data?.unreadCount === 'number' && !filterRef.current) {
        setUnreadCount(data.unreadCount);
      }
    });

    socket.on('notification:read-all', () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    });

    return () => {
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setConnected(false);
    };
  }, [accessToken, enabled, limit, loadNotifications]);

  const markRead = useCallback(
    async (id: string) => {
      await apiRequest(`/notifications/${id}/read`, accessToken, { method: 'PATCH' });
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
        setUnreadCount(next.filter((n) => !n.isRead).length);
        return next;
      });
    },
    [accessToken],
  );

  const markAllRead = useCallback(async () => {
    await apiRequest('/notifications/read-all', accessToken, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  }, [accessToken]);

  return {
    notifications,
    unreadCount,
    loading,
    connected,
    reload: loadNotifications,
    markRead,
    markAllRead,
    setNotifications,
    setUnreadCount,
  };
}
