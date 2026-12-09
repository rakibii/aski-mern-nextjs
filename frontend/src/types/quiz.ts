export interface QuizRequest {
  subject: string;
  topics: string[];
  difficulty?: string;
  questionCount?: number;
}

// The correct answers are not sent to the browser: they stay on the server,
// which grades the quiz when the teacher application is submitted.
export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  topic: string;
}

export interface QuizResponse {
  success: boolean;
  data: {
    quizId: string;
    subject: string;
    topics: string[];
    questions: QuizQuestion[];
  };
}

export interface QuizAnswer {
  questionId: number;
  selectedAnswer: number | null;
}

// What the browser sends: the chosen option for each question. The score is
// worked out on the server.
export interface QuizSummary {
  quizId?: string;
  totalQuestions: number;
  answeredQuestions: number;
  timeSpent: number;
  answers: QuizAnswer[];
}
