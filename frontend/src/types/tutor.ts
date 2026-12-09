import type { QuizSummary } from './quiz';

export interface TutorApplicationData {
  personalInfo: {
    name: string;
    email: string;
    phoneNumber: string;
    university: string;
    degree: string;
    gpa: string;
    country: string;
  };
  academicInfo: {
    subject: string;
    topics: string[];
  };
  // The chosen answers and the server-side quiz ID; the server grades them.
  quizSummary: QuizSummary | null; // null when the tutor quiz is switched off
  documents?: {
    certificate?: File;
    profilePicture?: File;
  };
}

export interface TutorResponse {
  status: string;
  message: string;
  data?: any;
  application?: any;
}

export interface CanApplyResponse {
  status: string;
  canApply: boolean;
  message: string;
  existingApplication?: {
    id: string;
    status: string;
    createdAt: string;
  } | null;
}
