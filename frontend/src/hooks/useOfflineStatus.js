import { useSyncExternalStore } from 'react';
import { subscribe, getSnapshot } from '../lib/offline/manager';

// { reachable, pending, failed, syncing, lastSyncAt, lastSent, entries } — see lib/offline/manager.js
export default function useOfflineStatus() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
