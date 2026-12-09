import mongoose from "mongoose";

// A generated quiz, kept on the server with its correct answers. The browser
// only receives the questions and options; answers are graded here when the
// teacher application is submitted. Unused attempts expire after 6 hours.
const quizAttemptSchema = new mongoose.Schema({
  quizId: { type: String, required: true, unique: true },
  subject: { type: String, required: true, trim: true },
  topics: { type: [String], default: [] },
  questions: [
    {
      id: Number,
      question: String,
      options: [String],
      correctAnswer: Number,
      explanation: String,
      topic: String,
    },
  ],
  user: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
  usedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, expires: "6h" },
});

const QuizAttemptModel = mongoose.model("QuizAttempt", quizAttemptSchema);

export default QuizAttemptModel;
