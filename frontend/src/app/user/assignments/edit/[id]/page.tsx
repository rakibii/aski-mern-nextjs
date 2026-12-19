import React, { Suspense } from 'react';
import { EditAssignmentClient } from '@/features/AssignmentDetails/components/EditAssignmentClient';

export const metadata = {
  title: 'Edit Assignment',
  description: 'Update the details of your assignment',
};

export default function EditAssignmentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 p-6" />}>
      <EditAssignmentClient />
    </Suspense>
  );
}
