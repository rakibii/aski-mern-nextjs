'use client';

import Link from 'next/link';

import { useAdminFeatures } from '@/lib/useAdminFeatures';
import type { PlatformFeatures } from '@/types/admin';

type AdminFeatureGateProps = {
  feature: keyof PlatformFeatures;
  title: string;
  children: React.ReactNode;
};

// Shows an admin page only when its feature is switched on in Settings.
const AdminFeatureGate = ({ feature, title, children }: AdminFeatureGateProps) => {
  const { features, isLoading } = useAdminFeatures();

  if (isLoading) {
    return null;
  }

  if (!features[feature]) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white px-6 py-8 text-center">
        <h1 className="text-lg font-semibold text-gray-900">{title} is switched off</h1>
        <p className="mt-1 text-sm text-gray-500">Turn it on under Settings, then Features.</p>
        <Link className="mt-4 inline-block text-sm font-medium text-primary" href="/settings">
          Open Settings
        </Link>
      </div>
    );
  }

  return <>{children}</>;
};

export default AdminFeatureGate;
