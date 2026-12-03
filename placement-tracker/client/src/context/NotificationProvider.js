import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import socket from '../socket';
import { useAuth } from './AuthContext';
import axios from 'axios';
import { toast } from 'react-toastify';
import {
  playAlertChime,
  getPushPermissionStatus,
  requestBrowserPushPermission,
  showBrowserPushNotification,
} from '../utils/liveAlertEngine';

const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [socketConnected, setSocketConnected] = useState(socket.connected);
  const [onlineUsers, setOnlineUsers] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return localStorage.getItem('pt_sound_alerts') !== 'false'; } catch { return true; }
  });
  const [pushPermission, setPushPermission] = useState(() => getPushPermissionStatus());
  const [latestShortlistAlert, setLatestShortlistAlert] = useState(null);

  const soundRef = useRef(soundEnabled);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  const toggleSound = useCallback(() => {
    setSoundEnabled(prev => {
      const next = !prev;
      try { localStorage.setItem('pt_sound_alerts', String(next)); } catch { /* ignore */ }
      if (next) playAlertChime('ticker');
      return next;
    });
  }, []);

  const enablePushAlerts = useCallback(async () => {
    const status = await requestBrowserPushPermission();
    setPushPermission(status);
    if (status === 'granted') {
      toast.success('Browser & mobile push alerts enabled!');
      showBrowserPushNotification({
        title: 'PlaceTrack Live Alerts Active',
        body: 'You will now receive instant push notifications for Round Shortlists.',
      });
    } else if (status === 'denied') {
      toast.warning('Push notifications blocked in browser settings');
    } else if (status === 'unsupported') {
      toast.info('This browser does not support native Web Push notifications');
    }
    return status;
  }, []);

  const dismissShortlistAlert = useCallback(() => {
    setLatestShortlistAlert(null);
  }, []);

  useEffect(() => {
    const handleConnect = () => {
      setSocketConnected(true);
      if (user?._id) socket.emit('join', user._id);
      socket.emit('join_drives');
    };
    const handleDisconnect = () => setSocketConnected(false);
    const handleOnlineCount = (payload) => {
      if (payload?.onlineUsers != null) setOnlineUsers(payload.onlineUsers);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('drives:online_count', handleOnlineCount);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('drives:online_count', handleOnlineCount);
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnread(0);
      setLatestShortlistAlert(null);
      return undefined;
    }

    let active = true;
    axios.get('/api/notifications')
      .then(({ data }) => {
        if (!active) return;
        const history = data.data || [];
        setNotifications(history);
        setUnread(history.filter(notification => !notification.read).length);
      })
      .catch(() => {});

    socket.emit('join', user._id);
    socket.emit('join_drives');

    const handleNotification = (data) => {
      setNotifications(prev => [data, ...prev]);
      setUnread(prev => prev + 1);
    };

    const handleShortlistPush = (payload) => {
      setLatestShortlistAlert(payload);
      if (soundRef.current) {
        playAlertChime('shortlist');
      }
      toast.success(payload.message, {
        autoClose: 8000,
      });
      showBrowserPushNotification({
        title: `🎯 Shortlisted: ${payload.companyName}`,
        body: `You are shortlisted for ${payload.roundLabel}!${payload.details ? ` ${payload.details}` : ''}`,
        tag: `shortlist-${payload.companyId}`,
      });
    };

    socket.on('notification', handleNotification);
    socket.on('drive:shortlist_push', handleShortlistPush);

    return () => {
      active = false;
      socket.off('notification', handleNotification);
      socket.off('drive:shortlist_push', handleShortlistPush);
    };
  }, [user]);

  const markAllRead = async () => {
    setUnread(0);
    setNotifications(prev => prev.map(notification => ({ ...notification, read: true })));
    try { await axios.patch('/api/notifications/read-all'); } catch { /* local state remains usable */ }
  };

  const removeNotification = async (id) => {
    setNotifications(prev => {
      const removed = prev.find(notification => notification._id === id);
      if (removed && !removed.read) setUnread(count => Math.max(0, count - 1));
      return prev.filter(notification => notification._id !== id);
    });
    try { await axios.delete(`/api/notifications/${id}`); } catch { /* server cleanup can retry on refresh */ }
  };

  const clearNotifications = async () => {
    setNotifications([]);
    setUnread(0);
    try { await axios.delete('/api/notifications'); } catch { /* local state remains cleared */ }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unread,
        socketConnected,
        onlineUsers,
        soundEnabled,
        toggleSound,
        pushPermission,
        enablePushAlerts,
        latestShortlistAlert,
        dismissShortlistAlert,
        markAllRead,
        removeNotification,
        clearNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
