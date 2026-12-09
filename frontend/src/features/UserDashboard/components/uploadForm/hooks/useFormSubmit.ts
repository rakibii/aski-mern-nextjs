import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useCreateAssignmentMutation } from '@/lib/services/assignments';
import { useGenerateSessionIdQuery } from '@/lib/services/student';
import { useAppSelector } from '@/lib/hooks';
import { apiBaseUrl } from '@/lib/apiConfig';
import type { AssignmentFormData, UploadProjectFormProps } from '@/types/uploadForm';
import { toIsoDeadline } from '../utils';

// Where the dashboard looks for a form saved before signing in
// (see useUserDashboardLogic).
export const PENDING_FORM_SESSION_KEY = 'pendingFormSessionId';

// File types the guest form service keeps (backend/routes/studentRoutes.js).
// Other files would make the whole save fail, so they are left out; they can
// be added again after signing in.
const GUEST_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/jpeg',
  'image/png',
  'image/gif',
]);
const GUEST_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

type UseFormSubmitOptions = Pick<
  UploadProjectFormProps,
  'onSubmit' | 'onSuccess' | 'onCreated' | 'requestedTutorId'
> & {
  onReset: () => void;
};

export function useFormSubmit({
  requestedTutorId,
  onSubmit,
  onSuccess,
  onCreated,
  onReset,
}: UseFormSubmitOptions) {
  const [submitError, setSubmitError] = useState('');
  const router = useRouter();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { data: sessionData } = useGenerateSessionIdQuery();
  const [createAssignment, { isLoading: isCreating }] = useCreateAssignmentMutation();

  const buildPayload = (formData: AssignmentFormData, status: string) => {
    const payload = new FormData();
    const meta: Record<string, unknown> = {
      title: formData.title,
      description: formData.description,
      subject: formData.subject || 'General',
      deadline: toIsoDeadline(formData.deadline),
      estimatedCost: formData.budget || 0,
      requestOneToOneSession: !!formData.requestOneToOneSession,
      videoExplanation: !!formData.videoExplanation,
      priority: 'medium',
      status,
      ...(requestedTutorId ? { requestedTutor: requestedTutorId } : {}),
    };

    Object.entries(meta).forEach(([k, v]) => payload.append(k, String(v)));
    formData.topics.forEach((t) => payload.append('topics', t));
    formData.files.forEach((f) => payload.append('attachments', f));

    return payload;
  };

  const handleAuthenticatedSubmit = async (formData: AssignmentFormData) => {
    try {
      const response = await createAssignment(buildPayload(formData, 'pending')).unwrap();
      onReset();
      if (onCreated && response?.data?._id) onCreated(response.data._id);
      if (onSuccess) onSuccess();
      else if (!onCreated) alert('Assignment posted successfully!');
    } catch (error: unknown) {
      console.error('Failed to create assignment:', error);
      const apiError = error as { data?: { message?: string } };
      setSubmitError(apiError?.data?.message || 'Failed to post assignment. Please try again.');
    }
  };

  // Signed-out visitors: the form is saved under a session ID (the guest
  // form service) and restored on the dashboard after they sign up or sign
  // in. It used to be posted to a URL without /api that needs a login, and
  // was saved under a key the dashboard never read.
  const handleAnonymousSubmit = async (formData: AssignmentFormData) => {
    try {
      const sessionId = sessionData?.sessionId;
      if (!sessionId) {
        router.push('/account/register');
        return;
      }

      const payload = new FormData();
      payload.append('sessionId', sessionId);
      payload.append(
        'formData',
        JSON.stringify({
          projectName: formData.title,
          description: formData.description,
          subject: formData.subject || 'General',
          topics: formData.topics,
          deadline: toIsoDeadline(formData.deadline),
          estimatedCost: formData.budget || 0,
          requestOneToOneSession: !!formData.requestOneToOneSession,
          videoExplanation: !!formData.videoExplanation,
        })
      );
      formData.files
        .filter((file) => GUEST_ATTACHMENT_TYPES.has(file.type) && file.size <= GUEST_ATTACHMENT_MAX_BYTES)
        .slice(0, 5)
        .forEach((file) => payload.append('attachments', file));

      const response = await fetch(`${apiBaseUrl}/student/form/save`, {
        method: 'POST',
        body: payload,
        credentials: 'include',
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || response.statusText);
      }

      localStorage.setItem(PENDING_FORM_SESSION_KEY, sessionId);
    } catch (error) {
      console.error('Failed to save form data:', error);
    } finally {
      router.push('/account/register');
    }
  };

  const handleSubmit = async (e: FormEvent, formData: AssignmentFormData) => {
    e.preventDefault();
    setSubmitError('');

    if (isAuthenticated) {
      if (onSubmit) {
        onSubmit(formData);
      } else {
        await handleAuthenticatedSubmit(formData);
      }
    } else {
      await handleAnonymousSubmit(formData);
    }
  };

  return { submitError, isCreating, handleSubmit };
}
