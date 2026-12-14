import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { formatDateTime } from '../lib/format.mjs';
import { UNREAD_EVENT } from '../hooks/useUnreadCount';
import { Icon } from './ui';

export const OPEN_NOTIFICATIONS_EVENT = 'techibase-open-notifications';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const ref = useRef(null);
  const navigate = useNavigate();

  const fetchUnreadCount = () => {
    axios.get('/api/notifications/unread-count').then(res => setUnreadCount(res.data.count)).catch(() => {});
  };

  // The bottom bar badge listens to this event; the « Plus » sheet can ask for the list to open.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: unreadCount }));
  }, [unreadCount]);
  useEffect(() => {
    const openList = () => {
      axios.get('/api/notifications').then(res => setItems(res.data)).catch(() => {});
      setOpen(true);
    };
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, openList);
    return () => window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, openList);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggle = () => {
    if (!open) axios.get('/api/notifications').then(res => setItems(res.data)).catch(() => {});
    setOpen(o => !o);
  };

  const handleClickItem = async (item) => {
    if (!item.read) {
      await axios.put(`/api/notifications/${item.id}/read`);
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, read: true } : i));
      fetchUnreadCount();
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  const markAllRead = async (e) => {
    e.stopPropagation();
    await axios.put('/api/notifications/read-all');
    setItems(prev => prev.map(i => ({ ...i, read: true })));
    setUnreadCount(0);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={toggle}
        className="relative inline-flex items-center justify-center min-h-touch min-w-touch rounded-control text-fg-muted hover:text-fg hover:bg-surface-muted"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Icon name="bell" size={20} />
        {unreadCount > 0 && (
          <span aria-hidden="true" className="absolute top-1 right-1 bg-danger text-on-accent text-meta font-semibold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-100 dark:border-gray-800 z-50 max-h-96 flex flex-col">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <h3 className="font-semibold text-gray-800 dark:text-gray-100 text-sm">Notifications</h3>
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="text-sm text-primary-fg min-h-touch px-2 hover:underline">Tout marquer comme lu</button>
            )}
          </div>
          <div className="overflow-y-auto flex-1">
            {items.length === 0 ? (
              <p className="text-center text-fg-subtle text-sm py-8">Aucune notification</p>
            ) : (
              items.map(item => (
                <button
                  key={item.id}
                  onClick={() => handleClickItem(item)}
                  className={`w-full text-left px-4 py-3 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${!item.read ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''}`}
                >
                  <p className={`text-sm ${!item.read ? 'font-medium text-gray-900 dark:text-gray-100' : 'text-gray-600 dark:text-gray-300'}`}>{item.message}</p>
                  <p className="text-xs text-fg-subtle mt-1">{formatDateTime(item.created_at)}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
