"use client";

type AcademyPrimaryButtonProps = {
  children: string;
  disabled?: boolean;
  onClick?: () => void;
};

export function AcademyPrimaryButton({ children, disabled, onClick }: AcademyPrimaryButtonProps) {
  return (
    <button type="button" className="academy-c-primary" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
