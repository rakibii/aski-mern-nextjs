'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'nextjs-toploader/app';
import axiosInstance from '@/lib/axiosInstance';
import {
  AuthShell,
  authErrorClass,
  authPrimaryButtonClass,
  authSecondaryButtonClass,
} from './AuthLayout';

type Profile = {
  email?: string;
  roles?: string[];
  onboardingStatus?: string;
};

// Shown after signing in as a student with an account whose teacher
// application is waiting for review. The person chooses: use the account as a
// student (the application is withdrawn) or go to the teacher application.
export const StudentOrTeacherClient = () => {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [switching, setSwitching] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  // The router object changes on every render, so the profile is loaded once
  // (guarded by a ref, as useLoginLogic does) instead of on every render.
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  });
  const hasLoadedRef = useRef(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;
    const router = routerRef.current;

    axiosInstance
      .get('/user/profile')
      .then((response) => {
        if (!mountedRef.current) return;
        const user: Profile | undefined = response?.data?.user;
        const roles = Array.isArray(user?.roles) ? user.roles : [];
        const isTutor = roles.includes('tutor');

        // Nothing to choose: send everyone else where they belong.
        if (!isTutor || user?.onboardingStatus !== 'under_review') {
          const unfinishedApplication =
            isTutor &&
            user?.onboardingStatus !== 'approved' &&
            user?.onboardingStatus !== 'completed';
          router.replace(unfinishedApplication ? '/account/tutor-onboarding' : '/user/dashboard');
          return;
        }

        setProfile(user ?? null);
      })
      .catch(() => {
        if (mountedRef.current) router.replace('/account/login?role=user');
      });
  }, []);

  const continueAsStudent = async () => {
    setSwitching(true);
    setErrorMessage('');
    try {
      await axiosInstance.post('/user/continue-as-student');
      // Load the dashboard fresh so the student account is used everywhere.
      window.location.replace('/user/dashboard');
    } catch (error: any) {
      setErrorMessage(
        error?.response?.data?.message || 'Something went wrong. Please try again.'
      );
      setSwitching(false);
    }
  };

  if (!profile) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f6fb]">
        <p className="text-sm text-gray-500">Loading…</p>
      </div>
    );
  }

  return (
    <AuthShell compact>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
        Your teacher application is under review
      </h1>
      <p className="mb-6 mt-3 text-sm text-gray-600 sm:text-base">
        You signed in as a student, but{' '}
        {profile.email ? (
          <span className="break-all font-medium text-gray-900">{profile.email}</span>
        ) : (
          'this account'
        )}{' '}
        has a teacher application waiting for review. How do you want to use Aski with this
        account?
      </p>

      {errorMessage && <div className={`mb-4 ${authErrorClass}`}>{errorMessage}</div>}

      <div className="space-y-3">
        <button
          type="button"
          onClick={continueAsStudent}
          disabled={switching}
          className={authPrimaryButtonClass}
        >
          {switching ? 'Switching…' : 'Continue as a student'}
        </button>
        <p className="px-2 text-center text-xs text-gray-500">
          This withdraws your teacher application. You can apply again later with “Sign in as a
          teacher”.
        </p>

        <button
          type="button"
          onClick={() => router.replace('/account/tutor-onboarding')}
          disabled={switching}
          className={authSecondaryButtonClass}
        >
          Go to my teacher application
        </button>
      </div>
    </AuthShell>
  );
};
