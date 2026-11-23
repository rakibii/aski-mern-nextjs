'use client';

import useSWR from 'swr';

// Optional features an admin can switch on or off in admin Settings.
export type FeatureFlags = {
  sessions: boolean;
  customOffers: boolean;
  tutorQuiz: boolean;
  googleLogin: boolean;
  deadlineExtensions: boolean;
  broadcast: boolean;
  financeAnalytics: boolean;
};

// Until the real values load (or if loading fails), treat every optional feature as off.
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  sessions: false,
  customOffers: false,
  tutorQuiz: false,
  googleLogin: false,
  deadlineExtensions: false,
  broadcast: false,
  financeAnalytics: false,
};

const fetchFeatureFlags = async (): Promise<FeatureFlags> => {
  const response = await fetch('/api/settings/features', { credentials: 'include' });
  if (!response.ok) {
    throw new Error('Unable to load features');
  }
  const body = await response.json();
  return { ...DEFAULT_FEATURE_FLAGS, ...(body?.data || {}) };
};

export function useFeatureFlags() {
  const { data, isLoading } = useSWR('feature-flags', fetchFeatureFlags, {
    revalidateOnFocus: false,
    dedupingInterval: 60 * 1000,
  });

  return {
    features: data ?? DEFAULT_FEATURE_FLAGS,
    isLoading,
  };
}
