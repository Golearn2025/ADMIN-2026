export function isQuestionVisible(question, answers) {
  const rule = question.visibleWhen;
  if (!rule) return true;
  const value = answers?.[rule.questionId];
  if (rule.notEquals !== undefined) return value !== rule.notEquals && value != null && value !== "";
  if (rule.equals !== undefined) return value === rule.equals;
  return true;
}

export function visibleQuestions(questions, answers) {
  return questions.filter((question) => isQuestionVisible(question, answers));
}
