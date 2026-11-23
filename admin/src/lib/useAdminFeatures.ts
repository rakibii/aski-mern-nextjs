'use client';

import useSWR from 'swr';

import { adminApi } from '@/lib/adminApi';
import type { PlatformFeatures } from '@/types/admin';

// The admin features that can be switched off in Settings.
// Shares the 'admin-settings' cache with the Settings page, so a save updates the menu straight away.
export function useAdminFeatures() {
  const { data, isLoading } = useSWR('admin-settings', () => adminApi.settings.get());
  const features: Partial<PlatformFeatures> = data?.data?.features || {};
  return { features, isLoading };
}
