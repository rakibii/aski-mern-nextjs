import { useFormik } from 'formik';
import { loginSchema } from '@/validation/schemas';
import { useSearchParams } from 'next/navigation';
import { useRouter } from 'nextjs-toploader/app';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLoginUserMutation } from '@/lib/services/auth';
import { useAppDispatch } from '@/lib/hooks';
import { setCredentials } from '@/lib/features/auth/authSlice';
import axiosInstance from '@/lib/axiosInstance';

export type LoginRole = 'user' | 'tutor' | 'admin';

// One email, one role: the role an email is already registered for, when it
// was used on the other login.
export type RegisteredAs = 'student' | 'tutor';

export const roleConflictMessage = (registeredAs: RegisteredAs) =>
  registeredAs === 'tutor'
    ? "This email is already registered as a teacher. One email can only be used for one role, so it can't be used as a student. Sign in on the teacher login, or use a different email for a student account."
    : "This email is already registered as a student. One email can only be used for one role, so it can't be used as a teacher. Sign in on the student login, or use a different email to apply as a teacher.";

const initialValues = {
  email: '',
  password: '',
};

export const normalizeRole = (value: string | null): LoginRole | null => {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'user' || normalized === 'student') return 'user';
  if (normalized === 'tutor') return 'tutor';
  // Admins sign in on the admin panel, not here: ?role=admin shows the
  // student sign-in.
  return null;
};

// A same-site path to return to after signing in (the ?next= the website adds
// when a signed-out visitor opens a page that needs a login, e.g. from an
// email link). Anything else is ignored, so the link cannot send people to
// another site.
export const safeNextPath = (value: string | null): string | null => {
  if (!value) return null;
  const path = value.trim();
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return null;
  if (path.startsWith('/account/login')) return null;
  return path;
};

export const useLoginLogic = () => {
  const [serverErrorMessage, setServerErrorMessage] = useState('');
  const [serverSuccessMessage, setServerSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const [loginUser] = useLoginUserMutation();
  const [pendingSessionId, setPendingSessionId] = useState<string>('');
  const [submitConflict, setSubmitConflict] = useState<RegisteredAs | null>(null);

  const loginRole = useMemo<LoginRole | null>(
    // No role in the address means the student sign-in, the most common one.
    () => normalizeRole(searchParams.get('role')) ?? 'user',
    [searchParams]
  );
  const redirect = searchParams.get('redirect');
  const nextPath = safeNextPath(searchParams.get('next'));
  const authError = searchParams.get('error');
  const oauthStatus = searchParams.get('oauth');
  const urlConflict: RegisteredAs | null =
    authError === 'registered_as_tutor' ? 'tutor'
      : authError === 'registered_as_student' ? 'student'
        : null;
  // The warning shown when the email is registered for the other role.
  const roleConflict = submitConflict ?? urlConflict;
  const authErrorMessage = useMemo(() => {
    if (!authError) return '';
    if (authError === 'registered_as_tutor') return roleConflictMessage('tutor');
    if (authError === 'registered_as_student') return roleConflictMessage('student');
    if (authError === 'role_mismatch') {
      return loginRole === 'user'
        ? 'This Google account is not a student account. Try the tutor login instead.'
        : 'This account cannot use this login entrypoint.';
    }
    if (authError === 'google_not_for_admin') {
      return 'Google sign-in is only for students and tutors. Admins sign in with email and password.';
    }
    if (authError === 'account_suspended') {
      return 'This account has been suspended. Contact support if you think this is a mistake.';
    }
    if (authError === 'google_login_disabled') {
      return 'Google sign-in is turned off right now. Please use your email and password.';
    }
    if (authError === 'no_user_data') {
      return 'Google did not return your account details. Please try again.';
    }
    if (authError === 'oauth_failed') {
      return 'Google login failed. Please try again.';
    }
    if (authError === 'callback_failed') {
      return 'Google login callback failed. Please try again.';
    }
    if (authError === 'oauth_init_failed') {
      return 'Unable to start Google login.';
    }
    return '';
  }, [authError, loginRole]);
  const isRoleMissing = !loginRole;
  // Google sign-in is only offered to students and tutors.
  const canUseGoogleLogin = loginRole === 'user' || loginRole === 'tutor';

  useEffect(() => {
    if (isRoleMissing) {
      setServerErrorMessage(
        'Please choose student or teacher sign-in.'
      );
      return;
    }
    if (authErrorMessage) {
      setServerErrorMessage(authErrorMessage);
      return;
    }
    setServerErrorMessage('');
  }, [isRoleMissing, authErrorMessage]);

  // The router from nextjs-toploader is a new object on every render, so this
  // effect re-runs on each render. Run the Google session sync only once per
  // visit; otherwise it loops on /user/profile and keeps restarting the redirect.
  const oauthSyncStarted = useRef(false);

  useEffect(() => {
    if (oauthStatus !== 'success' || oauthSyncStarted.current) return;
    oauthSyncStarted.current = true;

    const syncOAuthSession = async () => {
      try {
        setLoading(true);
        const response = await axiosInstance.get('/user/profile');
        const profile = response?.data?.user;
        const roles = Array.isArray(profile?.roles) ? profile.roles : [];
        const role = roles.includes('admin') ? 'admin' : roles.includes('tutor') ? 'tutor' : 'user';

        if (profile) {
          dispatch(setCredentials({ user: profile, role }));
        }

        // Use server-computed destination if available, otherwise compute from profile.
        // Only follow same-site paths such as "/user/dashboard".
        const rawDest = searchParams.get('dest');
        const serverDest =
          rawDest && rawDest.startsWith('/') && !rawDest.startsWith('//') && !rawDest.startsWith('/\\')
            ? rawDest
            : null;
        if (serverDest) {
          router.replace(serverDest);
          return;
        }

        if (role === 'admin') {
          router.replace('/admin');
          return;
        }

        if (
          roles.includes('tutor') &&
          profile?.onboardingStatus &&
          profile.onboardingStatus !== 'completed' &&
          profile.onboardingStatus !== 'approved'
        ) {
          router.replace('/account/tutor-onboarding');
          return;
        }

        router.replace('/user/dashboard');
      } catch {
        setServerErrorMessage(
          'Google login succeeded but session sync failed. Please login again.'
        );
      } finally {
        setLoading(false);
      }
    };

    syncOAuthSession();
  }, [oauthStatus, dispatch, router, searchParams]);

  useEffect(() => {
    if (loginRole === 'admin') return;
    const storedSessionId = localStorage.getItem('pendingFormSessionId');
    if (storedSessionId) {
      setPendingSessionId(storedSessionId);
    }
  }, [loginRole]);

  // A form saved before signing in is restored on the dashboard, which opens
  // it pre-filled (useUserDashboardLogic). Converting it here as well used up
  // the saved form and removed its key before the dashboard could read it.
  const handleFormConversion = async () => {
    if (!pendingSessionId || loginRole === 'admin') return;
  };

  const formik = useFormik({
    initialValues,
    validationSchema: loginSchema,
    onSubmit: async (formValues, action) => {
      if (!loginRole) {
        setServerErrorMessage(
          'Please choose student or teacher sign-in.'
        );
        return;
      }

      setLoading(true);
      setSubmitConflict(null);
      try {
        const response: any = await loginUser({
          ...formValues,
          role: loginRole,
        });

        if (response.data && response.data.status === 'success') {
          setServerSuccessMessage(response.data.message);
          setServerErrorMessage('');
          action.resetForm();

          if (response.data.user) {
            dispatch(
              setCredentials({
                user: response.data.user,
                role: loginRole,
              })
            );
          }

          await handleFormConversion();

          setTimeout(() => {
            const user = response.data.user;
            const isAdmin = user?.roles?.includes('admin');
            const isTutor = user?.roles?.includes('tutor');
            const onboardingStatus = user?.onboardingStatus;

            if (isAdmin) {
              router.push('/admin');
              return;
            }

            if (
              isTutor &&
              onboardingStatus &&
              onboardingStatus !== 'completed' &&
              onboardingStatus !== 'approved'
            ) {
              router.push('/account/tutor-onboarding');
              return;
            }

            if (redirect === 'whatsapp') {
              window.location.href = 'https://wa.me/';
              return;
            }

            // Back to the page that asked for a sign-in (deep links from emails).
            router.push(nextPath || '/user/dashboard');
          }, 1000);
          return;
        }

        if (response.error && response.error.data?.status === 'failed') {
          const registeredAs = response.error.data?.registeredAs;
          if (
            response.error.data?.code === 'email_role_conflict' &&
            (registeredAs === 'tutor' || registeredAs === 'student')
          ) {
            setSubmitConflict(registeredAs);
          }
          setServerErrorMessage(response.error.data.message);
          setServerSuccessMessage('');
        }
      } catch (error: any) {
        setServerErrorMessage(error?.message || 'Unable to login');
        setServerSuccessMessage('');
      } finally {
        setLoading(false);
      }
    },
  });

  const handleGoogleLogin = () => {
    if (!canUseGoogleLogin) return;
    window.open(`/auth/google?role=${loginRole}`, '_self');
  };

  return {
    formik,
    loading,
    loginRole,
    isRoleMissing,
    canUseGoogleLogin,
    serverErrorMessage,
    serverSuccessMessage,
    roleConflict,
    handleGoogleLogin,
  };
};
