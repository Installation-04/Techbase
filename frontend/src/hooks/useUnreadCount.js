import { useEffect, useState } from 'react';
import axios from 'axios';

// Number of unread notifications for the bottom bar badge. One request when the layout mounts;
// afterwards NotificationBell (which polls every minute) announces each change with this event.
export const UNREAD_EVENT = 'techibase-unread-change';

export default function useUnreadCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    axios.get('/api/notifications/unread-count')
      .then((res) => { if (alive) setCount(Number(res.data?.count) || 0); })
      .catch(() => {});
    const onChange = (event) => setCount(Number(event.detail) || 0);
    window.addEventListener(UNREAD_EVENT, onChange);
    return () => {
      alive = false;
      window.removeEventListener(UNREAD_EVENT, onChange);
    };
  }, []);
  return count;
}
