'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { useGetUserQuery, useLogoutUserMutation } from '@/lib/services/auth';
import { useAppDispatch } from '@/lib/hooks';
import { logout as logoutAuthUser, setUserProfile } from '@/lib/features/auth/authSlice';

// The login page is told the session ended, so the middleware does not send
// the admin straight back here while the cookies are still present (M19).
export const SESSION_ENDED_LOGIN_URL = '/login?session=expired';

const errorStatus = (error: unknown) => (error as FetchBaseQueryError | undefined)?.status;

const useAdminAuth = () => {
  const dispatch = useAppDispatch();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetUserQuery();
  const [logoutUser] = useLogoutUserMutation();
  const signingOutRef = useRef(false);

  const user = data?.user;
  const isAdmin = Array.isArray(user?.roles) && user.roles.includes('admin');
  const isChecking = isLoading || isFetching;
  const status = errorStatus(error);
  const sessionRejected = isError && (status === 401 || status === 403);
  // A server or network error is not a reason to sign out: the admin gets a
  // message with Retry and Sign out instead of a blank page.
  const loadFailed = isError && !sessionRejected;

  const signOut = useCallback(async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    try {
      await logoutUser({}).unwrap();
    } catch {
      // The login page clears the cookies itself when the session has ended.
    }
    dispatch(logoutAuthUser());
    window.location.replace(SESSION_ENDED_LOGIN_URL);
  }, [dispatch, logoutUser]);

  useEffect(() => {
    if (user) {
      dispatch(setUserProfile(user));
    }
  }, [user, dispatch]);

  useEffect(() => {
    if (isChecking || loadFailed) return;
    if (sessionRejected || !user || !isAdmin) {
      void signOut();
    }
  }, [isChecking, loadFailed, sessionRejected, user, isAdmin, signOut]);

  return {
    user,
    isAdmin,
    isLoading: isChecking,
    loadFailed,
    retry: refetch,
    signOut,
  };
};

export default useAdminAuth;
