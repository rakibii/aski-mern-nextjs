export interface UploadProjectFormProps {
  onSubmit?: (formData: AssignmentFormData) => void;
  onSuccess?: () => void;
  onCreated?: (assignmentId: string) => void;
  onCancel?: () => void;
  onSaveDraft?: (formData: AssignmentFormData) => void;
  className?: string;
  maxWidth?: string;
  advanced?: boolean;
  requestedTutorId?: string;
  requestedTutorName?: string;
  /** A form saved before signing in, restored into the fields. */
  initialData?: SavedGuestForm | null;
}

// The guest form as saved by the server (see useFormSubmit).
export interface SavedGuestForm {
  projectName?: string;
  title?: string;
  description?: string;
  subject?: string;
  topics?: string[];
  deadline?: string;
  estimatedCost?: number;
  requestOneToOneSession?: boolean;
  videoExplanation?: boolean;
  attachments?: {
    buffer?: string | null;
    originalName?: string;
    filename?: string;
    mimetype?: string;
  }[];
}

export interface AssignmentFormData {
  title: string;
  description: string;
  deadline: string;
  subject: string;
  topics: string[];
  budget?: number;
  files: File[];
  requestOneToOneSession: boolean;
  videoExplanation: boolean;
}
