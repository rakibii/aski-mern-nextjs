import React, { Suspense } from 'react';
import { TAGLINE } from '@/constants/brand';
import { LoginClient } from '@/features/Authentication/components/LoginClient';

export const metadata = {
  title: 'Login',
  description: `${TAGLINE}. Log in to your Aski student or teacher account.`,
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <LoginClient />
    </Suspense>
  );
}
