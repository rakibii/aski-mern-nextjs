import React from 'react';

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

const TONES: Record<RoleKind, { label: string; chip: string; dot: string }> = {
  teacher: {
    label: 'Teacher',
    chip: 'bg-amber-400/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  student: {
    label: 'Student',
    chip: 'bg-primary-500/10 text-primary-700 dark:bg-primary-500/20 dark:text-primary-200',
    dot: 'bg-primary-500',
  },
};

const ON_DARK_CHIP = 'bg-white/10 text-white/75';

export const RoleBadge = ({ roles, className = '', onDark = false }: RoleBadgeProps) => {
  const kind = getAccountKind(roles);
  if (!kind) return null;

  const tone = TONES[kind];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-4 tracking-[0.08em] ${
        onDark ? ON_DARK_CHIP : tone.chip
      } ${className}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
      {tone.label}
    </span>
  );
};

export default RoleBadge;
