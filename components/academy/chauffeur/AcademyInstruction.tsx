import { Check, X } from "lucide-react";
import { AcademyParagraphs } from "./AcademyParagraphs";

type AcademyInstructionProps = {
  tone: "positive" | "negative";
  title: string;
  body: string;
};

export function AcademyInstruction({ tone, title, body }: AcademyInstructionProps) {
  const Icon = tone === "positive" ? Check : X;
  return (
    <div className="academy-c-instruction">
      <Icon
        className={tone === "positive" ? "academy-c-instruction-positive" : "academy-c-instruction-negative"}
        role="img"
        aria-label={tone === "positive" ? "Do" : "Avoid"}
        size={22}
        strokeWidth={1.7}
      />
      <div>
        <strong>{title}</strong>
        <AcademyParagraphs text={body} />
      </div>
    </div>
  );
}
