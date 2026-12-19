import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  ChatUser as User,
  Chat,
  Message,
  ChatResponse,
  CreateChatRequest,
  SendMessageRequest,
  GetMessagesRequest,
  MarkAsReadRequest,
} from '@/types/chat';
import type { BookedSession } from '@/features/ChatInbox/oneToOneSessions';

const chatApiBaseUrl =
  process.env.NEXT_PUBLIC_API_URL || process.env.REACT_APP_API_URL || 'http://localhost:8000';

const chatApiServiceBaseUrl = `${chatApiBaseUrl}/api/chat/`;

export const chatApi = createApi({
  reducerPath: 'chatApi',
  baseQuery: fetchBaseQuery({
    baseUrl: chatApiServiceBaseUrl,
    credentials: 'include',
  }),
  tagTypes: ['Chat', 'Message', 'User', 'ChatUnread', 'ChatAssignments', 'ChatSessions'],
  endpoints: (builder) => ({
    // Get user's chats
    getUserChats: builder.query<ChatResponse, { page?: number; limit?: number }>({
      query: ({ page = 1, limit = 20 } = {}) => ({
        url: `list?page=${page}&limit=${limit}`,
        method: 'GET',
      }),
      providesTags: ['Chat'],
    }),

    // Unread messages across all chats (top-bar badge)
    getUnreadCount: builder.query<
      { status: string; data: { unreadMessages: number; unreadChats: number } },
      void
    >({
      query: () => ({
        url: 'unread-count',
        method: 'GET',
      }),
      providesTags: ['ChatUnread'],
    }),

    // Create a new chat
    createChat: builder.mutation<ChatResponse, CreateChatRequest>({
      query: (chatData) => ({
        url: 'create',
        method: 'POST',
        body: chatData,
        headers: {
          'Content-type': 'application/json',
        },
      }),
      invalidatesTags: ['Chat'],
    }),

    // Get chat details
    getChatDetails: builder.query<ChatResponse, string>({
      query: (chatId) => ({
        url: `${chatId}`,
        method: 'GET',
      }),
      providesTags: ['Chat'],
    }),

    // Get messages for a chat
    getChatMessages: builder.query<ChatResponse, GetMessagesRequest>({
      query: ({ chatId, page = 1, limit = 50, before }) => ({
        url: before
          ? `${chatId}/messages?limit=${limit}&before=${encodeURIComponent(before)}`
          : `${chatId}/messages?page=${page}&limit=${limit}`,
        method: 'GET',
      }),
      providesTags: ['Message'],
    }),

    // Send a text message
    sendMessage: builder.mutation<ChatResponse, SendMessageRequest>({
      query: ({ chatId, ...messageData }) => ({
        url: `${chatId}/messages`,
        method: 'POST',
        body: messageData,
        headers: {
          'Content-type': 'application/json',
        },
      }),
      invalidatesTags: ['Message', 'Chat'],
    }),

    // Send a message with file attachments
    sendFileMessage: builder.mutation<
      ChatResponse,
      { chatId: string; files: File[]; content?: string; replyTo?: string }
    >({
      query: ({ chatId, files, content, replyTo }) => {
        const formData = new FormData();
        files.forEach((file) => {
          formData.append('files', file);
        });
        if (content) formData.append('content', content);
        if (replyTo) formData.append('replyTo', replyTo);

        return {
          url: `${chatId}/messages/file`,
          method: 'POST',
          body: formData,
        };
      },
      invalidatesTags: ['Message', 'Chat'],
    }),

    // Mark message as read
    markMessageAsRead: builder.mutation<ChatResponse, MarkAsReadRequest>({
      query: ({ chatId }) => ({
        url: `${chatId}/messages/read`,
        method: 'POST',
      }),
    }),

    // Delete a message
    deleteMessage: builder.mutation<ChatResponse, { messageId: string }>({
      query: ({ messageId }) => ({
        url: `messages/${messageId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Message', 'Chat'],
    }),

    // Edit a message
    editMessage: builder.mutation<ChatResponse, { messageId: string; content: string }>({
      query: ({ messageId, content }) => ({
        url: `messages/${messageId}`,
        method: 'PUT',
        body: { content },
        headers: {
          'Content-type': 'application/json',
        },
      }),
      invalidatesTags: ['Message'],
    }),

    // Add participant to chat
    addParticipant: builder.mutation<ChatResponse, { chatId: string; userId: string }>({
      query: ({ chatId, userId }) => ({
        url: `${chatId}/participants`,
        method: 'POST',
        body: { userId },
        headers: {
          'Content-type': 'application/json',
        },
      }),
      invalidatesTags: ['Chat'],
    }),

    // Remove participant from chat
    removeParticipant: builder.mutation<ChatResponse, { chatId: string; userId: string }>({
      query: ({ chatId, userId }) => ({
        url: `${chatId}/participants/${userId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Chat'],
    }),

    // Leave chat
    leaveChat: builder.mutation<ChatResponse, string>({
      query: (chatId) => ({
        url: `${chatId}/leave`,
        method: 'POST',
      }),
      invalidatesTags: ['Chat'],
    }),

    // Get active assignments for a chat
    getChatAssignments: builder.query<ChatResponse, string>({
      query: (chatId) => ({
        url: `${chatId}/assignments`,
        method: 'GET',
      }),
      // Also refreshed when an assignment changes elsewhere (TopNavbar), so
      // the chat's side panel shows a new request for more time right away.
      providesTags: ['Chat', 'ChatAssignments'],
    }),

    // ── 1:1 sessions (the "1:1 session" pop-up in the chat's status bar) ──
    // Booked live sessions between the pair. The 1:1 sessions that came with
    // assignments are on the chat's assignments above.
    getChatSessions: builder.query<
      {
        status: string;
        data: {
          sessions: BookedSession[];
          doneCount: number;
          pair: { studentId: string; tutorId: string } | null;
        };
      },
      string
    >({
      query: (chatId) => ({ url: `${chatId}/sessions`, method: 'GET' }),
      // Also refreshed by TopNavbar when a session changes (chat_updated)
      providesTags: ['ChatSessions'],
    }),

    // The tutor's slots on a day (public). The full URLs below reach the
    // sessions, tutors and assignments routes outside /api/chat.
    getTutorSlots: builder.query<
      {
        success?: boolean;
        data?: { slot: string; duration: number; price: number; isBooked?: boolean; available?: boolean }[];
        message?: string;
      },
      { tutorId: string; date: string }
    >({
      query: ({ tutorId, date }) => ({
        url: `${chatApiBaseUrl}/api/tutors/profile/${tutorId}/slots?date=${encodeURIComponent(date)}`,
        method: 'GET',
      }),
      keepUnusedDataFor: 30,
    }),

    // Student books a slot; the answer carries the payment page link.
    bookChatSession: builder.mutation<
      { success: boolean; message?: string; data?: { checkoutUrl?: string; sessionId?: string } },
      { tutorId: string; date: string; slot: string; subject?: string }
    >({
      query: (body) => ({
        url: `${chatApiBaseUrl}/api/sessions/book`,
        method: 'POST',
        body: { subject: '1:1 Live Mentorship Session', ...body },
      }),
      invalidatesTags: ['ChatSessions'],
    }),

    // Student moves a paid session to another slot of the same length.
    rescheduleChatSession: builder.mutation<
      { success: boolean; message?: string },
      { id: string; date: string; slot: string }
    >({
      query: ({ id, date, slot }) => ({
        url: `${chatApiBaseUrl}/api/sessions/${id}`,
        method: 'PUT',
        body: { date, slot },
      }),
      invalidatesTags: ['ChatSessions', 'Chat'],
    }),

    // Student or tutor cancels (a paid session is refunded to the student).
    cancelChatSession: builder.mutation<{ success: boolean; message?: string }, string>({
      query: (id) => ({ url: `${chatApiBaseUrl}/api/sessions/${id}/cancel`, method: 'POST' }),
      invalidatesTags: ['ChatSessions', 'Chat'],
    }),

    // Student marks it done, which pays the tutor.
    completeChatSession: builder.mutation<{ success: boolean; message?: string }, string>({
      query: (id) => ({ url: `${chatApiBaseUrl}/api/sessions/${id}/complete`, method: 'POST' }),
      invalidatesTags: ['ChatSessions', 'Chat'],
    }),

    // Set or move the time of an assignment's 1:1 session (student or tutor).
    setOneToOneTime: builder.mutation<
      { status: string; message?: string },
      { assignmentId: string; at: string; minutes: number }
    >({
      query: ({ assignmentId, at, minutes }) => ({
        url: `${chatApiBaseUrl}/api/assignments/${assignmentId}/one-to-one-session`,
        method: 'PUT',
        body: { at, minutes },
      }),
      invalidatesTags: ['ChatAssignments'],
    }),

    // Remove that time (the session stays part of the work).
    clearOneToOneTime: builder.mutation<{ status: string; message?: string }, string>({
      query: (assignmentId) => ({
        url: `${chatApiBaseUrl}/api/assignments/${assignmentId}/one-to-one-session`,
        method: 'DELETE',
      }),
      invalidatesTags: ['ChatAssignments'],
    }),
  }),
});

export const {
  useGetUserChatsQuery,
  useGetUnreadCountQuery,
  useCreateChatMutation,
  useGetChatDetailsQuery,
  useGetChatMessagesQuery,
  useLazyGetChatMessagesQuery,
  useSendMessageMutation,
  useSendFileMessageMutation,
  useMarkMessageAsReadMutation,
  useDeleteMessageMutation,
  useEditMessageMutation,
  useAddParticipantMutation,
  useRemoveParticipantMutation,
  useLeaveChatMutation,
  useGetChatAssignmentsQuery,
  useGetChatSessionsQuery,
  useGetTutorSlotsQuery,
  useBookChatSessionMutation,
  useRescheduleChatSessionMutation,
  useCancelChatSessionMutation,
  useCompleteChatSessionMutation,
  useSetOneToOneTimeMutation,
  useClearOneToOneTimeMutation,
} = chatApi;

// Export types for use in components
export type { Chat, Message, User, CreateChatRequest, SendMessageRequest };
