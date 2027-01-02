"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";

type AcademyPrimaryButtonProps = {
  children: string;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => unknown;
};

export function AcademyPrimaryButton({ children, disabled, loading, onClick }: AcademyPrimaryButtonProps) {
  return (
    <AcademyButton className="academy-c-primary" disabled={disabled} loading={loading} onClick={onClick}>
      {children}
    </AcademyButton>
  );
}
