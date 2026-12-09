import crypto from "crypto";

// Moves each question's options into a random order, so the correct answer is
// not always the same option (the fallback quiz always used option A).
export const shuffleQuestionOptions = (question, randomInt = crypto.randomInt) => {
  const options = Array.isArray(question.options) ? [...question.options] : [];
  const correctIndex = Number.isInteger(question.correctAnswer) ? question.correctAnswer : 0;
  const order = options.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...question,
    options: order.map((index) => options[index]),
    correctAnswer: Math.max(0, order.indexOf(correctIndex)),
  };
};

// What the browser may see: no correct answer, no explanation.
export const publicQuestion = (question) => ({
  id: question.id,
  question: question.question,
  options: question.options,
  topic: question.topic,
});

// The selected option for each question, from either an array of option
// indexes in question order, or a list of { questionId, selectedAnswer }.
const selectedAnswerFor = (answers, question, index) => {
  if (!Array.isArray(answers)) return null;
  const byId = answers.find(
    (answer) =>
      answer && typeof answer === "object" && Number(answer.questionId) === Number(question.id)
  );
  const raw = byId ? byId.selectedAnswer : answers[index];
  const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  return Number.isInteger(value) && value >= 0 && value < (question.options?.length || 0)
    ? value
    : null;
};

/**
 * Grades the submitted answers against the questions stored on the server.
 * The score always comes from here, never from the browser.
 */
export const gradeQuiz = (questions = [], answers = []) => {
  const topicPerformance = {};
  const totalQuestions = questions.length;
  let correct = 0;
  let answered = 0;

  const detailed = questions.map((question, index) => {
    const selectedAnswer = selectedAnswerFor(answers, question, index);
    const isCorrect = selectedAnswer !== null && selectedAnswer === question.correctAnswer;
    if (selectedAnswer !== null) answered += 1;
    if (isCorrect) correct += 1;

    const topic = question.topic || "General";
    if (!topicPerformance[topic]) topicPerformance[topic] = { total: 0, correct: 0, percentage: 0 };
    topicPerformance[topic].total += 1;
    if (isCorrect) topicPerformance[topic].correct += 1;

    return {
      questionId: question.id,
      question: question.question,
      options: question.options,
      selectedAnswer,
      correctAnswer: question.correctAnswer,
      isCorrect,
      topic,
    };
  });

  Object.values(topicPerformance).forEach((entry) => {
    entry.percentage = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
  });

  return {
    totalQuestions,
    answeredQuestions: answered,
    correctAnswers: correct,
    // Unanswered questions count as incorrect, as before.
    incorrectAnswers: totalQuestions - correct,
    score: correct,
    percentage: totalQuestions > 0 ? Math.round((correct / totalQuestions) * 100) : 0,
    topicPerformance,
    answers: detailed,
  };
};
