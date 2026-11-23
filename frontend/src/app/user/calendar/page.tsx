import React, { Suspense } from 'react';
import { CalendarClient } from '@/features/Calendar/components/CalendarClient';
import { CalendarSkeleton } from '@/components/calendar/skeletons/calendar-skeleton';
import { FeatureGate } from '@/components/common/FeatureGate';

export const metadata = {
  title: 'Calendar | Aski',
  description: 'View your timeline and schedule',
};

export default function CalendarPage() {
  return (
    <FeatureGate feature="sessions" title="The calendar">
      <Suspense fallback={<CalendarSkeleton />}>
        <CalendarClient />
      </Suspense>
    </FeatureGate>
  );
}
