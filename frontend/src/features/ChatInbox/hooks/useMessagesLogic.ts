import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { useChatContext } from '@/contexts/ChatContext';

export type MobileView = 'list' | 'chat' | 'details';

// The details panel opens by itself only on very wide screens (1536px+).
// On a normal laptop it starts closed so the chat itself gets the room, and
// the info button in the chat header opens it.
const VERY_WIDE_QUERY = '(min-width: 1536px)';
const subscribeToVeryWide = (onChange: () => void) => {
  const query = window.matchMedia(VERY_WIDE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
const useIsVeryWide = () =>
  useSyncExternalStore(
    subscribeToVeryWide,
    () => window.matchMedia(VERY_WIDE_QUERY).matches,
    () => false
  );

export const useMessagesLogic = () => {
  // null until the person opens or closes the panel themselves.
  const [panelChoice, setShowRightSidebar] = useState<boolean | null>(null);
  const isVeryWide = useIsVeryWide();
  const showRightSidebar = panelChoice ?? isVeryWide;
  const [mobileView, setMobileView] = useState<MobileView>('list');
  const searchParams = useSearchParams();
  const { chats, selectChat, selectedChat, clearSelectedChat } = useChatContext();

  // A link like /user/messages?chatId=... opens that chat once. After that the
  // person can switch chats freely (before, the link kept forcing them back).
  const openedFromLinkRef = useRef<string | null>(null);

  useEffect(() => {
    if (!chats.length) return;

    const chatId = searchParams.get('chatId');
    if (chatId && openedFromLinkRef.current !== chatId) {
      const target = chats.find((chat) => chat._id === chatId);
      if (target) {
        openedFromLinkRef.current = chatId;
        if (selectedChat?._id !== chatId) {
          selectChat(target);
        }
        setMobileView('chat');
        return;
      }
      // Not in the list yet (e.g. a brand-new chat): show the first chat for
      // now and open the linked one as soon as it appears.
    }

    // Open the first chat only where the chat window is on screen next to
    // the list (wide screens). On phones the list shows alone, and opening a
    // chat there marked it read without the person seeing it.
    const chatWindowVisible =
      typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
    if (!selectedChat && chatWindowVisible) {
      selectChat(chats[0]);
    }
  }, [chats, searchParams, selectChat, selectedChat]);

  const handleSelectChat = useCallback(
    (chat: any) => {
      selectChat(chat);
      setMobileView('chat');
    },
    [selectChat]
  );

  const handleBackToList = useCallback(() => {
    clearSelectedChat();
    setMobileView('list');
  }, [clearSelectedChat]);

  const handleOpenDetails = useCallback(() => {
    setMobileView('details');
    // On wide screens the panel sits beside the chat; open it if it was closed.
    setShowRightSidebar(true);
  }, []);

  const handleCloseDetails = useCallback(() => {
    setMobileView('chat');
  }, []);

  return {
    showRightSidebar,
    setShowRightSidebar,
    selectedChat,
    mobileView,
    setMobileView,
    handleSelectChat,
    handleBackToList,
    handleOpenDetails,
    handleCloseDetails,
  };
};
