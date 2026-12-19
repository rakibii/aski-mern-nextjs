'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { finishLogout } from '@/lib/auth/finishLogout';
import { Search, User, Plus, ChevronDown, LogOut, Settings, Menu, KeyRound } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'nextjs-toploader/app';
import { useGetUserQuery, useLogoutUserMutation } from '@/lib/services/auth';
import {
  useGetNotificationsQuery,
  useMarkAllReadMutation,
  useMarkNotificationReadMutation,
} from '@/lib/services/notifications';
import { notificationsApi } from '@/lib/services/notifications';
import { useAppDispatch } from '@/lib/hooks';
import { openModal } from '@/lib/features/ui/uiSlice';
import { useSocket } from '@/lib/hooks/useSocket';
import { chatApi, useGetUnreadCountQuery } from '@/lib/services/chat';
import { getOpenChatId } from '@/lib/chat/openChat';
import { toast } from 'sonner';
import Link from 'next/link';
import { assignmentsApi } from '@/lib/services/assignments';
import { submissionsApi } from '@/lib/services/submissions';
import { proposalsApi } from '@/lib/services/proposals';
import { RoleBadge } from '@/components/common/RoleBadge';
import { RealtimeStatusNotice } from '@/components/common/RealtimeStatusNotice';
import { isSystemMessage, messageTextFor } from '@/features/ChatInbox/systemMessage';

interface TopNavbarProps {
  userName?: string;
  greeting?: string;
  notificationCount?: number;
  onSearch?: (query: string) => void;
  onNotificationClick?: () => void;
  onProfileClick?: () => void;
  /** Opens the side menu on phones, where the sidebar is hidden. */
  onMenuClick?: () => void;
}

// Greeting for the visitor's own time of day.
const greetingForHour = (hour: number) => {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
};

// The server (and the first paint in the browser) says "Hello", so the
// server's clock and time zone never decide the greeting.
const noSubscribe = () => () => {};
const useTimeGreeting = () =>
  useSyncExternalStore(
    noSubscribe,
    () => greetingForHour(new Date().getHours()),
    () => 'Hello'
  );

const TopNavbar = ({
  greeting,
  notificationCount = 0,
  onSearch,
  onMenuClick,
  onNotificationClick,
}: TopNavbarProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const { data: userData } = useGetUserQuery();
  const [logoutUser] = useLogoutUserMutation();

  const user = userData?.user;
  const timeGreeting = useTimeGreeting();
  // Teachers answer questions; only students post them.
  const isTutor = Array.isArray(user?.roles) && user.roles.includes('tutor');
  // Notifications arrive live over the chat connection, and are reloaded when
  // it comes back after a drop. The slow polling is only a safety net, and it
  // pauses while the window is in the background.
  const { data: notificationsData, refetch: refetchNotifications } = useGetNotificationsQuery(
    { page: 1, limit: 6 },
    { skip: !user, pollingInterval: 120000, skipPollingIfUnfocused: true }
  );
  const [markNotificationRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllReadMutation();

  const notifications = notificationsData?.data?.notifications || [];
  const unreadCount = notificationsData?.data?.unreadCount ?? notificationCount;

  // Unread chat messages for the Messages button. Updated live from the chat
  // connection; the slow polling is only a safety net.
  const { data: unreadData, refetch: refetchUnread } = useGetUnreadCountQuery(undefined, {
    skip: !user,
    pollingInterval: 120000,
    skipPollingIfUnfocused: true,
  });
  const unreadMessages = unreadData?.data?.unreadMessages ?? 0;
  const unreadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshUnread = useCallback(() => {
    if (!user) return;
    if (unreadTimerRef.current) clearTimeout(unreadTimerRef.current);
    unreadTimerRef.current = setTimeout(() => {
      unreadTimerRef.current = null;
      refetchUnread();
    }, 400);
  }, [user, refetchUnread]);
  useEffect(
    () => () => {
      if (unreadTimerRef.current) clearTimeout(unreadTimerRef.current);
    },
    []
  );

  // Set when the live connection drops, so we can catch up when it returns
  const wasDisconnectedRef = useRef(false);

  useSocket({
    onDisconnect: () => {
      wasDisconnectedRef.current = true;
    },
    onConnect: ({ recovered }) => {
      if (!wasDisconnectedRef.current) return;
      wasDisconnectedRef.current = false;
      // After a short drop the server delivers what was sent meanwhile.
      // Otherwise reload what may have changed while the connection was down.
      if (recovered || !user) return;
      refetchNotifications();
      refreshUnread();
      dispatch(assignmentsApi.util.invalidateTags(['Assignment', 'Assignments']));
      dispatch(proposalsApi.util.invalidateTags(['Proposal', 'Proposals']));
      dispatch(submissionsApi.util.invalidateTags(['Submission', 'Submissions']));
      dispatch(chatApi.util.invalidateTags(['ChatAssignments', 'ChatSessions']));
    },
    onMessageReceived: (payload) => {
      if (!user) return;
      const message = payload?.message || payload;
      const senderId = String(message?.sender?._id || message?.sender || '');
      const chatId = String(message?.chat?._id || message?.chat || payload?.chatId || '');
      if (!chatId || senderId === String(user._id)) return;

      refreshUnread();

      // Already looking at this chat: no pop-up needed
      const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
      if (getOpenChatId() === chatId && isVisible) return;

      // Notices that come with a bell notification of their own (such as a
      // request for more time) don't pop up a second time.
      if (isSystemMessage(message) && message?.meta?.silent) return;

      const text = messageTextFor(message, user._id).trim();
      const preview = text
        ? text.length > 90
          ? `${text.slice(0, 87)}...`
          : text
        : message?.attachments?.length
          ? 'Sent an attachment'
          : 'Sent you a message';

      const title = isSystemMessage(message)
        ? 'Message from Aski'
        : `New message from ${message?.sender?.name || 'someone'}`;
      toast(title, {
        id: `chat-${chatId}`,
        description: preview,
        action: {
          label: 'Open',
          onClick: () => router.push(`/user/messages?chatId=${chatId}`),
        },
      });
    },
    onUnreadChanged: () => {
      refreshUnread();
      if (user) refetchNotifications();
    },
    onNotification: (payload) => {
      if (!user) return;
      const incoming = payload?.notification || payload;
      if (!incoming?._id) return;
      // Only notifications for the side this sign-in is on (student or
      // teacher); the server filters the bell list the same way.
      const forSide = incoming.side;
      if (user.side && forSide && forSide !== 'any' && forSide !== user.side) return;

      const isProposalReceived = incoming.type === 'proposal_received';

      // Message notifications already got a "New message" pop-up above
      if (incoming.type !== 'new_message') {
        toast(incoming.title || 'New notification', {
          description: isProposalReceived ? 'A new proposal has been received.' : incoming.message,
          action: incoming.link
            ? {
              label: 'View',
              onClick: () => router.push(resolveNotificationLink(incoming.link)),
            }
            : undefined,
        });
      }

      dispatch(
        notificationsApi.util.updateQueryData(
          'getNotifications',
          { page: 1, limit: 6 },
          (draft) => {
            if (!draft?.data) return;
            const exists = draft.data.notifications.some(
              (notification) => notification._id === incoming._id
            );
            if (!exists) {
              draft.data.notifications.unshift(incoming);
              draft.data.notifications = draft.data.notifications.slice(0, 6);
            }
            if (!incoming.isRead) {
              draft.data.unreadCount = (draft.data.unreadCount || 0) + 1;
            }
          }
        )
      );

      const assignmentId =
        incoming?.data?.assignmentId ||
        incoming?.assignmentId ||
        incoming?.assignment?._id ||
        incoming?.assignment;

      if (assignmentId) {
        dispatch(
          assignmentsApi.util.invalidateTags([
            { type: 'Assignment', id: assignmentId },
            'Assignments',
          ])
        );
        dispatch(
          proposalsApi.util.invalidateTags([
            { type: 'Proposals', id: `assignment-${assignmentId}` },
            'Proposals',
          ])
        );
        dispatch(submissionsApi.util.invalidateTags(['Submissions']));
        // The chat's side panel lists the pair's work (overdue, extra time)
        dispatch(chatApi.util.invalidateTags(['ChatAssignments']));
      }
    },
    onChatUpdated: (payload) => {
      if (!payload) return;
      // A 1:1 session was booked, moved, cancelled or done (chat pop-up)
      if (payload.sessionId) dispatch(chatApi.util.invalidateTags(['ChatSessions']));
      const assignmentId = payload.assignmentId;
      if (!assignmentId) return;
      dispatch(chatApi.util.invalidateTags(['ChatAssignments']));
      dispatch(
        assignmentsApi.util.invalidateTags([
          { type: 'Assignment', id: assignmentId },
          'Assignments',
        ])
      );
      dispatch(
        proposalsApi.util.invalidateTags([
          { type: 'Proposals', id: `assignment-${assignmentId}` },
          'Proposals',
        ])
      );
    },
  });

  const handleLogout = async () => {
    try {
      await logoutUser({}).unwrap();
    } catch (error) {
      console.error('Logout failed:', error);
    } finally {
      // Always end the session here, even if the server call failed.
      finishLogout(dispatch);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch && searchQuery.trim()) {
      onSearch(searchQuery.trim());
    }
  };

  const handlePostAssignment = (data: any) => {
    console.log('Assignment posted:', data);
    // Handle assignment posting logic here
  };

  const handleNotificationClick = () => {
    setShowNotifications(!showNotifications);
    if (onNotificationClick) {
      onNotificationClick();
    }
    if (!showNotifications) {
      refetchNotifications();
    }
  };

  const handleNotificationItemClick = async (notification: any) => {
    if (!notification.isRead) {
      await markNotificationRead(notification._id).unwrap();
    }
    if (notification.link) {
      router.push(resolveNotificationLink(notification.link));
    }
    setShowNotifications(false);
  };

  return (
    <header className="relative border-b bg-white px-3 py-2 md:border-b-0 md:bg-[#f6f6f6] md:px-6 md:py-4 md:short:py-2.5">
      <div className="flex items-center justify-between gap-2">
        {/* Phones: menu button and app name. Larger screens: greeting. */}
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {onMenuClick && (
            <button
              type="button"
              onClick={onMenuClick}
              aria-label="Open menu"
              className="rounded-md p-2 hover:bg-gray-100 md:hidden"
            >
              <Menu size={20} />
            </button>
          )}
          <Link href="/user/dashboard" aria-label="Aski home" className="shrink-0 hidden min-[360px]:block md:hidden">
            <Image
              src="/assets/main-logo.svg"
              alt="Aski"
              width={80}
              height={20}
              className="h-auto w-20"
              priority
            />
          </Link>
          {/* One line only, so the bar stays short on laptop screens. */}
          <div className="hidden min-w-0 md:block">
            <h1 className="truncate text-lg font-semibold leading-snug text-gray-900 xl:text-2xl">
              {greeting || timeGreeting}{user?.name ? `, ${user.name}` : ''}!
            </h1>
            <p className="mt-1 hidden text-sm text-gray-600 xl:block short:hidden">Let&apos;s make today productive!</p>
          </div>
        </div>

        {/* Right Section - Post, Messages, Notifications, Profile */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2 md:gap-3">
          {/* Shows only when the live connection stays down */}
          <RealtimeStatusNotice />
          {!isTutor && (
          <div>
            <button
              onClick={() => dispatch(openModal({ type: 'POST_ASSIGNMENT' }))}
              aria-label="Post Question"
              title="Post Question"
              className="bg-primary-600 text-white h-10 w-10 justify-center rounded-lg hover:bg-primary-600 transition-colors flex items-center text-sm font-medium sm:w-auto sm:px-4 md:h-[46px] md:short:h-10"
            >
              <Plus size={16} className="sm:mr-1 md:mr-0 lg:mr-1" />
              {/* Label on wide phones and desktops; icon only next to the tablet sidebar. */}
              <span className="hidden whitespace-nowrap sm:inline md:hidden lg:inline">Post Question</span>
            </button>
          </div>
          )}

          {/* Messages */}
          <Link
            href="/user/messages"
            aria-label={unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : 'Messages'}
            title="Messages"
            className="relative p-2 text-gray-600 bg-white hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <div className="w-[30px] h-[30px] flex items-center justify-center">
              <Image
                src="/assets/icons/inbox.png"
                alt=""
                width={26}
                height={26}
                className="h-[26px] w-[26px] object-contain"
              />
            </div>
            {unreadMessages > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-semibold rounded-full h-5 min-w-5 px-1 flex items-center justify-center">
                {unreadMessages > 9 ? '9+' : unreadMessages}
              </span>
            )}
          </Link>

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={handleNotificationClick}
              className="relative p-2 text-gray-600 bg-white hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <div className="w-[30px] h-[30px] overflow-hidden">
                <Image
                  src="/assets/icons/bell.png"
                  alt="Notifications"
                  width={30}
                  height={20}
                  className="h-full object-cover"
                />
              </div>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-semibold rounded-full h-5 w-5 flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Notification Dropdown */}
            {showNotifications && (
              <div className="fixed inset-x-2 top-16 z-50 bg-white rounded-lg shadow-lg border border-gray-200 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80">
                <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Notifications</h3>
                  {unreadCount > 0 && (
                    <button
                      onClick={() => markAllRead().unwrap()}
                      className="text-xs font-semibold text-primary-500 hover:text-primary-600"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {notifications.length > 0 ? (
                    <div className="p-2">
                      <div className="space-y-2">
                        {notifications.map((notification) => (
                          <button
                            key={notification._id}
                            onClick={() => handleNotificationItemClick(notification)}
                            className="w-full text-left flex items-start gap-3 p-3 hover:bg-gray-50 rounded-lg transition-colors"
                          >
                            <div
                              className={`w-2 h-2 rounded-full mt-2 ${notification.isRead ? 'bg-gray-300' : 'bg-primary-400'
                                }`}
                            ></div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-gray-900 break-words">
                                {notification.title}
                              </p>
                              <p className="text-xs text-gray-600 break-words">{notification.message}</p>
                              <p className="text-[11px] text-gray-400 mt-1">
                                {new Date(notification.createdAt).toLocaleString()}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 text-center text-gray-500">
                      <p className="text-sm">No new notifications</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile */}
          <div className="relative xl:pr-4">
            <button
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="flex items-center space-x-2 p-2 bg-white text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <div className="w-8 h-8 overflow-hidden rounded-full">
                <Image
                  src={user?.profileImage || '/assets/6.png'}
                  alt={user?.name || 'User'}
                  width={32}
                  height={32}
                  className="w-full h-full object-cover"
                />
              </div>
              {/* Name only on wide screens; on laptops the avatar and badge are enough. */}
              <span className="hidden max-w-[12rem] truncate text-sm font-medium xl:block">{user?.name}</span>
              <RoleBadge roles={user?.roles} className="hidden sm:inline-flex" />
              <ChevronDown size={16} className="hidden sm:block" />
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                <div className="px-4 py-2 border-b border-gray-200">
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate text-sm font-medium text-gray-900">{user?.name}</p>
                    <RoleBadge roles={user?.roles} />
                  </div>
                  <p className="truncate text-xs text-gray-500">{user?.email}</p>
                </div>

                <Link
                  href="/user/profile"
                  className="flex items-center space-x-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  onClick={() => setShowProfileMenu(false)}
                >
                  <User size={16} />
                  <span>Profile</span>
                </Link>
                <Link
                  href="/user/change-password"
                  className="flex items-center space-x-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  onClick={() => setShowProfileMenu(false)}
                >
                  <KeyRound size={16} />
                  <span>Change password</span>
                </Link>

                <hr className="my-2" />

                <button
                  onClick={handleLogout}
                  className="flex items-center space-x-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 w-full text-left"
                >
                  <LogOut size={16} />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Click outside to close notifications */}
      {showNotifications && (
        <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)}></div>
      )}
    </header>
  );
};


// Older notifications point at pages that were moved; send them to the
// current page instead of a 404.
const MOVED_NOTIFICATION_LINKS: Record<string, string> = {
  '/tutor/dashboard': '/user/dashboard',
};
const resolveNotificationLink = (link: string) =>
  MOVED_NOTIFICATION_LINKS[link.split('?')[0]] ?? link;

export default TopNavbar;
