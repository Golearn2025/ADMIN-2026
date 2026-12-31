/**
 * Local rendered check for Concept C Academy components.
 * Does not start a server and does not write to a database.
 */
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEMO_COURSE_ID } from "../lib/academy/content/demo-course";
import { createMemoryAcademyRepository } from "../lib/academy/repository/memory";
import { setAcademyRepositoryForTests } from "../lib/academy/repository";
import { getPlayerCourse, getPlayerLesson } from "../lib/academy/services/player";
import { AcademyCoursePlayer } from "../components/academy/chauffeur/AcademyCoursePlayer";
import { AcademyLessonPlayer } from "../components/academy/chauffeur/AcademyLessonPlayer";

const outDir = join(process.cwd(), ".data", "academy-screenshots");
mkdirSync(outDir, { recursive: true });
setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));

const css = readFileSync(join(process.cwd(), "components/academy/chauffeur/concept-c.css"), "utf8")
  .replaceAll('url("/academy/', 'url("http://127.0.0.1:3022/academy/');

function page(title: string, body: string) {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <style>
    html, body { margin: 0; background: #faf9f7; }
    ${css}
  </style>
</head>
<body>
${body.replaceAll('src="/academy/', 'src="http://127.0.0.1:3022/academy/').replaceAll('srcSet="/academy/', 'srcSet="http://127.0.0.1:3022/academy/')}
</body>
</html>`;
}

const course = getPlayerCourse(DEMO_COURSE_ID);
const courseHtml = renderToStaticMarkup(
  createElement(AcademyCoursePlayer, { course, onOpenLesson: () => undefined })
);
writeFileSync(join(outDir, "course-player.html"), page("Academy course", courseHtml));

const lessons = [
  "lesson-professional-discretion",
  "lesson-no-autographs",
  "lesson-no-unauthorised-photographs",
  "lesson-client-confidentiality",
  "lesson-no-direct-bookings",
  "lesson-arrival-conversation",
  "lesson-vehicle-presentation-checklist",
  "lesson-meet-and-greet-timeline",
  "lesson-cabin-conduct-policy",
];

for (const lessonId of lessons) {
  const lesson = getPlayerLesson(DEMO_COURSE_ID, lessonId);
  const html = renderToStaticMarkup(
    createElement(AcademyLessonPlayer, {
      lesson,
      onBack: () => undefined,
      onExit: () => undefined,
      onSubmitAnswer: async () => ({
        correct: true,
        title: "",
        body: "",
        approvedReply: null,
      }),
      onComplete: async () => undefined,
    })
  );
  writeFileSync(join(outDir, `${lessonId}.html`), page(lesson.title, html));
}

console.log("Rendered Academy preview HTML");
