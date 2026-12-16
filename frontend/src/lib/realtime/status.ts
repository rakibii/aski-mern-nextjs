/**
 * The state of the tab's live connection (chat, notifications, offers), shared
 * by every component. Kept outside React so the socket code can update it and
 * any component can read it with useSyncExternalStore.
 *
 * - connecting: opening the first connection after the page loaded
 * - connected: live updates are flowing
 * - reconnecting: the connection dropped and is being opened again
 * - offline: the device has no network
 * - signed-out: the server refused the connection because the login ended;
 *   nothing to show, the next sign-in starts a fresh connection
 */
export type RealtimeStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'signed-out';

export interface RealtimeState {
  status: RealtimeStatus;
  /** When the status last changed (ms since epoch) */
  since: number;
}

let state: RealtimeState = { status: 'connecting', since: Date.now() };
const listeners = new Set<() => void>();

// What the server renders: nothing is known yet, and nothing is shown.
export const SERVER_REALTIME_STATE: RealtimeState = Object.freeze({
  status: 'connecting',
  since: 0,
}) as RealtimeState;

export const getRealtimeState = (): RealtimeState => state;

export const getServerRealtimeState = (): RealtimeState => SERVER_REALTIME_STATE;

export const setRealtimeStatus = (status: RealtimeStatus, now = Date.now()) => {
  if (state.status === status) return;
  state = { status, since: now };
  listeners.forEach((listener) => listener());
};

export const subscribeRealtimeStatus = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * How long a status must last before the page mentions it. Short drops (a
 * network hiccup, a laptop waking up, the server restarting) are fixed by
 * reconnecting on their own, so they are not worth a message.
 * Returns null for statuses that are never shown.
 */
export const noticeDelayMs = (status: RealtimeStatus): number | null => {
  switch (status) {
    case 'offline':
      return 1500;
    case 'reconnecting':
      return 4000;
    case 'connecting':
      // Only when the first connection is unusually slow
      return 10000;
    default:
      return null;
  }
};

/** Whether the notice for this state should be on screen at `now`. */
export const shouldShowNotice = (current: RealtimeState, now = Date.now()) => {
  const delay = noticeDelayMs(current.status);
  if (delay === null || !current.since) return false;
  return now - current.since >= delay;
};

/** Text for the notice. Calm wording: updates resume by themselves. */
export const noticeText = (status: RealtimeStatus) => {
  switch (status) {
    case 'offline':
      return "You're offline. Updates will resume when you're back online.";
    case 'reconnecting':
      return 'Reconnecting…';
    case 'connecting':
      return 'Connecting to live updates…';
    default:
      return '';
  }
};
