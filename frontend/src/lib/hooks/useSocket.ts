import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import Cookies from 'js-cookie';
import { setRealtimeStatus, type RealtimeStatus } from '@/lib/realtime/status';

export interface SendMessageResult {
  ok: boolean;
  message?: any;
  error?: string;
  code?: 'NOT_CONNECTED' | 'TIMEOUT' | string;
  tempId?: string;
}

interface UseSocketReturn {
  isConnected: boolean;
  isSocketConnected: () => boolean;
  sendMessage: (
    chatId: string,
    content: string,
    replyTo?: string,
    tempId?: string
  ) => Promise<SendMessageResult>;
  joinChat: (chatId: string) => void;
  leaveChat: (chatId: string) => void;
  startTyping: (chatId: string) => void;
  stopTyping: (chatId: string) => void;
  markAsRead: (chatId: string) => void;
}

interface SocketEvents {
  onMessageReceived?: (message: any) => void;
  onMessageEdited?: (data: any) => void;
  onMessageDeleted?: (data: { chatId: string; messageId: string }) => void;
  onTypingStart?: (data: { chatId: string; userId: string; userName: string }) => void;
  onTypingStop?: (data: { chatId: string; userId: string }) => void;
  onUserJoined?: (data: { chatId: string; user: any }) => void;
  onUserLeft?: (data: { chatId: string; user: any }) => void;
  onMessageRead?: (data: {
    chatId: string;
    messageId?: string;
    userId: string;
    readAt?: string;
  }) => void;
  onUserOnline?: (data: { userId: string; status: string; userData?: any }) => void;
  onUserOffline?: (data: { userId: string; userData?: any }) => void;
  onOnlineUsers?: (data: { users: any[] }) => void;
  onNotification?: (data: any) => void;
  onChatUpdated?: (data: any) => void;
  /** Your unread messages changed (you read a chat, in any tab) */
  onUnreadChanged?: (data: { chatId?: string }) => void;
  onSocketError?: (data: any) => void;
  /**
   * The connection opened. `recovered` is true when it came back after a short
   * drop with everything that was sent meanwhile delivered, so there is
   * nothing to reload.
   */
  onConnect?: (info: { recovered: boolean }) => void;
  onDisconnect?: (reason: string) => void;
}

// How long to wait for the server to confirm a sent message.
const SEND_TIMEOUT_MS = 10000;
// When moving between pages, one component unmounts just before the next one
// mounts. Wait this long before closing, so the connection isn't dropped and
// reopened on every page change.
const CLOSE_DELAY_MS = 1500;
// The server's chat pass lasts 2 minutes. Reuse it for 1, so a quick reconnect
// doesn't wait for a new one.
const PASS_REUSE_MS = 60000;
const PASS_FETCH_TIMEOUT_MS = 8000;
// After the server refuses the connection (expired login), wait this long
// before renewing the login and trying again, doubling up to the maximum.
const REFUSED_RETRY_MIN_MS = 1000;
const REFUSED_RETRY_MAX_MS = 30000;
// Coming back to the tab fires several events at once (focus, visible, online)
const WAKE_THROTTLE_MS = 2000;
// A connection attempt that is still not open after this long when the person
// comes back was likely started on a network that has since gone (it would
// only give up at the 10 s timeout): start a fresh one instead.
const STALE_ATTEMPT_MS = 3000;

// One live connection per browser tab, shared by every component that uses
// it (navbar, chat page). Opening one per component made the server see the
// same person connecting and disconnecting all the time.
let sharedSocket: Socket | null = null;
let consumerCount = 0;
let closeTimer: ReturnType<typeof setTimeout> | null = null;

// Who is online, kept for the whole tab. The server sends the full list only
// once, right after connecting. A page that starts listening later (the chat
// page, opened after the navbar already connected) would miss it and show
// everyone as offline, so each new listener gets this copy straight away.
let onlineSnapshot: Map<string, any> | null = null;

// This tab's connection has been open at least once (so a drop is a
// "reconnecting", not a slow first "connecting").
let hasConnected = false;
// The server refused us and the login could not be renewed: stop retrying
// until the person comes back to the tab (they may sign in again elsewhere).
let signedOut = false;
let refusedRetryTimer: ReturnType<typeof setTimeout> | null = null;
let refusedRetryDelay = REFUSED_RETRY_MIN_MS;
let cachedPass: { token: string; at: number } | null = null;
let lastWakeAt = 0;
// When the current connection attempt started
let attemptStartedAt = 0;
let pageEventsBound = false;

const trackPresence = (socket: Socket) => {
  socket.on('online_users', (data: { users?: any[] }) => {
    onlineSnapshot = new Map();
    (data?.users || []).forEach((user) => {
      if (user?._id) onlineSnapshot!.set(String(user._id), user);
    });
  });
  socket.on('user_online', (data: { userId?: string; userData?: any }) => {
    if (!onlineSnapshot || !data?.userId) return;
    onlineSnapshot.set(String(data.userId), { ...(data.userData || {}), _id: String(data.userId) });
  });
  socket.on('user_offline', (data: { userId?: string }) => {
    if (!onlineSnapshot || !data?.userId) return;
    onlineSnapshot.delete(String(data.userId));
  });
  socket.on('disconnect', () => {
    // The server sends a fresh list when we reconnect
    onlineSnapshot = null;
  });
};

const socketUrl = () =>
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.REACT_APP_API_URL ||
  'http://localhost:8000';

const isBrowserOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// What to call the state while the connection is down
const statusWhileDown = (): RealtimeStatus => {
  if (signedOut) return 'signed-out';
  if (isBrowserOffline()) return 'offline';
  return hasConnected ? 'reconnecting' : 'connecting';
};

const isCurrent = (socket: Socket) => sharedSocket === socket && consumerCount > 0;

// The login cookie is usually httpOnly and can't be read here, and it isn't
// sent to the backend's own address. Ask the site for a short-lived chat pass
// instead: this request goes through the site's own address, where the cookie
// is sent (and the server renews an expired login on the way).
const fetchChatPass = (): Promise<string | null> => {
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(PASS_FETCH_TIMEOUT_MS)
      : undefined;
  return fetch('/api/user/socket-token', { credentials: 'include', cache: 'no-store', signal })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => (typeof data?.token === 'string' ? data.token : null))
    .catch(() => null);
};

// The server refused the connection, usually because the login expired, and
// Socket.IO does not retry that by itself. Renew the login and try again; if
// the login can't be renewed, stop until the person comes back to the tab.
const renewLoginAndReconnect = (socket: Socket, delay: number) => {
  if (refusedRetryTimer) clearTimeout(refusedRetryTimer);
  refusedRetryTimer = setTimeout(() => {
    refusedRetryTimer = null;
    if (!isCurrent(socket) || socket.connected || socket.active) return;

    fetch('/api/user/refresh-token', { method: 'POST', credentials: 'include' })
      .then((res) => res.status)
      .catch(() => 0)
      .then((status) => {
        if (!isCurrent(socket) || socket.connected || socket.active) return;
        if (status === 401 || status === 403) {
          signedOut = true;
          setRealtimeStatus('signed-out');
          return;
        }
        // Renewed, or the server had trouble: try again, waiting longer
        // after each failure (reset once a connection opens).
        refusedRetryDelay = Math.min(refusedRetryDelay * 2, REFUSED_RETRY_MAX_MS);
        attemptStartedAt = Date.now();
        socket.connect();
      });
  }, delay);
};

// Open a new connection now instead of waiting for the next automatic try,
// which can be several seconds away after a long drop.
const reconnectNow = (socket: Socket) => {
  if (socket.connected) return;
  const manager = socket.io as unknown as { _readyState?: string };
  // An attempt is under way: let it finish, unless it seems stuck
  if (manager._readyState === 'opening' && Date.now() - attemptStartedAt < STALE_ATTEMPT_MS) return;
  attemptStartedAt = Date.now();
  // Stops the pending attempt or wait (what is needed to pick up where the
  // connection left off is kept), then opens a new connection straight away.
  socket.disconnect();
  socket.connect();
};

// The person came back: the tab became visible, the window got focus, the
// network returned, or the page was restored from the back/forward cache.
const handleWake = () => {
  const socket = sharedSocket;
  if (!socket || consumerCount === 0) return;
  const now = Date.now();
  if (now - lastWakeAt < WAKE_THROTTLE_MS) return;
  lastWakeAt = now;

  if (socket.connected) {
    // After sleep or a long time in the background the connection can be gone
    // without the browser noticing. If the server's heartbeat is overdue,
    // this closes it, and a new one opens straight away.
    const engine = socket.io.engine as unknown as { _hasPingExpired?: () => boolean };
    engine?._hasPingExpired?.();
    return;
  }
  if (isBrowserOffline()) return;

  if (signedOut) {
    // Maybe they signed in again in another tab: try once more
    signedOut = false;
    setRealtimeStatus(statusWhileDown());
    renewLoginAndReconnect(socket, 0);
    return;
  }
  if (!socket.active) {
    renewLoginAndReconnect(socket, 0);
    return;
  }
  reconnectNow(socket);
};

const bindPageEvents = () => {
  if (pageEventsBound || typeof window === 'undefined') return;
  pageEventsBound = true;
  window.addEventListener('online', handleWake);
  window.addEventListener('focus', handleWake);
  window.addEventListener('pageshow', handleWake);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') handleWake();
  });
  window.addEventListener('offline', () => {
    if (sharedSocket && !sharedSocket.connected) setRealtimeStatus(statusWhileDown());
  });
};

const createSocket = (): Socket => {
  hasConnected = false;
  signedOut = false;
  refusedRetryDelay = REFUSED_RETRY_MIN_MS;
  setRealtimeStatus(isBrowserOffline() ? 'offline' : 'connecting');
  attemptStartedAt = Date.now();

  const socket = io(socketUrl(), {
    // Read on every (re)connection.
    auth: (cb) => {
      const token = Cookies.get('accessToken');
      if (token) {
        cb({ token });
        return;
      }
      if (cachedPass && Date.now() - cachedPass.at < PASS_REUSE_MS) {
        cb({ token: cachedPass.token });
        return;
      }
      fetchChatPass().then((pass) => {
        if (pass) cachedPass = { token: pass, at: Date.now() };
        cb(pass ? { token: pass } : {});
      });
    },
    // WebSocket first; long polling only where WebSockets are blocked
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    // Retry quickly at first, then every few seconds at most, so the
    // connection is back soon after the server or network is
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
    timeout: 10000,
  });

  socket.on('connect', () => {
    hasConnected = true;
    signedOut = false;
    refusedRetryDelay = REFUSED_RETRY_MIN_MS;
    if (refusedRetryTimer) {
      clearTimeout(refusedRetryTimer);
      refusedRetryTimer = null;
    }
    setRealtimeStatus('connected');
  });

  socket.on('disconnect', (reason) => {
    // We closed it ourselves (logout, or no page needs it any more)
    if (reason === 'io client disconnect') return;
    setRealtimeStatus(statusWhileDown());
    // The server closed it on purpose (for example after a ban) and Socket.IO
    // won't reconnect by itself: check the login first.
    if (reason === 'io server disconnect') {
      cachedPass = null;
      renewLoginAndReconnect(socket, refusedRetryDelay);
    }
  });

  socket.on('connect_error', (error) => {
    if (socket.active) {
      // Network trouble: Socket.IO keeps retrying by itself
      setRealtimeStatus(statusWhileDown());
      return;
    }
    // Refused by the server, usually an expired login
    console.warn('Live updates: connection refused:', error?.message || error);
    cachedPass = null;
    setRealtimeStatus(statusWhileDown());
    renewLoginAndReconnect(socket, refusedRetryDelay);
  });

  socket.io.on('reconnect_attempt', () => {
    attemptStartedAt = Date.now();
  });

  trackPresence(socket);
  bindPageEvents();

  return socket;
};

const acquireSocket = (): Socket => {
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  if (!sharedSocket) {
    sharedSocket = createSocket();
  }
  consumerCount += 1;
  return sharedSocket;
};

const closeSharedSocket = () => {
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  if (refusedRetryTimer) {
    clearTimeout(refusedRetryTimer);
    refusedRetryTimer = null;
  }
  cachedPass = null;
  if (sharedSocket) {
    sharedSocket.removeAllListeners();
    sharedSocket.disconnect();
    sharedSocket = null;
    onlineSnapshot = null;
  }
  hasConnected = false;
  signedOut = false;
  setRealtimeStatus('connecting');
};

const releaseSocket = () => {
  consumerCount = Math.max(0, consumerCount - 1);
  if (consumerCount > 0 || !sharedSocket) return;
  closeTimer = setTimeout(() => {
    closeTimer = null;
    if (consumerCount === 0) {
      closeSharedSocket();
    }
  }, CLOSE_DELAY_MS);
};

/**
 * Close the live connection right away. Call this on logout, so the next
 * person to log in in this tab gets a fresh connection under their own login.
 */
export const disconnectSocket = () => {
  closeSharedSocket();
};

export const useSocket = (events: SocketEvents = {}): UseSocketReturn => {
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const eventsRef = useRef(events);

  useEffect(() => {
    eventsRef.current = events;
  }, [events]);

  useEffect(() => {
    const socket = acquireSocket();
    socketRef.current = socket;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync with a connection that may already be open
    setIsConnected(socket.connected);

    const handlers: Array<[string, (...args: any[]) => void]> = [
      [
        'connect',
        () => {
          setIsConnected(true);
          eventsRef.current.onConnect?.({ recovered: Boolean(socket.recovered) });
        },
      ],
      [
        'disconnect',
        (reason: string) => {
          setIsConnected(false);
          eventsRef.current.onDisconnect?.(reason);
        },
      ],
      ['new_message', (data) => eventsRef.current.onMessageReceived?.(data)],
      ['message_edited', (data) => eventsRef.current.onMessageEdited?.(data)],
      ['message_deleted', (data) => eventsRef.current.onMessageDeleted?.(data)],
      ['user_typing', (data) => eventsRef.current.onTypingStart?.(data)],
      ['user_stopped_typing', (data) => eventsRef.current.onTypingStop?.(data)],
      ['joined_chat', (data) => eventsRef.current.onUserJoined?.(data)],
      ['left_chat', (data) => eventsRef.current.onUserLeft?.(data)],
      ['messages_read', (data) => eventsRef.current.onMessageRead?.(data)],
      ['user_online', (data) => eventsRef.current.onUserOnline?.(data)],
      ['user_offline', (data) => eventsRef.current.onUserOffline?.(data)],
      ['online_users', (data) => eventsRef.current.onOnlineUsers?.(data)],
      ['notification', (data) => eventsRef.current.onNotification?.(data)],
      ['chat_updated', (data) => eventsRef.current.onChatUpdated?.(data)],
      ['unread_changed', (data) => eventsRef.current.onUnreadChanged?.(data)],
      ['error', (data) => eventsRef.current.onSocketError?.(data)],
    ];
    handlers.forEach(([event, handler]) => socket.on(event, handler));

    // The connection may already be open, with the online list already sent
    if (socket.connected && onlineSnapshot) {
      eventsRef.current.onOnlineUsers?.({ users: Array.from(onlineSnapshot.values()) });
    }

    return () => {
      handlers.forEach(([event, handler]) => socket.off(event, handler));
      socketRef.current = null;
      releaseSocket();
    };
  }, []);

  const isSocketConnected = useCallback(() => Boolean(socketRef.current?.connected), []);

  // Resolves once the server confirms the message was saved (ok: true), refuses
  // it (ok: false with a reason), or doesn't answer in time (code TIMEOUT).
  const sendMessage = useCallback(
    (chatId: string, content: string, replyTo?: string, tempId?: string) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        return Promise.resolve<SendMessageResult>({
          ok: false,
          code: 'NOT_CONNECTED',
          error: 'Not connected to the chat server',
          tempId,
        });
      }

      return new Promise<SendMessageResult>((resolve) => {
        socket
          .timeout(SEND_TIMEOUT_MS)
          .emit(
            'send_message',
            { chatId, content, type: 'text', replyTo, tempId },
            (err: Error | null, response?: SendMessageResult) => {
              if (err || !response) {
                resolve({
                  ok: false,
                  code: 'TIMEOUT',
                  error: 'No reply from the chat server',
                  tempId,
                });
                return;
              }
              resolve(response);
            }
          );
      });
    },
    []
  );

  const joinChat = useCallback((chatId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('join_chat', { chatId });
    }
  }, []);

  const leaveChat = useCallback((chatId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('leave_chat', { chatId });
    }
  }, []);

  const startTyping = useCallback((chatId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('typing_start', { chatId });
    }
  }, []);

  const stopTyping = useCallback((chatId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('typing_stop', { chatId });
    }
  }, []);

  const markAsRead = useCallback((chatId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('mark_messages_read', { chatId });
    }
  }, []);

  return {
    isConnected,
    isSocketConnected,
    sendMessage,
    joinChat,
    leaveChat,
    startTyping,
    stopTyping,
    markAsRead,
  };
};

export default useSocket;
