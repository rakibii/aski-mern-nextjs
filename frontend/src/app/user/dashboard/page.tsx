import React from 'react';
import { UserDashboardClient } from '@/features/UserDashboard/components/UserDashboardClient';

export const metadata = {
  title: 'Dashboard',
  description: 'User and Tutor Dashboard',
};

export default function UserDashboardPage() {
  return <UserDashboardClient />;
}
