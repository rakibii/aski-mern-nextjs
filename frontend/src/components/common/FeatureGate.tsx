'use client';

import React from 'react';
import Link from 'next/link';
import { useFeatureFlags, type FeatureFlags } from '@/hooks/useFeatureFlags';

interface FeatureGateProps {
  feature: keyof FeatureFlags;
  title: string;
  children: React.ReactNode;
}

// Shows the page only when its feature is switched on in admin Settings.
export function FeatureGate({ feature, title, children }: FeatureGateProps) {
  const { features, isLoading } = useFeatureFlags();

  if (isLoading) {
    return null;
  }

  if (!features[feature]) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-gray-900">{title} isn&apos;t available yet</h1>
          <p className="mt-2 text-sm text-gray-500">This feature is coming soon.</p>
          <Link
            href="/user/dashboard"
            className="mt-6 inline-block rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
