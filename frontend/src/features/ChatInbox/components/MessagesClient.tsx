'use client';

import React from 'react';
import ChatSidebar from '@/features/ChatInbox/components/ChatSidebar';
import ChatWindow from '@/features/ChatInbox/components/ChatWindow';
import ChatRightSidebar from '@/features/ChatInbox/components/ChatRightSidebar';
import { useMessagesLogic } from '../hooks/useMessagesLogic';

export const MessagesClient = () => {
  const {
    showRightSidebar,
    setShowRightSidebar,
    selectedChat,
    mobileView,
    handleSelectChat,
    handleBackToList,
    handleOpenDetails,
    handleCloseDetails,
  } = useMessagesLogic();

  return (
    <div className="flex h-full overflow-hidden bg-[#f5f6f8]">
      {/* Conversation list. Below 1024px one pane shows at a time (list, chat or
          details); from 1024px the list and the chat sit side by side. While
          the details panel is open on a laptop screen (1280-1535px) the list
          steps aside, so the chat keeps a readable width; closing the panel
          brings it back. */}
      <div
        className={`${
          mobileView === 'list'
            ? 'flex'
            : mobileView === 'chat'
              ? 'hidden lg:flex'
              : showRightSidebar
                ? 'hidden 2xl:flex'
                : 'hidden xl:flex'
        } w-full lg:w-80 xl:w-[22rem] min-w-0`}
      >
        <ChatSidebar onSelectChat={handleSelectChat} />
      </div>

      {/* Chat */}
      <div
        className={`${
          mobileView === 'chat'
            ? 'flex'
            : mobileView === 'list'
              ? 'hidden lg:flex'
              : 'hidden xl:flex'
        } flex-1 min-w-0`}
      >
        <ChatWindow
          onBackToList={handleBackToList}
          onOpenDetails={handleOpenDetails}
          detailsOpen={showRightSidebar}
        />
      </div>

      {/* Details panel. From 1280px it sits beside the chat (open by itself
          from 1536px); below that it replaces the chat, full screen. */}
      <div className="hidden xl:flex">
        <ChatRightSidebar
          isOpen={showRightSidebar}
          onClose={() => setShowRightSidebar(false)}
        />
      </div>

      {/* Mobile/Tablet: full-screen details view */}
      <div
        className={`${
          mobileView === 'details' ? 'flex' : 'hidden'
        } xl:hidden w-full`}
      >
        <ChatRightSidebar
          isOpen={true}
          onClose={handleCloseDetails}
          isMobileFullScreen
        />
      </div>
    </div>
  );
};
