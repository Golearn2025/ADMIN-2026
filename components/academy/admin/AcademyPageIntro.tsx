import type { ReactNode } from "react";

type AcademyPageIntroProps = {
  kicker?: string;
  title: string;
  lead?: string;
  actions?: ReactNode;
};

export function AcademyPageIntro({ kicker = "Vantage Academy", title, lead, actions }: AcademyPageIntroProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="academy-studio-kicker">{kicker}</p>
        <h1 className="academy-studio-title">{title}</h1>
        {lead ? <p className="academy-studio-lead">{lead}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
