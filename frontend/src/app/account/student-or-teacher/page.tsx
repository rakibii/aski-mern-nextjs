import React, { Suspense } from 'react';
import { StudentOrTeacherClient } from '@/features/Authentication/components/StudentOrTeacherClient';

export const metadata = {
  title: 'Student or teacher? | Aski',
  description: 'Choose how to use Aski with this account',
  robots: { index: false, follow: false },
};

export default function StudentOrTeacherPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <StudentOrTeacherClient />
    </Suspense>
  );
}
