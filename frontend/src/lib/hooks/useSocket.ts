import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import Cookies from 'js-cookie';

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
  onConnect?: () => void;
  onDisconnect?: (reason: string) => void;
}

// How long to wait for the server to confirm a sent message.
const SEND_TIMEOUT_MS = 10000;
// When moving between pages, one component unmounts just before the next one
// mounts. Wait this long before closing, so the connection isn't dropped and
// reopened on every page change.
const CLOSE_DELAY_MS = 1500;

// One live connection per browser tab, shared by every component that uses
// it (navbar, chat page, proposals). Opening one per component made the server
// see the same person connecting and disconnecting all the time.
let sharedSocket: Socket | null = null;
let consumerCount = 0;
let closeTimer: ReturnType<typeof setTimeout> | null = null;

// Who is online, kept for the whole tab. The server sends the full list only
// once, right after connecting. A page that starts listening later (the chat
// page, opened after the navbar already connected) would miss it and show
// everyone as offline, so each new listener gets this copy straight away.
let onlineSnapshot: Map<string, any> | null = null;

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

const createSocket = (): Socket => {
  const socket = io(socketUrl(), {
    // Read on every (re)connection. The login cookie is usually httpOnly, so
    // it can't be read here. Ask the site for a short-lived chat pass instead:
    // this request goes through the site's own address, where the cookie is
    // sent, so it also works when the backend is hosted on another address.
    auth: (cb) => {
      const token = Cookies.get('accessToken');
      if (token) {
        cb({ token });
        return;
      }
      fetch('/api/user/socket-token', { credentials: 'include', cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => cb(data?.token ? { token: data.token } : {}))
        .catch(() => cb({}));
    },
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 20000,
  });

  // If the server refuses the connection (usually an expired login), Socket.IO
  // stops retrying. Refresh the login and try again, waiting longer each time.
  let retryDelay = 2000;
  socket.on('connect', () => {
    retryDelay = 2000;
  });
  socket.on('connect_error', (error) => {
    console.error('Socket connection error:', error?.message || error);
    if (socket.active) return; // Socket.IO is already retrying by itself

    const delay = retryDelay;
    retryDelay = Math.min(retryDelay * 2, 30000);
    fetch('/api/user/refresh-token', { method: 'POST', credentials: 'include' })
      .catch(() => undefined)
      .finally(() => {
        setTimeout(() => {
          if (sharedSocket === socket && consumerCount > 0 && !socket.connected) {
            socket.connect();
          }
        }, delay);
      });
  });

  trackPresence(socket);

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
  if (sharedSocket) {
    sharedSocket.removeAllListeners();
    sharedSocket.disconnect();
    sharedSocket = null;
    onlineSnapshot = null;
  }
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
          eventsRef.current.onConnect?.();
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
