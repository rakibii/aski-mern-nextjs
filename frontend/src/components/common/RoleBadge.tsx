import React from 'react';

type RoleBadgeProps = {
  roles?: unknown;
  className?: string;
};

// A small "Teacher" / "Student" label shown next to a name, so two people with
// the same name can be told apart. Shows nothing for admins or unknown roles.
export const getAccountKind = (roles?: unknown): 'teacher' | 'student' | null => {
  if (!Array.isArray(roles)) return null;
  const normalized = roles.map((role) => String(role).toLowerCase());
  if (normalized.includes('admin')) return null;
  if (normalized.includes('tutor')) return 'teacher';
  if (normalized.includes('user') || normalized.includes('student')) return 'student';
  return null;
};

export const RoleBadge = ({ roles, className = '' }: RoleBadgeProps) => {
  const kind = getAccountKind(roles);
  if (!kind) return null;

  const styles =
    kind === 'teacher'
      ? 'bg-amber-100 text-amber-800 ring-amber-200'
      : 'bg-sky-100 text-sky-800 ring-sky-200';

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ${styles} ${className}`}
    >
      {kind === 'teacher' ? 'Teacher' : 'Student'}
    </span>
  );
};

export default RoleBadge;
