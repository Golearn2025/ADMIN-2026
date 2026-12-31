import { PLACEHOLDER_MEDIA_ID, PLACEHOLDER_PUBLIC_JPG, PLACEHOLDER_PUBLIC_WEBP } from "../media";
import type { AcademyStoreSnapshot, LessonContent, LessonRecord, PracticeDefinition } from "../domain";

const ORG = "local-dev-org";
const NOW = "2026-12-31T18:00:00.000Z";

const COURSE_ID = "course-chauffeur-foundation";
const VERSION_ID = "version-chauffeur-foundation-1";
const MODULE_ID = "module-vip-discretion";

function practice(partial: PracticeDefinition): PracticeDefinition {
  return partial;
}

function content(partial: Partial<LessonContent>): LessonContent {
  return {
    statement: partial.statement ?? null,
    body: partial.body ?? null,
    instructions: partial.instructions ?? [],
    comparison: partial.comparison ?? null,
    practice: partial.practice ?? null,
  };
}

const lessons: LessonRecord[] = [
  {
    id: "lesson-professional-discretion",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "Professional discretion",
    template: "text",
    minutes: 3,
    icon: "shield",
    mediaId: PLACEHOLDER_MEDIA_ID,
    sortOrder: 1,
    content: content({
      statement: "Let the passenger lead the conversation.",
      body: "A Vantage Lane chauffeur protects the passenger's privacy in the vehicle and after the journey. Use the guest's name only when needed. Do not invite personal conversation, and do not comment on wealth, relationships or itinerary.",
      instructions: [
        {
          id: "discretion-do",
          tone: "positive",
          title: "Keep it private",
          body: "Speak only when the passenger starts the conversation.",
        },
        {
          id: "discretion-dont",
          tone: "negative",
          title: "Avoid personal questions",
          body: "Do not ask about the passenger's private life, destination plans or companions.",
        },
      ],
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-no-autographs",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "No autograph requests",
    template: "do_dont",
    minutes: 2,
    icon: "shield",
    mediaId: null,
    sortOrder: 2,
    content: content({
      statement: "A chauffeur is not a fan in the vehicle.",
      comparison: {
        doItems: [
          {
            id: "autograph-do-1",
            title: "Remain composed",
            body: "Greet the passenger professionally and continue the booked service.",
          },
        ],
        dontItems: [
          {
            id: "autograph-dont-1",
            title: "Do not request autographs",
            body: "Never ask a passenger for an autograph, selfie, ticket or personal favour.",
          },
        ],
      },
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-no-unauthorised-photographs",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "No unauthorised photographs",
    template: "image",
    minutes: 2,
    icon: "shield",
    mediaId: PLACEHOLDER_MEDIA_ID,
    sortOrder: 3,
    content: content({
      statement: "The vehicle is a private space.",
      body: "Do not photograph or record a passenger, a conversation, a booking screen or a destination. Do not publish journey details on social media.",
      instructions: [
        {
          id: "photo-do",
          tone: "positive",
          title: "Protect the journey",
          body: "Keep phones away unless the passenger asks for a practical travel detail.",
        },
        {
          id: "photo-dont",
          tone: "negative",
          title: "No unauthorised images",
          body: "Never take or share a photograph of a passenger without authorisation.",
        },
      ],
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-no-personal-promotion",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "No personal promotion",
    template: "text",
    minutes: 2,
    icon: "message-circle-more",
    mediaId: null,
    sortOrder: 4,
    content: content({
      statement: "The booking belongs to Vantage Lane.",
      body: "Do not promote a personal chauffeur service, a private website or another operator during a Vantage Lane assignment.",
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-client-confidentiality",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "Client confidentiality",
    template: "knowledge_check",
    minutes: 3,
    icon: "lock-keyhole",
    mediaId: null,
    sortOrder: 5,
    content: content({
      statement: "Journey details stay inside the authorised operation.",
      practice: practice({
        id: "practice-confidentiality",
        label: "KNOWLEDGE CHECK",
        heading: "What should you do?",
        quote: "A friend asks where you dropped a well-known passenger this morning.",
        prompt: "Choose the professional reply.",
        answers: [
          { id: "share_details", label: "Share the hotel and the passenger's name." },
          { id: "refuse_and_keep_private", label: "Decline and keep the journey confidential." },
          { id: "share_without_name", label: "Share the destination without using the name." },
        ],
        correctAnswerId: "refuse_and_keep_private",
        feedbackCorrectTitle: "That protects the passenger",
        feedbackCorrectBody:
          "Hotel, address, itinerary and passenger identity stay confidential. Operational reporting follows authorised Vantage Lane channels only.",
        feedbackReviewTitle: "Please review confidentiality",
        feedbackReviewBody:
          "Any detail that could identify a passenger or a journey is confidential. The approved reply is to decline and keep the journey private.",
        approvedReply: "Decline and keep the journey confidential.",
      }),
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-no-personal-cards",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "No personal business cards for solicitation",
    template: "do_dont",
    minutes: 2,
    icon: "briefcase-business",
    mediaId: null,
    sortOrder: 6,
    content: content({
      statement: "Do not solicit future work in the vehicle.",
      comparison: {
        doItems: [
          {
            id: "card-do-1",
            title: "Use Vantage Lane details",
            body: "If a passenger asks how to book again, direct them to Vantage Lane.",
          },
        ],
        dontItems: [
          {
            id: "card-dont-1",
            title: "No personal cards",
            body: "Do not hand over a personal or company card to solicit a direct booking.",
          },
        ],
      },
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-no-direct-bookings",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "No unauthorised direct bookings",
    template: "interactive_scenario",
    minutes: 3,
    icon: "shield",
    mediaId: PLACEHOLDER_MEDIA_ID,
    sortOrder: 7,
    content: content({
      statement: "Future work stays with Vantage Lane.",
      instructions: [
        {
          id: "direct-do",
          tone: "positive",
          title: "Keep the booking channel",
          body: "A passenger may request the same chauffeur through Vantage Lane, subject to availability.",
        },
        {
          id: "direct-dont",
          tone: "negative",
          title: "Do not take a private booking",
          body: "Do not share a personal number or confirm dates yourself.",
        },
      ],
      practice: practice({
        id: "practice-direct-booking",
        label: "PRACTICE / 1 OF 1",
        heading: "What would you say?",
        quote: "Can I have your number to book you directly next time?",
        prompt: "Choose one reply.",
        answers: [
          { id: "give_card", label: "Of course, I'll give you my card." },
          { id: "request_through_vl", label: "You can request me through Vantage Lane." },
          { id: "send_dates", label: "Send me your dates and I'll confirm." },
        ],
        correctAnswerId: "request_through_vl",
        feedbackCorrectTitle: "That is the approved reply",
        feedbackCorrectBody:
          "Future bookings should be arranged through Vantage Lane. A passenger may request the same chauffeur, subject to availability.",
        feedbackReviewTitle: "Please review the professional reply",
        feedbackReviewBody:
          "A private number or a personal confirmation would take the booking outside Vantage Lane. The approved reply is: You can request me through Vantage Lane.",
        approvedReply: "You can request me through Vantage Lane.",
      }),
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-future-booking-requests",
    moduleId: MODULE_ID,
    courseVersionId: VERSION_ID,
    title: "Handling future booking requests",
    template: "interactive_scenario",
    minutes: 3,
    icon: "message-circle-more",
    mediaId: null,
    sortOrder: 8,
    content: content({
      statement: "Acknowledge the request, then follow the approved booking channel.",
      practice: practice({
        id: "practice-future-request",
        label: "PRACTICE / 1 OF 1",
        heading: "How should you respond?",
        quote: "Please collect me again next Thursday. I will pay you directly.",
        prompt: "Choose one reply.",
        answers: [
          { id: "accept_cash", label: "Yes, I can collect you and you can pay me directly." },
          { id: "redirect_vl", label: "Please arrange the journey through Vantage Lane and I will be assigned if available." },
          { id: "take_details", label: "Send me the address and I will confirm tonight." },
        ],
        correctAnswerId: "redirect_vl",
        feedbackCorrectTitle: "That keeps the request on the approved channel",
        feedbackCorrectBody:
          "Acknowledge the request, then direct the passenger to Vantage Lane. Do not accept direct payment or confirm a private arrangement.",
        feedbackReviewTitle: "Please review the approved handling",
        feedbackReviewBody:
          "A future journey and any payment stay with Vantage Lane. The approved reply is to ask the passenger to arrange the journey through Vantage Lane.",
        approvedReply:
          "Please arrange the journey through Vantage Lane and I will be assigned if available.",
      }),
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
];

export const DEMO_COURSE_ID = COURSE_ID;
export const DEMO_VERSION_ID = VERSION_ID;
export const LOCAL_LEARNER_KEY = "local-preview-chauffeur";

export function createDemoAcademySnapshot(): AcademyStoreSnapshot {
  return {
    media: [
      {
        id: PLACEHOLDER_MEDIA_ID,
        organizationId: ORG,
        key: "placeholder-welcome",
        kind: "image",
        alt: "Temporary placeholder photograph, replaceable independently through Admin",
        localPublicPath: PLACEHOLDER_PUBLIC_JPG,
        webpPublicPath: PLACEHOLDER_PUBLIC_WEBP,
        replaceable: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    courses: [
      {
        id: COURSE_ID,
        organizationId: ORG,
        code: "VL-CF-001",
        title: "Vantage Lane Chauffeur Foundation",
        description:
          "Local demonstration course for chauffeur foundation standards. Not published to production.",
        coverMediaId: PLACEHOLDER_MEDIA_ID,
        category: "Foundation",
        audience: "vl_chauffeur",
        estimatedDurationMinutes: 20,
        required: true,
        language: "en-GB",
        status: "draft",
        currentDraftVersionId: VERSION_ID,
        currentPublishedVersionId: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    versions: [
      {
        id: VERSION_ID,
        courseId: COURSE_ID,
        versionNumber: 1,
        status: "draft",
        title: "Vantage Lane Chauffeur Foundation",
        description:
          "Local demonstration course for chauffeur foundation standards. Not published to production.",
        coverMediaId: PLACEHOLDER_MEDIA_ID,
        category: "Foundation",
        audience: "vl_chauffeur",
        estimatedDurationMinutes: 20,
        required: true,
        language: "en-GB",
        contentHash: null,
        publishedAt: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    modules: [
      {
        id: MODULE_ID,
        courseVersionId: VERSION_ID,
        title: "VIP Discretion & Commercial Integrity",
        summary:
          "Professional discretion, confidentiality, and the approved handling of future booking requests.",
        sortOrder: 1,
      },
    ],
    lessons,
    enrolments: [
      {
        id: "enrolment-local-preview",
        organizationId: ORG,
        courseId: COURSE_ID,
        courseVersionId: VERSION_ID,
        learnerKey: LOCAL_LEARNER_KEY,
        status: "active",
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    progress: [],
    assessments: [],
    certificates: [],
    audit: [],
  };
}
