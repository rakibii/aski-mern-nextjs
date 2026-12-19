import React from 'react';
import { assignmentBadges, type AssignmentBadgeInfo, type BadgeTone } from '../assignmentBadges';

const TONES: Record<BadgeTone, string> = {
  new: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  danger: 'bg-red-50 text-red-700 ring-red-200',
  progress: 'bg-primary-50 text-primary-700 ring-primary-100',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  review: 'bg-teal-50 text-teal-700 ring-teal-200',
  revision: 'bg-orange-50 text-orange-700 ring-orange-200',
  neutral: 'bg-gray-50 text-gray-600 ring-gray-200',
};

type BadgeProps = {
  tone: BadgeTone;
  label: React.ReactNode;
  dot?: boolean;
  /** A number after the label, as in the chat's status bar ("Overdue 1"). */
  count?: number;
  className?: string;
  title?: string;
};

/** One small pill: New, Overdue, In progress, Due soon... */
export const Badge = ({ tone, label, dot, count, className = '', title }: BadgeProps) => (
  <span
    title={title}
    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-px text-[10px] font-semibold leading-4 ring-1 ring-inset ${TONES[tone]} ${className}`}
  >
    {dot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
    {label}
    {typeof count === 'number' && <span className="tabular-nums opacity-80">{count}</span>}
  </span>
);

/** All of an assignment's badges in a row that wraps. */
export const AssignmentBadges = ({
  assignment,
  now,
  className = '',
}: {
  assignment: any;
  now?: Date;
  className?: string;
}) => {
  const badges: AssignmentBadgeInfo[] = assignmentBadges(assignment, now);
  if (badges.length === 0) return null;
  return (
    <span className={`flex flex-wrap items-center gap-1 ${className}`}>
      {badges.map((badge) => (
        <Badge key={badge.key} tone={badge.tone} label={badge.label} dot={badge.dot} />
      ))}
    </span>
  );
};

export default AssignmentBadges;
