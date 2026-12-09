'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
  // Check the session again whenever the dashboard opens. The login page also
  // asks for the profile, so right after signing in the cache can still hold
  // the 401 it got before the admin signed in.
  const { data, isLoading, isFetching, isError, error, refetch, requestId } = useGetUserQuery(
    undefined,
    { refetchOnMountOrArgChange: true }
  );
  // The request whose answer was already cached when the dashboard opened.
  // That answer says nothing about the current session, so it is ignored
  // until the fresh check comes back. Acting on it signed the admin out
  // straight after a successful login.
  const [cachedRequestId] = useState(() => (isFetching ? undefined : requestId));
  const isCachedAnswer = cachedRequestId !== undefined && requestId === cachedRequestId;
  const [logoutUser] = useLogoutUserMutation();
  const signingOutRef = useRef(false);

  const user = isCachedAnswer ? undefined : data?.user;
  const isAdmin = Array.isArray(user?.roles) && user.roles.includes('admin');
  const isChecking = isLoading || isFetching || isCachedAnswer;
  const status = errorStatus(error);
  const sessionRejected = !isCachedAnswer && isError && (status === 401 || status === 403);
  // A server or network error is not a reason to sign out: the admin gets a
  // message with Retry and Sign out instead of a blank page.
  const loadFailed = !isCachedAnswer && isError && !sessionRejected;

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
