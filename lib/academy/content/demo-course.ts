import { PLACEHOLDER_MEDIA_ID, PLACEHOLDER_PUBLIC_JPG, PLACEHOLDER_PUBLIC_WEBP } from "../media";
import type { AcademyStoreSnapshot, LessonContent, LessonRecord, PracticeDefinition } from "../domain";

const ORG = "local-dev-org";
const NOW = "2026-12-31T18:00:00.000Z";

const COURSE_ID = "course-chauffeur-foundation";
const VERSION_ID = "version-chauffeur-foundation-1";
const MODULE_ID = "module-vip-discretion";
const MODULE_RITUALS_ID = "module-service-rituals";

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
    conversation: partial.conversation ?? null,
    checklist: partial.checklist ?? null,
    timeline: partial.timeline ?? null,
    policy: partial.policy ?? null,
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
  {
    id: "lesson-arrival-conversation",
    moduleId: MODULE_RITUALS_ID,
    courseVersionId: VERSION_ID,
    title: "Arrival conversation",
    template: "conversation_simulation",
    minutes: 3,
    icon: "message-circle-more",
    mediaId: PLACEHOLDER_MEDIA_ID,
    sortOrder: 1,
    content: content({
      statement: "Open the journey with a calm, professional greeting.",
      conversation: {
        setting: "The passenger has just entered the vehicle after an airport pickup.",
        turns: [
          { id: "arrival-1", speaker: "Chauffeur", text: "Good afternoon. Welcome to Vantage Lane. May I confirm the destination with you?" },
          { id: "arrival-2", speaker: "Passenger", text: "Yes, the hotel in Mayfair, please." },
          { id: "arrival-3", speaker: "Chauffeur", text: "Thank you. The journey is about thirty-five minutes. Please let me know if you would like the temperature adjusted." },
          { id: "arrival-4", speaker: "Passenger", text: "That is fine. I need to take a call." },
          { id: "arrival-5", speaker: "Chauffeur", text: "Of course. I will keep the cabin quiet." },
        ],
      },
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-vehicle-presentation-checklist",
    moduleId: MODULE_RITUALS_ID,
    courseVersionId: VERSION_ID,
    title: "Vehicle presentation before pickup",
    template: "interactive_checklist",
    minutes: 3,
    icon: "shield",
    mediaId: null,
    sortOrder: 2,
    content: content({
      statement: "The vehicle is ready only when every required check is complete.",
      checklist: {
        items: [
          {
            id: "present-1",
            title: "Cabin presentation",
            body: "Confirm the cabin is clean, odour-free and set to a comfortable temperature.",
            required: true,
          },
          {
            id: "present-2",
            title: "Passenger amenities",
            body: "Check water, tissues and charging cables are available and presented neatly.",
            required: true,
          },
          {
            id: "present-3",
            title: "Route readiness",
            body: "Confirm the pickup point, destination and any authorised notes before leaving.",
            required: true,
          },
          {
            id: "present-4",
            title: "Personal appearance",
            body: "Confirm uniform, identification and a professional appearance before meeting the passenger.",
            required: true,
          },
        ],
      },
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-meet-and-greet-timeline",
    moduleId: MODULE_RITUALS_ID,
    courseVersionId: VERSION_ID,
    title: "Meet and greet process",
    template: "process_timeline",
    minutes: 3,
    icon: "briefcase-business",
    mediaId: PLACEHOLDER_MEDIA_ID,
    sortOrder: 3,
    content: content({
      statement: "Follow the same arrival sequence on every assignment.",
      timeline: {
        steps: [
          {
            id: "meet-1",
            title: "Arrive early and confirm the meeting point",
            body: "Be in position before the booked time and use only the authorised pickup instructions.",
          },
          {
            id: "meet-2",
            title: "Identify the passenger discreetly",
            body: "Use the booking name only as needed. Do not call attention to the passenger in a public area.",
          },
          {
            id: "meet-3",
            title: "Assist with luggage and open the door",
            body: "Offer practical help, then allow the passenger to settle before moving off.",
          },
          {
            id: "meet-4",
            title: "Confirm the destination and begin the journey",
            body: "Confirm the destination once, then drive without unnecessary conversation.",
          },
        ],
      },
    }),
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: "lesson-cabin-conduct-policy",
    moduleId: MODULE_RITUALS_ID,
    courseVersionId: VERSION_ID,
    title: "Cabin conduct rules",
    template: "rules_policy",
    minutes: 3,
    icon: "lock-keyhole",
    mediaId: null,
    sortOrder: 4,
    content: content({
      statement: "The cabin remains a private professional space.",
      policy: {
        rules: [
          {
            id: "policy-1",
            title: "No personal recording",
            body: "Do not photograph, film or record the passenger, the conversation or the journey.",
          },
          {
            id: "policy-2",
            title: "No unsolicited conversation",
            body: "Speak when the passenger begins the conversation or when a safety or journey detail requires it.",
          },
          {
            id: "policy-3",
            title: "No commercial solicitation",
            body: "Do not offer personal services, cards or direct booking arrangements during a Vantage Lane assignment.",
          },
        ],
        closing: "If a situation is unclear, pause and follow the authorised Vantage Lane instruction.",
      },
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
        estimatedDurationMinutes: 32,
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
        estimatedDurationMinutes: 32,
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
      {
        id: MODULE_RITUALS_ID,
        courseVersionId: VERSION_ID,
        title: "Service Rituals & Cabin Conduct",
        summary: "Arrival conversation, vehicle presentation, meet and greet, and cabin rules.",
        sortOrder: 2,
      },
    ],
    lessons,
    learners: [
      {
        id: "learner-external-one",
        organizationId: ORG,
        displayName: "External Learner One",
        status: "active",
        linkedDriverId: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: "learner-simulation",
        organizationId: ORG,
        displayName: "Simulation Learner",
        status: "active",
        linkedDriverId: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    drivers: [
      { id: "driver-ada-cole", organizationId: ORG, displayName: "Ada Cole" },
      { id: "driver-ben-hart", organizationId: ORG, displayName: "Ben Hart" },
    ],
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
