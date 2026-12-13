import React from 'react';
import { cn } from '@/lib/utils';

type RoleKind = 'teacher' | 'student';

type RoleBadgeProps = {
  roles?: unknown;
  className?: string;
  /** Set on dark surfaces (e.g. the active chat row) so the tag stays legible. */
  onDark?: boolean;
};

// A small "Teacher" / "Student" label shown next to a name, so two people with
// the same name can be told apart. Shows nothing for admins or unknown roles.
export const getAccountKind = (roles?: unknown): RoleKind | null => {
  if (!Array.isArray(roles)) return null;
  const normalized = roles.map((role) => String(role).toLowerCase());
  if (normalized.includes('admin')) return null;
  if (normalized.includes('tutor')) return 'teacher';
  if (normalized.includes('user') || normalized.includes('student')) return 'student';
  return null;
};

// Flat, fully rounded pill: one soft tint per role, no border, no shadow, no dot.
// `onDark` keeps each role's own colour instead of washing both out to grey, so
// the tag still tells you who is who on a highlighted row.
const TONES: Record<RoleKind, { label: string; chip: string; chipOnDark: string }> = {
  teacher: {
    label: 'Teacher',
    chip: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
    chipOnDark: 'bg-amber-400/20 text-amber-200',
  },
  student: {
    label: 'Student',
    chip: 'bg-primary-50 text-primary-700 dark:bg-primary-500/20 dark:text-primary-200',
    chipOnDark: 'bg-primary-500/30 text-primary-100',
  },
};

export const RoleBadge = ({ roles, className = '', onDark = false }: RoleBadgeProps) => {
  const kind = getAccountKind(roles);
  if (!kind) return null;

  const tone = TONES[kind];

  return (
    <span
      // cn() lets a caller's class (e.g. "hidden sm:inline-flex") replace the
      // default display instead of fighting it.
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium leading-5',
        onDark ? tone.chipOnDark : tone.chip,
        className
      )}
    >
      {tone.label}
    </span>
  );
};

export default RoleBadge;
