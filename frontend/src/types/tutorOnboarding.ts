export interface User {
  name: string;
  email: string;
  is_verified: boolean;
}

// The quiz is graded on the server; see '@/types/quiz'.
export type { QuizQuestion, QuizSummary } from './quiz';
import type { QuizSummary } from './quiz';

export interface OnboardingFormData {
  name: string;
  email: string;
  phoneNumber: string;
  university: string;
  degree: string;
  gpa: string;
  country: string;
  subject: string;
  topics: string[];
  quizSummary: QuizSummary | null;
  certificate: File | null;
  profilePicture: File | null;
}
