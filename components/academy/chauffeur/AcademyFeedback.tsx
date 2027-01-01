import { CircleCheck, CircleX } from "lucide-react";
import { AcademyParagraphs } from "./AcademyParagraphs";
import type { PracticeFeedbackView } from "@/lib/academy/contracts";

type AcademyFeedbackProps = {
  feedback: PracticeFeedbackView;
};

export function AcademyFeedback({ feedback }: AcademyFeedbackProps) {
  const Icon = feedback.correct ? CircleCheck : CircleX;
  return (
    <section role="status" className={`academy-c-feedback ${feedback.correct ? "is-correct" : "is-review"}`}>
      <Icon size={28} strokeWidth={1.7} />
      <h2>{feedback.title}</h2>
      <AcademyParagraphs text={feedback.body} />
      {feedback.approvedReply ? (
        <div className="academy-c-approved">
          <strong>Approved reply</strong>
          {feedback.approvedReply}
        </div>
      ) : null}
    </section>
  );
}
