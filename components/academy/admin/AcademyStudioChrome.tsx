"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export type AcademyStudioChromeState = {
  saved: boolean;
  saving: boolean;
  canEdit: boolean;
  onSave?: () => void;
  onSettings?: () => void;
};

type AcademyStudioChromeContextValue = {
  chrome: AcademyStudioChromeState;
  setChrome: (next: AcademyStudioChromeState) => void;
};

const AcademyStudioChromeContext = createContext<AcademyStudioChromeContextValue | null>(null);

const DEFAULT_CHROME: AcademyStudioChromeState = {
  saved: true,
  saving: false,
  canEdit: false,
};

export function AcademyStudioChromeProvider({ children }: { children: ReactNode }) {
  const [chrome, setChrome] = useState<AcademyStudioChromeState>(DEFAULT_CHROME);
  const value = useMemo(() => ({ chrome, setChrome }), [chrome]);
  return <AcademyStudioChromeContext.Provider value={value}>{children}</AcademyStudioChromeContext.Provider>;
}

export function useAcademyStudioChrome() {
  const value = useContext(AcademyStudioChromeContext);
  if (!value) {
    return {
      chrome: DEFAULT_CHROME,
      setChrome: () => undefined,
    };
  }
  return value;
}
