import type { ReactNode } from "react";
import { Check, Lock, Shield, X } from "lucide-react";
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

export const TEMPLATE_GALLERY_USES: Record<LessonTemplateId, string> = {
  text: "Use to explain an idea or standard in a few clear sentences.",
  image: "Use when a photograph shows the standard better than words.",
  do_dont: "Use to compare the right approach with common mistakes.",
  interactive_scenario: "Use to practise decisions in a real-life situation.",
  conversation_simulation: "Use to model how a conversation with a passenger should sound.",
  interactive_checklist: "Use for routine checks chauffeurs must complete.",
  process_timeline: "Use to walk through a procedure step by step.",
  rules_policy: "Use to set out company rules and why they matter.",
  knowledge_check: "Use to confirm a key fact has been understood.",
  final_assessment: "Coming soon. A scored test at the end of a course.",
  certificate_presentation: "Coming soon. Recognise chauffeurs who complete a course.",
};

function Answers({ options }: { options: string[] }) {
  return (
    <>
      {options.map((option, index) => (
        <span key={option} className="am-row" data-on={index === 0 ? "true" : undefined}>
          <i className="am-radio" />
          {option}
        </span>
      ))}
    </>
  );
}

const MINIATURES: Record<LessonTemplateId, ReactNode> = {
  text: (
    <>
      <b className="am-title">Punctuality</b>
      <span className="am-lead">Arriving early is the first sign of care.</span>
      <span className="am-copy">Plan your route and allow time for traffic.</span>
      <span className="am-row"><i className="am-dot am-good"><Check size={10} /></i>Be in position 10 minutes early</span>
    </>
  ),
  image: (
    <>
      <b className="am-title">The arrival</b>
      <span className="am-photo"><AcademyPhoto {...ACADEMY_PRESENTATION.welcome} alt="" /></span>
      <span className="am-lead">Wait beside the rear passenger door.</span>
    </>
  ),
  do_dont: (
    <>
      <span className="am-compare am-do">
        <b><i className="am-dot am-good"><Check size={10} /></i>Do</b>
        <span>Greet the passenger by name</span>
        <span>Offer help with luggage</span>
      </span>
      <span className="am-compare am-dont">
        <b><i className="am-dot am-bad"><X size={10} /></i>Don&apos;t</b>
        <span>Use your phone while waiting</span>
        <span>Discuss other passengers</span>
      </span>
    </>
  ),
  interactive_scenario: (
    <>
      <b className="am-title">What would you do?</b>
      <span className="am-quote">“Can I book you directly next time?”</span>
      <Answers options={["Refer them to our booking team", "Share your personal number"]} />
    </>
  ),
  conversation_simulation: (
    <>
      <span className="am-bubble"><b>Passenger</b>Could we stop for a coffee?</span>
      <span className="am-bubble am-bubble-own"><b>Chauffeur</b>Of course. There is a café just ahead.</span>
    </>
  ),
  interactive_checklist: (
    <>
      <b className="am-title">Before departure</b>
      {["Cabin cleaned and checked", "Bottled water stocked", "Route confirmed"].map((item, index) => (
        <span key={item} className="am-row">
          <i className="am-box" data-on={index < 2 ? "true" : undefined}>{index < 2 ? <Check size={10} /> : null}</i>
          {item}
        </span>
      ))}
    </>
  ),
  process_timeline: (
    <span className="am-steps">
      {[["Check the flight", "Confirm landing time"], ["Meet the passenger", "Wait in arrivals"], ["Escort to the vehicle", "Assist with luggage"]].map(([title, body], index) => (
        <span key={title} className="am-step"><i>{index + 1}</i><span><b>{title}</b><small>{body}</small></span></span>
      ))}
    </span>
  ),
  rules_policy: (
    <>
      <b className="am-title am-inline"><Shield size={14} /> Discretion policy</b>
      <span className="am-rule"><b>1. Confidentiality</b><small>Keep journeys private.</small></span>
      <span className="am-rule"><b>2. Photography</b><small>No photos of passengers.</small></span>
    </>
  ),
  knowledge_check: (
    <>
      <small className="am-kicker">Knowledge check</small>
      <b className="am-title">When should you arrive for a pick-up?</b>
      <Answers options={["10 minutes early", "At the booked time"]} />
    </>
  ),
  final_assessment: (
    <>
      <b className="am-title">Final assessment</b>
      <span className="am-copy">Question 1 of 20</span>
      <span className="am-bar"><i /></span>
      <span className="am-row"><Lock size={12} /> Scored questions</span>
    </>
  ),
  certificate_presentation: (
    <span className="am-cert">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/academy/brand/vantage-lane-monogram.png" alt="" />
      <b className="academy-editorial">Certificate of completion</b>
      <small>Vantage Lane Academy</small>
    </span>
  ),
};

export function TemplateCardPreview({ id }: { id: LessonTemplateId }) {
  return (
    <span className="academy-template-preview" aria-hidden="true">
      {MINIATURES[id]}
    </span>
  );
}
