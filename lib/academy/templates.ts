export const LESSON_TEMPLATES = [
  {
    id: "text",
    number: "01",
    title: "Text Lesson",
    implemented: true,
  },
  {
    id: "image",
    number: "02",
    title: "Image Lesson",
    implemented: true,
  },
  {
    id: "do_dont",
    number: "03",
    title: "Do & Don't Comparison",
    implemented: true,
  },
  {
    id: "interactive_scenario",
    number: "04",
    title: "Interactive Scenario",
    implemented: true,
  },
  {
    id: "conversation_simulation",
    number: "05",
    title: "Conversation Simulation",
    implemented: false,
  },
  {
    id: "interactive_checklist",
    number: "06",
    title: "Interactive Checklist",
    implemented: false,
  },
  {
    id: "process_timeline",
    number: "07",
    title: "Process Timeline",
    implemented: false,
  },
  {
    id: "rules_policy",
    number: "08",
    title: "Rules & Policy",
    implemented: false,
  },
  {
    id: "knowledge_check",
    number: "09",
    title: "Knowledge Check",
    implemented: true,
  },
  {
    id: "final_assessment",
    number: "10",
    title: "Final Assessment",
    implemented: false,
  },
  {
    id: "certificate_presentation",
    number: "11",
    title: "Certificate Presentation",
    implemented: false,
  },
] as const;

export type LessonTemplateId = (typeof LESSON_TEMPLATES)[number]["id"];

export const IMPLEMENTED_LESSON_TEMPLATES = LESSON_TEMPLATES.filter((item) => item.implemented).map(
  (item) => item.id
);

export function isLessonTemplateId(value: unknown): value is LessonTemplateId {
  return typeof value === "string" && LESSON_TEMPLATES.some((item) => item.id === value);
}

export function isImplementedLessonTemplate(value: unknown): value is LessonTemplateId {
  return isLessonTemplateId(value) && LESSON_TEMPLATES.some((item) => item.id === value && item.implemented);
}

export function templateById(id: LessonTemplateId) {
  return LESSON_TEMPLATES.find((item) => item.id === id) ?? null;
}
