"use client";

type AcademyAnswerOptionProps = {
  label: string;
  selected: boolean;
  onSelect: () => void;
};

export function AcademyAnswerOption({ label, selected, onSelect }: AcademyAnswerOptionProps) {
  return (
    <button type="button" className="academy-c-answer" aria-pressed={selected} onClick={onSelect}>
      <span>{label}</span>
      <span className="academy-c-answer-radio" aria-hidden="true" />
    </button>
  );
}
