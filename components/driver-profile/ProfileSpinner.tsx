"use client";

export function ProfileSpinner({
  label,
  overlay = false,
}: {
  label: string;
  overlay?: boolean;
}) {
  const content = (
    <div className="flex flex-col items-center gap-4 px-6 text-center" role="status" aria-live="polite">
      <span className="profile-spinner" aria-hidden="true" />
      <p className="max-w-sm text-sm leading-6 text-[#F7F5F0]">{label}</p>
    </div>
  );

  if (!overlay) return content;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090909]/88 backdrop-blur-sm">
      {content}
    </div>
  );
}
