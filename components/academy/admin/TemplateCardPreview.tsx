import { Check, Lock, Shield } from "lucide-react";
import { AcademyPhoto, ACADEMY_PRESENTATION } from "./AcademyMedia";
import type { LessonTemplateId } from "@/lib/academy/templates";

export const TEMPLATE_GALLERY_TITLES: Record<LessonTemplateId, string> = {
  text: "Text Lesson",
  image: "Image Lesson",
  do_dont: "Do & Don't",
  interactive_scenario: "Interactive Scenario",
  conversation_simulation: "Conversation Simulation",
  interactive_checklist: "Interactive Checklist",
  process_timeline: "Process Timeline",
  rules_policy: "Rules & Policy",
  knowledge_check: "Knowledge Check",
  final_assessment: "Final Assessment",
  certificate_presentation: "Certificate Presentation",
};

export function TemplateCardPreview({ id }: { id: LessonTemplateId }) {
  if (id === "image") {
    return (
      <div className="academy-template-preview">
        <AcademyPhoto {...ACADEMY_PRESENTATION.welcome} />
      </div>
    );
  }
  if (id === "do_dont") {
    return (
      <div className="academy-template-preview grid grid-cols-2 gap-2 p-2">
        <div className="relative overflow-hidden rounded-lg">
          <AcademyPhoto {...ACADEMY_PRESENTATION.appearance} />
          <span className="absolute left-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#6f8344] text-white">
            <Check size={12} />
          </span>
        </div>
        <div className="relative overflow-hidden rounded-lg">
          <AcademyPhoto {...ACADEMY_PRESENTATION.appearance} />
          <span className="absolute left-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#b85d38] text-white text-[11px]">
            ×
          </span>
        </div>
      </div>
    );
  }
  if (id === "interactive_scenario") {
    return (
      <div className="academy-template-preview grid grid-cols-[0.9fr_1.1fr] gap-2 p-2">
        <AcademyPhoto {...ACADEMY_PRESENTATION.foundation} />
        <div className="space-y-2 pt-2">
          <div className="h-7 rounded-lg border bg-white" />
          <div className="h-7 rounded-lg border bg-white" />
        </div>
      </div>
    );
  }
  if (id === "conversation_simulation") {
    return (
      <div className="academy-template-preview space-y-2 p-3">
        <div className="ml-auto h-7 w-4/5 rounded-xl bg-[#f3ead7]" />
        <div className="flex items-center gap-2">
          <span className="h-8 w-8 overflow-hidden rounded-full">
            <AcademyPhoto {...ACADEMY_PRESENTATION.appearance} />
          </span>
          <div className="h-7 flex-1 rounded-xl border bg-white" />
        </div>
      </div>
    );
  }
  if (id === "interactive_checklist") {
    return (
      <div className="academy-template-preview space-y-2 p-3 text-xs">
        <div className="rounded-lg border bg-white px-2 py-2">☑ Cabin presentation</div>
        <div className="rounded-lg border bg-white px-2 py-2">☑ Route confirmed</div>
        <div className="rounded-lg border bg-white px-2 py-2">☐ Guest greeted</div>
      </div>
    );
  }
  if (id === "process_timeline") {
    return (
      <div className="academy-template-preview flex items-center justify-center gap-3 p-4 text-xs font-semibold text-[#967232]">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#c5a059] text-[#191816]">1</span>
        <span className="h-px w-8 bg-[#c5a059]" />
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#c5a059]">2</span>
        <span className="h-px w-8 bg-[#c5a059]" />
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#c5a059]">3</span>
      </div>
    );
  }
  if (id === "rules_policy") {
    return (
      <div className="academy-template-preview flex items-center justify-center p-4">
        <div className="relative w-24 rounded-md border bg-white p-3">
          <Shield className="mx-auto text-[#c5a059]" size={28} />
          <div className="mt-2 h-1.5 rounded bg-[#efeae2]" />
          <div className="mt-1 h-1.5 w-2/3 rounded bg-[#efeae2]" />
        </div>
      </div>
    );
  }
  if (id === "knowledge_check") {
    return (
      <div className="academy-template-preview space-y-2 p-3">
        <div className="h-8 rounded-lg bg-[#f3ead7]" />
        <div className="h-7 rounded-lg border bg-white" />
        <div className="h-7 rounded-lg border bg-white" />
      </div>
    );
  }
  if (id === "final_assessment") {
    return (
      <div className="academy-template-preview space-y-2 p-3">
        <div className="h-7 rounded-lg border bg-white" />
        <div className="h-7 rounded-lg border bg-white" />
        <div className="flex h-7 items-center justify-center rounded-lg border bg-white text-[#716e68]">
          <Lock size={14} />
        </div>
      </div>
    );
  }
  if (id === "certificate_presentation") {
    return (
      <div className="academy-template-preview flex items-center justify-center p-3">
        <div className="w-full rounded-md border border-[#e8e4dc] bg-white px-3 py-4 text-center">
          <div className="mx-auto mb-2 h-6 w-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/academy/brand/vantage-lane-monogram.png" alt="" className="h-6 w-auto" />
          </div>
          <Lock className="mx-auto text-[#967232]" size={16} />
        </div>
      </div>
    );
  }
  return (
    <div className="academy-template-preview space-y-2 p-4">
      <div className="text-2xl font-semibold">T</div>
      <div className="h-2 rounded bg-[#d9d3c8]" />
      <div className="h-2 rounded bg-[#efeae2]" />
      <div className="h-2 w-2/3 rounded bg-[#efeae2]" />
    </div>
  );
}
