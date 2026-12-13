'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import type { RegisteredAs } from '../hooks/useLoginLogic';

// One email, one role: the warning shown on the login and sign-up pages when
// the email is already registered for the other role.
export const RoleConflictWarning = ({
  registeredAs,
  message,
}: {
  registeredAs: RegisteredAs;
  message: string;
}) => {
  const otherLogin =
    registeredAs === 'tutor'
      ? { href: '/account/login?role=tutor', label: 'Go to the teacher login' }
      : { href: '/account/login?role=user', label: 'Go to the student login' };

  return (
    <div
      role="alert"
      className="flex gap-3 text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 text-left"
    >
      <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
      <div>
        <p className="font-semibold">One email can only be used for one role</p>
        <p className="mt-1">{message}</p>
        <Link href={otherLogin.href} className="inline-block mt-2 font-medium underline hover:text-black">
          {otherLogin.label}
        </Link>
      </div>
    </div>
  );
};
