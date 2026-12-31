import { Check, X } from "lucide-react";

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
        size={22}
        strokeWidth={1.7}
      />
      <div>
        <strong>{title}</strong>
        <p>{body}</p>
      </div>
    </div>
  );
}
