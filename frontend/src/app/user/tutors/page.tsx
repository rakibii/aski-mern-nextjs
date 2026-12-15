import React, { Suspense } from 'react';
import TutorComponent from '@/features/TutorProfile/components/TutorComponent';

export const metadata = {
  title: 'Tutors | Aski',
  description: 'Browse and find tutors',
};

const TutorsPage = () => {
  return (
    <div className="min-h-screen">
      <Suspense fallback={<div>Loading tutors...</div>}>
        <TutorComponent />
      </Suspense>
    </div>
  );
};

export default TutorsPage;
