import { Assignment } from '@/types/assignment';
import Image from 'next/image';
import { useMemo } from 'react';
const PENDING_STATUSES = ['pending', 'draft', 'created', 'proposal_received', 'proposal_accepted'];
const ACTIVE_STATUSES = ['assigned', 'in_progress', 'submission_pending', 'revision_requested', 'submitted'];

// Counts come from the server's per-status totals when available, so they
// cover every assignment rather than only the ones loaded on this page.
export default function TopStats({
  assignments,
  statusCounts,
}: {
  assignments: Assignment[];
  statusCounts?: Record<string, number>;
}) {
  const countOf = (statuses: string[]) =>
    statusCounts
      ? statuses.reduce((total, status) => total + (statusCounts[status] || 0), 0)
      : assignments.filter((a) => statuses.includes(a.status)).length;

  const completedCount = countOf(['completed']);
  const pendingCount = countOf(PENDING_STATUSES);
  const overdueCount = countOf(['overdue']);
  const activeCount = countOf(ACTIVE_STATUSES);

  const stats = [
    {
      icon: '/assets/icons/tick.png',
      count: completedCount,
      label: 'Completed',
      color: 'text-blue-500',
    },
    {
      icon: '/assets/icons/clock.png',
      count: pendingCount,
      label: 'Pending',
      color: 'text-orange-500',
    },
    {
      icon: '/assets/icons/fire.png',
      count: overdueCount,
      label: 'Overdue',
      color: 'text-red-500',
    },
    {
      icon: '/assets/icons/rocket.png',
      count: activeCount,
      label: 'Active',
      color: 'text-purple-500',
    },
  ];

  // Sized by the space the dashboard actually has (container queries), not the
  // screen width, so the cards also fit when the sidebar or calendar is open.
  // Narrow: icon above the number. Medium: icon left, number over label.
  // Wide: icon, number and label in one row.
  return (
    <div className="@container mb-6 md:mb-8">
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4 @3xl:gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-white p-4 text-center @xs:flex-row @xs:gap-3 @xs:text-left @6xl:gap-4 @6xl:rounded-3xl @6xl:p-6"
          >
            <div className="h-8 w-8 shrink-0 overflow-hidden @6xl:h-10 @6xl:w-10">
              <Image
                src={stat.icon}
                alt=""
                width={40}
                height={40}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="flex min-w-0 flex-col items-center @xs:items-start @6xl:flex-row @6xl:items-center @6xl:gap-3">
              <div className="text-xl font-semibold leading-tight text-gray-900 @6xl:text-2xl">
                {stat.count}
              </div>
              <div className="max-w-full break-words text-sm text-black @6xl:text-base">
                {stat.label}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
