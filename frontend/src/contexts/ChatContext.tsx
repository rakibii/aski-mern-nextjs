'use client';
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useSocket } from '@/lib/hooks/useSocket';
import { setOpenChatId } from '@/lib/chat/openChat';
import { toast } from 'sonner';
import {
  useGetUserChatsQuery,
  useGetChatMessagesQuery,
  useLazyGetChatMessagesQuery,
  useSendMessageMutation,
  useSendFileMessageMutation,
  useMarkMessageAsReadMutation,
  Chat,
  Message,
  User,
} from '@/lib/services/chat';
import { useGetUserQuery } from '@/lib/services/auth';
import { messageTextFor } from '@/features/ChatInbox/systemMessage';
import {
  mergeOlderMessages,
  dedupeOlderAgainstLive,
  toEpoch,
} from '@/lib/chat/messagePagination';

interface ChatContextType {
  // State
  selectedChat: Chat | null;
  chats: Chat[];
  messages: Message[];
  typingUsers: { [chatId: string]: User[] };
  onlineUsers: User[];
  isConnected: boolean;
  isLoading: boolean;
  chatsLoading: boolean;
  messagesLoading: boolean;
  chatsError: unknown;
  messagesError: unknown;
  currentUserId: string | null;

  // Actions
  selectChat: (chat: Chat) => void;
  sendMessage: (content: string, replyTo?: string) => void;
  retryMessage: (tempId: string) => void;
  sendFile: (files: File[], content?: string, replyTo?: string) => void;
  markMessageAsRead: (messageId?: string) => void;
  startTyping: () => void;
  stopTyping: () => void;
  refreshChats: () => void;
  refreshMessages: () => void;
  clearSelectedChat: () => void;
  loadOlderMessages: () => void;
  hasMoreMessages: boolean;
  loadingOlderMessages: boolean;
  removeChatLocally: (chatId: string) => void;
  loadMoreChats: () => void;
  hasMoreChats: boolean;
}

// Conversations loaded per step in the inbox ("Load more" adds another step).
const CHATS_PAGE_SIZE = 50;

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const useChatContext = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChatContext must be used within a ChatProvider');
  }
  return context;
};

interface ChatProviderProps {
  children: React.ReactNode;
}

export const ChatProvider: React.FC<ChatProviderProps> = ({ children }) => {
  // Local state
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typingUsers, setTypingUsers] = useState<{ [chatId: string]: User[] }>({});
  const [onlineUsers, setOnlineUsers] = useState<User[]>([]);
  const [pendingMessages, setPendingMessages] = useState<Message[]>([]);
  const [olderMessages, setOlderMessages] = useState<Message[]>([]);
  const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [chatLimit, setChatLimit] = useState(CHATS_PAGE_SIZE);

  // Get current user
  const { data: userData } = useGetUserQuery();
  const currentUserId = userData?.user?._id || null;

  // RTK Query hooks
  const {
    data: chatsData,
    isLoading: chatsLoading,
    error: chatsError,
    refetch: refetchChats,
  } = useGetUserChatsQuery({ limit: chatLimit });
  const {
    data: messagesData,
    isLoading: messagesLoading,
    error: messagesError,
    refetch: refetchMessages,
  } = useGetChatMessagesQuery(selectedChat ? { chatId: selectedChat._id } : { chatId: '' }, {
    skip: !selectedChat,
    refetchOnMountOrArgChange: true,
  });

  const [sendMessageMutation] = useSendMessageMutation();
  const [sendFileMutation] = useSendFileMessageMutation();
  const [markAsReadMutation] = useMarkMessageAsReadMutation();
  const [fetchOlderMessages] = useLazyGetChatMessagesQuery();

  const connectionRef = useRef<boolean | null>(null);
  const joinedChatsRef = useRef<Set<string>>(new Set());
  // Open chat id, readable from socket callbacks that outlive a render
  const selectedChatIdRef = useRef<string | null>(null);
  // Set when the live connection drops, so we can catch up when it returns
  const wasDisconnectedRef = useRef(false);
  // Sends run in order; the backup (REST) route waits for the one before it
  const sendChainRef = useRef<Promise<void>>(Promise.resolve());
  const markReadInFlightRef = useRef<Record<string, boolean>>({});
  const lastReadTimeRef = useRef<Record<string, number>>({});
  const readTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const markChatReadRef = useRef<(chatId: string) => void>(() => {});
  // The open chat's messages as last shown, so a reload can keep the ones it
  // no longer returns (see the messagesData effect below).
  const messagesRef = useRef<Message[]>([]);

  const normalizeId = useCallback((value: any) => {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'object' && value._id) {
      return typeof value._id === 'string' ? value._id : value._id.toString?.() || '';
    }
    return value.toString?.() || '';
  }, []);

  const applyLocalRead = useCallback(
    (chatId: string) => {
      if (!currentUserId) {
        return;
      }

      setMessages((prev) =>
        prev.map((msg) => {
          const senderId = normalizeId(msg.sender);
          const existingReadBy = msg.readBy || [];
          const alreadyRead = existingReadBy.some(
            (entry) => normalizeId(entry.user) === currentUserId
          );

          if (senderId === currentUserId || alreadyRead) return msg;

          return {
            ...msg,
            readBy: [...existingReadBy, { user: currentUserId as string, readAt: new Date() }],
          };
        })
      );

      setChats((prev) =>
        prev.map((chat) => (chat._id === chatId ? { ...chat, unreadCount: 0 } : chat))
      );
    },
    [currentUserId, normalizeId]
  );

  // Socket connection with event handlers
  const {
    isConnected,
    isSocketConnected,
    sendMessage: socketSendMessage,
    joinChat,
    startTyping: socketStartTyping,
    stopTyping: socketStopTyping,
    markAsRead: socketMarkAsRead,
  } = useSocket({
    onSocketError: (data: any) => {
      toast.error(data?.message || 'Something went wrong in the chat.');
    },
    onDisconnect: () => {
      wasDisconnectedRef.current = true;
    },
    onConnect: () => {
      // Catch up on anything that arrived while the connection was down
      if (wasDisconnectedRef.current) {
        wasDisconnectedRef.current = false;
        refetchChats();
        if (selectedChatIdRef.current) {
          refetchMessages();
        }
      }
    },
    onMessageReceived: (data: any) => {
      const message = data.message || data;
      const messageChatId = normalizeId(message?.chat);

      if (!messageChatId) {
        return;
      }

      // Our own message coming back: drop its "sending" copy
      if (data?.tempId) {
        setPendingMessages((prev) => prev.filter((m) => m.tempId !== data.tempId));
      }

      const senderId = normalizeId(message?.sender);
      const isOwnMessage = Boolean(currentUserId && senderId === currentUserId);
      const isSelectedChat = Boolean(selectedChat && messageChatId === selectedChat._id);

      // Only add message if it's for the currently selected chat
      if (isSelectedChat) {
        setMessages((prev) => {
          const incomingId = normalizeId(message?._id);
          const exists = incomingId
            ? prev.find((m) => normalizeId(m._id) === incomingId)
            : prev.find((m) => m._id === message._id);
          if (exists) return prev;
          return [...prev, message];
        });

        if (!isOwnMessage) {
          markChatReadRef.current(messageChatId);
        }
      }

      // Update last message + unread counts + ordering
      setChats((prev) => {
        const chatIndex = prev.findIndex((chat) => chat._id === messageChatId);
        if (chatIndex === -1) {
          refetchChats();
          return prev;
        }

        const existingChat = prev[chatIndex];
        const currentUnread = existingChat.unreadCount || 0;
        const nextUnread = isOwnMessage ? currentUnread : isSelectedChat ? 0 : currentUnread + 1;

        const previewContent = message.content?.trim()
          ? messageTextFor(message, currentUserId)
          : message.type === 'offer'
            ? 'Custom offer'
            : message.attachments && message.attachments.length > 0
              ? 'Attachment'
              : 'File';

        const updatedChat = {
          ...existingChat,
          lastMessage: {
            content: previewContent,
            sender: message.sender,
            createdAt: message.createdAt,
            type: message.type,
            meta: message.meta,
            attachments: message.attachments,
          },
          unreadCount: nextUnread,
        };

        const nextChats = [...prev];
        nextChats.splice(chatIndex, 1);
        nextChats.unshift(updatedChat);
        return nextChats;
      });
    },

    onMessageEdited: (data: any) => {
      console.log('Message edited:', data);
      const editedMessage = data?.message || data;
      const editedChatId = data?.chatId || normalizeId(editedMessage?.chat);

      if (selectedChat && editedChatId === selectedChat._id && editedMessage?._id) {
        setMessages((prev) =>
          prev.map((msg) => (msg._id === editedMessage._id ? { ...msg, ...editedMessage } : msg))
        );
      }

      if (editedChatId) {
        refetchChats();
      }
    },

    onMessageDeleted: (data: any) => {
      console.log('Message deleted:', data);
      const messageId = data?.messageId ? normalizeId(data.messageId) : '';
      const deletedChatId = data?.chatId ? normalizeId(data.chatId) : '';

      if (selectedChat && deletedChatId === selectedChat._id && messageId) {
        setMessages((prev) =>
          prev.map((msg) =>
            normalizeId(msg._id) === messageId
              ? { ...msg, isDeleted: true, content: '', attachments: [] }
              : msg
          )
        );
      }

      // The server sends the chat's new latest message (or null) when the
      // deleted one was the inbox preview.
      if (deletedChatId && data && Object.prototype.hasOwnProperty.call(data, 'lastMessage')) {
        const nextLast = data.lastMessage;
        setChats((prev) =>
          prev.map((chat) =>
            chat._id === deletedChatId
              ? {
                  ...chat,
                  lastMessage: nextLast
                    ? {
                        content: nextLast.content || '',
                        sender: nextLast.sender,
                        createdAt: nextLast.createdAt,
                        type: nextLast.type,
                        attachments: nextLast.attachments,
                      }
                    : undefined,
                }
              : chat
          )
        );
      }

      if (deletedChatId) {
        refetchChats();
      }
    },

    onTypingStart: ({ chatId, userId, userName }) => {
      console.log('User started typing:', { chatId, userId, userName });

      // Only show typing for current chat and exclude current user
      if (selectedChat && chatId === selectedChat._id && userId !== currentUserId) {
        setTypingUsers((prev) => {
          const currentTyping = prev[chatId] || [];
          const userExists = currentTyping.find((u) => u._id === userId);

          if (userExists) return prev;

          return {
            ...prev,
            [chatId]: [...currentTyping, { _id: userId, name: userName, email: '' }],
          };
        });
      }
    },

    onTypingStop: ({ chatId, userId }) => {
      console.log('User stopped typing:', { chatId, userId });

      setTypingUsers((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] || []).filter((u) => u._id !== userId),
      }));
    },

    onUserOnline: ({ userId, status, userData }) => {
      console.log('User online status:', { userId, status });

      if (status === 'online') {
        setOnlineUsers((prev) => {
          const userIndex = prev.findIndex((u) => u._id === userId);
          if (userIndex !== -1) {
            const next = [...prev];
            next[userIndex] = { ...next[userIndex], ...(userData || {}), isActive: true };
            return next;
          }

          return [
            ...prev,
            {
              _id: userId,
              name: userData?.name || '',
              email: userData?.email || '',
              avatar: userData?.avatar,
              isActive: true,
            },
          ];
        });
      }
    },

    onUserOffline: ({ userId }) => {
      console.log('User went offline:', { userId });
      setOnlineUsers((prev) => prev.filter((u) => u._id !== userId));
    },

    onOnlineUsers: ({ users }) => {
      if (Array.isArray(users)) {
        setOnlineUsers(users.map((user: any) => ({ ...user, isActive: true })));
      }
    },

    onMessageRead: ({ chatId, messageId, userId }) => {
      console.log('Message read:', { chatId, messageId, userId });

      if (currentUserId && userId === currentUserId) {
        return;
      }

      const normalizedMessageId = messageId ? normalizeId(messageId) : '';

      if (selectedChat && normalizeId(chatId) === selectedChat._id && userId) {
        setMessages((prev) =>
          prev.map((msg) => {
            const senderId = normalizeId(msg.sender);
            const readBy = msg.readBy || [];
            const alreadyRead = readBy.some((entry) => normalizeId(entry.user) === userId);

            if (normalizedMessageId) {
              if (normalizeId(msg._id) !== normalizedMessageId || alreadyRead) return msg;
              return {
                ...msg,
                readBy: [...readBy, { user: userId, readAt: new Date() }],
              };
            }

            if (senderId !== currentUserId || alreadyRead) return msg;

            return {
              ...msg,
              readBy: [...readBy, { user: userId, readAt: new Date() }],
            };
          })
        );
      }
    },
    onChatUpdated: () => {
      refetchChats();
    },
  });

  useEffect(() => {
    if (connectionRef.current === null) {
      connectionRef.current = isConnected;
      return;
    }

    // Only a dropped connection is worth a message. Reconnecting is silent:
    // opening the chat connects a moment after the page loads, which used to
    // show "Realtime connection restored" when nothing had been lost.
    if (connectionRef.current && !isConnected) {
      toast.error('Realtime connection lost. Messages may be delayed.');
    }

    connectionRef.current = isConnected;
  }, [isConnected]);

  // Update local state when RTK Query data changes
  useEffect(() => {
    if (chatsData?.data?.chats) {
      console.log('Updating chats from API:', chatsData.data.chats.length);
      const normalized = chatsData.data.chats.map((chat: any) => ({
        ...chat,
        participants: Array.isArray(chat.participants)
          ? chat.participants.map((participant: any) => participant.user || participant)
          : [],
      }));
      setChats(normalized);
      setSelectedChat((prev) => {
        if (!prev) return prev;
        const updated = normalized.find((chat: any) => chat._id === prev._id);
        return updated || prev;
      });
    }
  }, [chatsData]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (messagesData?.data?.messages) {
      const incoming: Message[] = messagesData.data.messages;
      // A reload returns only the newest page. Messages that were already on
      // screen but are older than that page move to the "older" list, so no
      // gap opens between the older messages and the newest page.
      const chatId = selectedChatIdRef.current;
      const incomingIds = new Set(incoming.map((message) => normalizeId(message._id)));
      const oldestIncoming = incoming.length
        ? Math.min(...incoming.map((message) => toEpoch(message.createdAt as string)))
        : Infinity;
      const kept = messagesRef.current.filter(
        (message) =>
          normalizeId(message.chat) === chatId &&
          !incomingIds.has(normalizeId(message._id)) &&
          toEpoch(message.createdAt as string) < oldestIncoming
      );
      if (kept.length) {
        setOlderMessages((prev) =>
          mergeOlderMessages(
            prev,
            kept,
            (message) => normalizeId(message._id),
            (message) => toEpoch(message.createdAt as string)
          )
        );
      }
      setMessages(incoming);
    }
  }, [messagesData, normalizeId]);

  useEffect(() => {
    if (selectedChat) {
      refetchMessages();
    }
  }, [selectedChat, refetchMessages]);

  // Join chat rooms for all available conversations
  useEffect(() => {
    if (!isConnected) {
      joinedChatsRef.current.clear();
      return;
    }

    chats.forEach((chat) => {
      if (!joinedChatsRef.current.has(chat._id)) {
        joinChat(chat._id);
        joinedChatsRef.current.add(chat._id);
      }
    });
  }, [chats, isConnected, joinChat]);

  const markChatReadOnce = useCallback(
    (chatId: string) => {
      if (!chatId || !currentUserId) {
        return;
      }

      // At most one call per chat every 1.5 seconds. A call inside that
      // window is not dropped (that left later messages unread): it runs once
      // when the window ends.
      const now = Date.now();
      const waitMs = 1500 - (now - (lastReadTimeRef.current[chatId] || 0));
      if (markReadInFlightRef.current[chatId] || waitMs > 0) {
        applyLocalRead(chatId);
        if (!readTimersRef.current[chatId]) {
          readTimersRef.current[chatId] = setTimeout(() => {
            delete readTimersRef.current[chatId];
            markChatReadRef.current(chatId);
          }, Math.max(waitMs, 250));
        }
        return;
      }

      markReadInFlightRef.current[chatId] = true;
      lastReadTimeRef.current[chatId] = now;

      applyLocalRead(chatId);

      const finalize = () => {
        markReadInFlightRef.current[chatId] = false;
      };

      if (isConnected) {
        socketMarkAsRead(chatId);
        finalize();
        return;
      }

      markAsReadMutation({ chatId })
        .unwrap()
        .then(() => finalize())
        .catch((error: any) => {
          console.error('Failed to mark messages as read:', error);
          markReadInFlightRef.current[chatId] = false;
        });
    },
    [applyLocalRead, currentUserId, isConnected, markAsReadMutation, socketMarkAsRead]
  );

  useEffect(() => {
    markChatReadRef.current = markChatReadOnce;
  }, [markChatReadOnce]);

  // Pending "mark as read" timers are cancelled when the chat page closes.
  useEffect(
    () => () => {
      Object.values(readTimersRef.current).forEach((timer) => clearTimeout(timer));
      readTimersRef.current = {};
    },
    []
  );

  // Action handlers
  const selectChat = useCallback(
    (chat: Chat) => {
      console.log('Selecting chat:', chat._id);

      if (selectedChat?._id === chat._id) {
        return;
      }

      const previousChatId = selectedChat?._id;

      setSelectedChat(chat);
      setMessages([]);
      setOlderMessages([]);
      setOlderHasMore(null);

      setChats((prev) =>
        prev.map((existing) =>
          existing._id === chat._id ? { ...existing, unreadCount: 0 } : existing
        )
      );

      // Clear typing users for previous chat
      if (previousChatId) {
        setTypingUsers((prev) => ({
          ...prev,
          [previousChatId]: [],
        }));
      }

      markChatReadRef.current(chat._id);
    },
    [selectedChat]
  );

  useEffect(() => {
    selectedChatIdRef.current = selectedChat?._id || null;
    setOpenChatId(selectedChat?._id || null);
  }, [selectedChat]);

  // Leaving the Messages page: no chat is open any more
  useEffect(() => () => setOpenChatId(null), []);

  // Add a confirmed message to the open chat (if it is still the one open)
  const showConfirmedMessage = useCallback(
    (message: any) => {
      const chatId = normalizeId(message?.chat);
      if (!message || !chatId || chatId !== selectedChatIdRef.current) return;
      setMessages((prev) => {
        const id = normalizeId(message._id);
        if (id && prev.some((m) => normalizeId(m._id) === id)) return prev;
        return [...prev, message];
      });
    },
    [normalizeId]
  );

  const deliverMessage = useCallback(
    (chatId: string, content: string, tempId: string, replyTo?: string) => {
      const confirm = (message: any) => {
        setPendingMessages((prev) => prev.filter((m) => m.tempId !== tempId));
        showConfirmedMessage(message);
      };
      const markFailed = (reason?: string) => {
        setPendingMessages((prev) =>
          prev.map((m) => (m.tempId === tempId ? { ...m, status: 'error', failReason: reason } : m))
        );
      };

      const viaRest = async () => {
        try {
          const result = await sendMessageMutation({ chatId, content, replyTo, tempId }).unwrap();
          const saved = (result as any)?.data;
          confirm(saved);
          if (saved) {
            setChats((prev) =>
              prev.map((chat) =>
                chat._id === chatId
                  ? {
                      ...chat,
                      lastMessage: {
                        content: saved.content || '',
                        sender: saved.sender,
                        createdAt: saved.createdAt,
                      },
                    }
                  : chat
              )
            );
          }
        } catch (error: any) {
          console.error('Failed to send message:', error);
          markFailed(error?.data?.message || 'Could not send. Tap to retry.');
        }
      };

      const run = async () => {
        if (!isSocketConnected()) {
          // Backup route: wait for it, so the next message stays in order
          await viaRest();
          return;
        }

        // Live route: the server keeps messages from one connection in order,
        // so the next message doesn't need to wait for this confirmation.
        socketSendMessage(chatId, content, replyTo, tempId).then((result) => {
          if (result.ok) {
            confirm(result.message);
            return;
          }
          if (result.code === 'NOT_CONNECTED') {
            void viaRest();
            return;
          }
          if (result.code === 'TIMEOUT') {
            markFailed('No reply from the chat server. Tap to retry.');
            return;
          }
          // The server refused it (for example, the chat is locked)
          markFailed(result.error);
          toast.error(result.error || 'Message could not be sent.');
        });
      };

      sendChainRef.current = sendChainRef.current.then(run, run);
    },
    [isSocketConnected, sendMessageMutation, showConfirmedMessage, socketSendMessage]
  );

  const sendMessage = useCallback(
    (content: string, replyTo?: string) => {
      if (!selectedChat || !userData?.user || !content.trim()) {
        console.warn('Cannot send message: no chat selected, empty content, or not logged in');
        return;
      }

      const tempId = `temp-${Date.now()}-${Math.random()}`;
      const optimisticMessage: Message = {
        _id: tempId,
        tempId,
        status: 'sending',
        chat: selectedChat._id,
        sender: userData.user,
        content,
        type: 'text',
        replyTo: replyTo as any,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        readBy: [],
        isEdited: false,
        isDeleted: false,
      };

      // Shown as "sending" until the server confirms it
      setPendingMessages((prev) => [...prev, optimisticMessage]);
      deliverMessage(selectedChat._id, content, tempId, replyTo);
    },
    [selectedChat, userData, deliverMessage]
  );

  // Send a failed message again
  const retryMessage = useCallback(
    (tempId: string) => {
      const failed = pendingMessages.find((m) => m.tempId === tempId && m.status === 'error');
      if (!failed) return;
      // Text messages only; failed files are sent again from the composer
      if (failed.type && failed.type !== 'text') return;

      setPendingMessages((prev) =>
        prev.map((m) =>
          m.tempId === tempId ? { ...m, status: 'sending', failReason: undefined } : m
        )
      );
      const replyTo = normalizeId((failed as any).replyTo) || undefined;
      deliverMessage(normalizeId(failed.chat), failed.content || '', tempId, replyTo);
    },
    [pendingMessages, deliverMessage, normalizeId]
  );

  const sendFile = useCallback(
    async (files: File[], content?: string, replyTo?: string) => {
      if (!selectedChat || !userData?.user) {
        console.warn('Cannot send files: no chat selected or user not logged in');
        return;
      }

      const tempId = `temp-${Date.now()}-${Math.random()}`;
      const hasImages = files.some((f) => f.type.startsWith('image/'));
      const hasVideos = files.some((f) => f.type.startsWith('video/'));
      const messageType = hasImages ? 'image' : hasVideos ? 'video' : 'file';

      const optimisticMessage: Message = {
        _id: tempId,
        tempId,
        status: 'sending',
        chat: selectedChat._id,
        sender: userData.user,
        content: content || '',
        type: messageType as any,
        attachments: files.map((f) => ({
          filename: f.name,
          originalName: f.name,
          mimetype: f.type,
          size: f.size,
          url: URL.createObjectURL(f),
        })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        readBy: [],
        isEdited: false,
        isDeleted: false,
      };

      setPendingMessages((prev) => [...prev, optimisticMessage]);

      try {
        await sendFileMutation({
          chatId: selectedChat._id,
          files,
          content,
          replyTo,
        }).unwrap();

        setPendingMessages((prev) => prev.filter((m) => m.tempId !== tempId));

        optimisticMessage.attachments?.forEach((a) => {
          if (a.url.startsWith('blob:')) URL.revokeObjectURL(a.url);
        });

        toast.success(files.length > 1 ? 'Files sent' : 'File sent');
        refetchMessages();
      } catch (error: any) {
        console.error('Failed to send files:', error);
        setPendingMessages((prev) =>
          prev.map((m) => (m.tempId === tempId ? { ...m, status: 'error' } : m))
        );
        const message =
          error?.data?.message || error?.message || 'Unable to send files. Please try again.';
        toast.error(message);
      }
    },
    [selectedChat, userData, sendFileMutation, refetchMessages]
  );

  const markMessageAsRead = useCallback(async () => {
    if (!selectedChat) {
      console.warn('Cannot mark message as read: no chat selected');
      return;
    }

    try {
      markChatReadOnce(selectedChat._id);
      console.log('Messages marked as read for chat:', selectedChat._id);
    } catch (error) {
      console.error('Failed to mark message as read:', error);
    }
  }, [selectedChat, markChatReadOnce]);

  const startTyping = useCallback(() => {
    if (selectedChat && isConnected) {
      socketStartTyping(selectedChat._id);
    }
  }, [selectedChat, isConnected, socketStartTyping]);

  const stopTyping = useCallback(() => {
    if (selectedChat && isConnected) {
      socketStopTyping(selectedChat._id);
    }
  }, [selectedChat, isConnected, socketStopTyping]);

  const refreshChats = useCallback(() => {
    console.log('Refreshing chats');
    refetchChats();
  }, [refetchChats]);

  const refreshMessages = useCallback(() => {
    console.log('Refreshing messages');
    refetchMessages();
  }, [refetchMessages]);

  const loadOlderMessages = useCallback(async () => {
    if (!selectedChat || loadingOlder) return;
    const loaded = [...olderMessages, ...messages];
    if (!loaded.length) return;
    const oldest = loaded.reduce(
      (min, message) =>
        toEpoch(message.createdAt as string) < toEpoch(min.createdAt as string) ? message : min,
      loaded[0]
    );
    const cursor = oldest?.createdAt;
    if (!cursor) return;

    setLoadingOlder(true);
    try {
      const res = await fetchOlderMessages({
        chatId: selectedChat._id,
        before: new Date(cursor).toISOString(),
      }).unwrap();
      const older = res?.data?.messages || [];
      setOlderMessages((prev) =>
        mergeOlderMessages(
          prev,
          older,
          (message) => normalizeId(message._id),
          (message) => toEpoch(message.createdAt as string)
        )
      );
      setOlderHasMore(Boolean(res?.data?.hasMore));
    } catch (error) {
      console.error('Failed to load older messages:', error);
      toast.error('Could not load older messages.');
    } finally {
      setLoadingOlder(false);
    }
  }, [selectedChat, loadingOlder, olderMessages, messages, fetchOlderMessages, normalizeId]);

  const clearSelectedChat = useCallback(() => {
    setSelectedChat(null);
    setMessages([]);
    setOlderMessages([]);
    setOlderHasMore(null);
  }, []);

  // A chat this person deleted leaves the list straight away (and is closed),
  // so it cannot be opened again before the list reloads.
  const removeChatLocally = useCallback((chatId: string) => {
    setChats((prev) => prev.filter((chat) => chat._id !== chatId));
    setSelectedChat((prev) => (prev && prev._id === chatId ? null : prev));
    if (selectedChatIdRef.current === chatId) {
      setMessages([]);
      setOlderMessages([]);
      setOlderHasMore(null);
    }
  }, []);

  const totalChats = Number(chatsData?.data?.totalChats || 0);
  const hasMoreChats = totalChats > (chatsData?.data?.chats?.length || 0);
  const loadMoreChats = useCallback(() => {
    setChatLimit((limit) => limit + CHATS_PAGE_SIZE);
  }, []);

  const totalMessagePages = messagesData?.data?.totalPages || 1;
  const hasMoreMessages =
    Boolean(selectedChat) && (olderHasMore !== null ? olderHasMore : totalMessagePages > 1);
  const visibleOlderMessages = dedupeOlderAgainstLive(olderMessages, messages, (message) =>
    normalizeId(message._id)
  );
  const combinedMessages = [
    ...visibleOlderMessages,
    ...messages,
    ...pendingMessages.filter((pm) => pm.chat === selectedChat?._id),
  ];

  const contextValue: ChatContextType = {
    // State
    selectedChat,
    chats,
    messages: combinedMessages,
    typingUsers,
    onlineUsers,
    isConnected,
    isLoading: chatsLoading || messagesLoading,
    chatsLoading,
    messagesLoading,
    chatsError,
    messagesError,
    currentUserId,

    // Actions
    selectChat,
    sendMessage,
    retryMessage,
    sendFile,
    markMessageAsRead,
    startTyping,
    stopTyping,
    refreshChats,
    refreshMessages,
    clearSelectedChat,
    loadOlderMessages,
    hasMoreMessages,
    loadingOlderMessages: loadingOlder,
    removeChatLocally,
    loadMoreChats,
    hasMoreChats,
  };

  return <ChatContext.Provider value={contextValue}>{children}</ChatContext.Provider>;
};

export default ChatProvider;
