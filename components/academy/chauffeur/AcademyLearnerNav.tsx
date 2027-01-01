import { Award, BookOpen, Home } from "lucide-react";

export type AcademyLearnerTab = "home" | "courses" | "awards";

export function AcademyLearnerNav({
  tab,
  onTab,
}: {
  tab: AcademyLearnerTab;
  onTab: (tab: AcademyLearnerTab) => void;
}) {
  const items: Array<{ id: AcademyLearnerTab; label: string; icon: typeof Home }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "courses", label: "Courses", icon: BookOpen },
    { id: "awards", label: "Awards", icon: Award },
  ];
  return (
    <nav className="academy-c-tabbar" aria-label="My Academy">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            className="academy-c-tab"
            data-active={tab === item.id ? "true" : "false"}
            onClick={() => onTab(item.id)}
          >
            <Icon size={18} strokeWidth={1.7} />
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
