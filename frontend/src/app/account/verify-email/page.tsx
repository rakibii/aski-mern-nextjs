import React, { Suspense } from 'react';
import { VerifyEmailClient } from '@/features/Authentication/components/VerifyEmailClient';

export const metadata = {
  title: 'Verify Email',
  description: 'Verify your email address',
};

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <VerifyEmailClient />
    </Suspense>
  );
}
