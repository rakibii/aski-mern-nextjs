'use client';

/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'nextjs-toploader/app';
import axiosInstance from '@/lib/axiosInstance';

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
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-500">Loading…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-3 sm:p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl sm:rounded-3xl shadow-lg p-6 sm:p-10">
        <img
          src="/assets/main-logo.svg"
          alt="Aski"
          className="h-auto w-24 object-contain sm:w-[120px] mb-8 sm:mb-10"
        />

        <h1 className="text-2xl sm:text-3xl font-bold mb-3">
          Your teacher application is under review
        </h1>
        <p className="text-black text-base mb-6">
          You signed in as a student, but{' '}
          {profile.email ? <span className="font-medium break-all">{profile.email}</span> : 'this account'}{' '}
          has a teacher application waiting for review. How do you want to use Aski with this
          account?
        </p>

        {errorMessage && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
            {errorMessage}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={continueAsStudent}
            disabled={switching}
            className="w-full bg-primary-500 text-white py-3 rounded-full font-medium hover:bg-black hover:text-white transition-colors disabled:bg-gray-400"
          >
            {switching ? 'Switching…' : 'Continue as a student'}
          </button>
          <p className="text-xs text-gray-500 text-center px-2">
            This withdraws your teacher application. You can apply again later with “Sign in as a
            teacher”.
          </p>

          <button
            type="button"
            onClick={() => router.replace('/account/tutor-onboarding')}
            disabled={switching}
            className="w-full border border-gray-300 py-3 rounded-full font-medium text-black hover:bg-gray-50 transition-colors disabled:opacity-60"
          >
            Go to my teacher application
          </button>
        </div>
      </div>
    </div>
  );
};
