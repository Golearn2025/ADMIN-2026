import type { LessonContent, PracticeDefinition } from "../domain";
import type { LessonTemplateId } from "../templates";
import { emptyLessonContent } from "../validation/lesson";

function practice(partial: PracticeDefinition): PracticeDefinition {
  return partial;
}

export function seedContentForTemplate(template: LessonTemplateId): LessonContent {
  const base = emptyLessonContent();
  if (template === "text" || template === "image") {
    return {
      ...base,
      statement: "Add the lesson statement.",
      body: "Add the supporting explanation for this lesson.",
    };
  }
  if (template === "do_dont") {
    return {
      ...base,
      statement: "Compare the approved action with the action to avoid.",
      comparison: {
        doItems: [{ id: "do-1", title: "Do", body: "Describe the approved action." }],
        dontItems: [{ id: "dont-1", title: "Don't", body: "Describe the action to avoid." }],
      },
    };
  }
  if (template === "interactive_scenario" || template === "knowledge_check") {
    return {
      ...base,
      statement: "Choose the professional reply.",
      practice: practice({
        id: "practice-1",
        label: template === "knowledge_check" ? "KNOWLEDGE CHECK" : "PRACTICE",
        heading: "What would you say?",
        quote: null,
        prompt: "Choose one reply.",
        answers: [
          { id: "answer-a", label: "Approved reply" },
          { id: "answer-b", label: "Reply to review" },
        ],
        correctAnswerId: "answer-a",
        feedbackCorrectTitle: "That is the approved reply",
        feedbackCorrectBody: "This follows the Vantage Lane standard.",
        feedbackReviewTitle: "Please review the professional reply",
        feedbackReviewBody: "Review the approved reply and try the lesson again.",
        approvedReply: "Approved reply",
      }),
    };
  }
  if (template === "conversation_simulation") {
    return {
      ...base,
      statement: "Follow the approved conversation.",
      conversation: {
        setting: "Describe where this conversation takes place.",
        turns: [
          { id: "turn-1", speaker: "Passenger", text: "Add the passenger line." },
          { id: "turn-2", speaker: "Chauffeur", text: "Add the approved chauffeur reply." },
        ],
      },
    };
  }
  if (template === "interactive_checklist") {
    return {
      ...base,
      statement: "Complete each required check before continuing.",
      checklist: {
        items: [
          { id: "check-1", title: "First check", body: "Describe the first required action.", required: true },
          { id: "check-2", title: "Second check", body: "Describe the second required action.", required: true },
        ],
      },
    };
  }
  if (template === "process_timeline") {
    return {
      ...base,
      statement: "Follow the process in order.",
      timeline: {
        steps: [
          { id: "step-1", title: "First step", body: "Describe the first step." },
          { id: "step-2", title: "Second step", body: "Describe the second step." },
        ],
      },
    };
  }
  if (template === "rules_policy") {
    return {
      ...base,
      statement: "These rules apply on every assignment.",
      policy: {
        rules: [{ id: "rule-1", title: "Rule title", body: "Explain the rule in plain language." }],
        closing: "Follow the Vantage Lane standard.",
      },
    };
  }
  return base;
}
