'use client';
import React from 'react';
import { finishLogout } from '@/lib/auth/finishLogout';

import { useLogoutUserMutation, useGetUserQuery } from '@/lib/services/auth';
import { useAppDispatch, useAppSelector } from '@/lib/hooks';
import { toggleSidebar, setMobileMenuOpen } from '@/lib/features/ui/uiSlice';

import SidebarHeader from './SidebarHeader';
import SidebarMenu from './SidebarMenu';
import SidebarUser from './SidebarUser';
import { getSidebarItems } from './sidebarItems';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';

interface Props {
  activeItem?: string;
  onToggle?: (collapsed: boolean) => void;
}

export default function MainSidebar({ activeItem, onToggle }: Props) {
  const [logoutUser] = useLogoutUserMutation();
  const { data: userData } = useGetUserQuery();

  const dispatch = useAppDispatch();

  const isSidebarOpen = useAppSelector((state) => state.ui.isSidebarOpen);
  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isCollapsed = isMobile ? false : !isSidebarOpen;

  const handleToggle = () => {
    if (isMobile) {
      dispatch(setMobileMenuOpen(false));
    } else {
      dispatch(toggleSidebar());
      onToggle?.(!isSidebarOpen);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser({});
    } catch (error) {
      console.log(error);
    } finally {
      finishLogout(dispatch);
    }
  };

  const roles = userData?.user?.roles || [];
  const { features } = useFeatureFlags();
  const items = getSidebarItems(roles, userData?.user?._id, activeItem, features);

  return (
    <aside
      className={`bg-[#f6f6f6] transition-all duration-300 py-4 short:py-2 flex flex-col h-full ${
        isCollapsed ? 'md:w-16 w-64' : 'w-64'
      }`}
    >
      <SidebarHeader
        isCollapsed={isCollapsed}
        onToggle={handleToggle}
        onLogoClick={() => {
          if (isMobile) dispatch(setMobileMenuOpen(false));
        }}
      />

      <SidebarMenu items={items} isCollapsed={isCollapsed} />

      <SidebarUser isCollapsed={isCollapsed} user={userData?.user} onLogout={handleLogout} />
    </aside>
  );
}
