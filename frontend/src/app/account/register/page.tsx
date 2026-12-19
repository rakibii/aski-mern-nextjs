import React, { Suspense } from 'react';
import { TAGLINE } from '@/constants/brand';
import { RegisterClient } from '@/features/Authentication/components/RegisterClient';

export const metadata = {
  title: 'Register',
  description: `${TAGLINE}. Create an Aski account as a student or as a teacher.`,
};

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <RegisterClient />
    </Suspense>
  );
}
