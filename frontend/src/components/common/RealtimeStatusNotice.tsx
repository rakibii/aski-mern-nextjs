'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, WifiOff } from 'lucide-react';
import { useRealtimeStatus } from '@/lib/realtime/useRealtimeStatus';
import { noticeDelayMs, noticeText } from '@/lib/realtime/status';

// How long "Back online" stays after a notice was on screen
const BACK_ONLINE_MS = 2500;

/**
 * A small, calm status pill for the live connection, shown under the top bar.
 *
 * Nothing shows for short drops: the connection comes back by itself within a
 * few seconds, and missed updates are caught up. Only when it stays down does
 * "Reconnecting…" (or "Offline") appear, followed by a brief "Back online".
 */
export const RealtimeStatusNotice = () => {
  const state = useRealtimeStatus();
  const key = `${state.status}:${state.since}`;
  const delay = noticeDelayMs(state.status);

  // The state whose waiting time has passed (so its notice is due)
  const [dueKey, setDueKey] = useState<string | null>(null);
  // The connected state that follows a visible notice: show "Back online"
  const [backOnlineKey, setBackOnlineKey] = useState<string | null>(null);
  const noticeShownRef = useRef(false);

  useEffect(() => {
    if (delay === null || !state.since) return;
    const remaining = Math.max(0, state.since + delay - Date.now());
    const timer = setTimeout(() => setDueKey(key), remaining);
    return () => clearTimeout(timer);
  }, [key, delay, state.since]);

  const noticeVisible = delay !== null && dueKey === key;

  useEffect(() => {
    if (noticeVisible) {
      noticeShownRef.current = true;
      return;
    }
    if (state.status === 'signed-out') {
      noticeShownRef.current = false;
      return;
    }
    if (state.status !== 'connected' || !noticeShownRef.current) return;
    noticeShownRef.current = false;
    const show = setTimeout(() => setBackOnlineKey(key), 0);
    const hide = setTimeout(
      () => setBackOnlineKey((current) => (current === key ? null : current)),
      BACK_ONLINE_MS
    );
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [noticeVisible, state.status, key]);

  const backOnlineVisible = state.status === 'connected' && backOnlineKey === key;

  if (!noticeVisible && !backOnlineVisible) return null;

  // Floats just below the top bar, centred, over the page: it never moves the
  // page around when it appears or goes. (The top bar is its positioned parent.)
  const pillClass =
    'absolute left-1/2 top-full z-40 mt-2 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200 bg-white px-3 text-xs font-medium text-gray-600 shadow-md';

  if (backOnlineVisible) {
    return (
      <span role="status" aria-live="polite" className={pillClass} title="Live updates are back">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
        Back online
      </span>
    );
  }

  const offline = state.status === 'offline';
  const fullText = noticeText(state.status);
  const shortText = offline ? 'Offline' : state.status === 'connecting' ? 'Connecting…' : 'Reconnecting…';

  return (
    <span role="status" aria-live="polite" className={pillClass} title={fullText}>
      {offline ? (
        <WifiOff className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
      ) : (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" aria-hidden="true" />
      )}
      {shortText}
    </span>
  );
};

export default RealtimeStatusNotice;
