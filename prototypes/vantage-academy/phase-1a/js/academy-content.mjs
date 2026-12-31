/** Structured Academy demonstration content. No UI and no scoring display. */

export const ACADEMY_COURSE = {
  id: "chauffeur-foundation",
  title: "Chauffeur Foundation",
  totalLessons: 25,
  baselineCompleted: 8,
};

const PLACEHOLDER_PHOTO = {
  webp: "../assets/photos/webp/selected-01-welcome.webp",
  jpg: "../assets/photos/selected/01-welcome.jpg",
  alt: "Temporary placeholder photograph, to be replaced with approved Vantage Lane fleet images",
};

export const ACADEMY_MEDIA = {
  welcome: { id: "welcome", ...PLACEHOLDER_PHOTO },
  interior: { id: "interior", ...PLACEHOLDER_PHOTO },
  appearance: { id: "appearance", ...PLACEHOLDER_PHOTO },
  airport: { id: "airport", ...PLACEHOLDER_PHOTO },
  aviation: { id: "aviation", ...PLACEHOLDER_PHOTO },
  academy: { id: "academy", ...PLACEHOLDER_PHOTO },
};

export const ACADEMY_LESSONS = [
  {
    id: "vip-discretion",
    number: 9,
    title: "VIP discretion",
    minutes: 2,
    icon: "shield",
    mediaId: "interior",
    statement: "Let the passenger lead the conversation.",
    instructions: [
      {
        tone: "positive",
        title: "Keep it private",
        body: "Use the guest's name only when needed.",
      },
      {
        tone: "negative",
        title: "Avoid personal requests",
        body: "Never ask for photos, tickets or autographs.",
      },
    ],
    practice: {
      label: "PRACTICE / 1 OF 1",
      heading: "What would you say?",
      quote: "Can I have your number to book you directly next time?",
      prompt: "Choose one reply.",
      answers: [
        { id: "give_card", label: "Of course, I'll give you my card." },
        { id: "request_through_vl", label: "You can request me through Vantage Lane." },
        { id: "send_dates", label: "Send me your dates and I'll confirm." },
      ],
    },
  },
  {
    id: "client-requests",
    number: 10,
    title: "Client requests",
    minutes: 3,
    icon: "message-circle-more",
    mediaId: null,
    statement: "Acknowledge the request, then follow the approved booking channel.",
    instructions: [
      {
        tone: "positive",
        title: "Stay with the booking",
        body: "Confirm what was booked. Do not invent extra arrangements in the vehicle.",
      },
      {
        tone: "negative",
        title: "Do not negotiate privately",
        body: "Commercial changes belong with Vantage Lane, not with a private agreement.",
      },
    ],
    practice: null,
  },
  {
    id: "lost-property",
    number: 11,
    title: "Lost property",
    minutes: 3,
    icon: "briefcase-business",
    mediaId: null,
    statement: "Secure the item and report it through Vantage Lane.",
    instructions: [
      {
        tone: "positive",
        title: "Protect the item",
        body: "Keep lost property safe and record where it was found.",
      },
      {
        tone: "negative",
        title: "Do not return it privately",
        body: "Do not contact the passenger yourself to arrange a private return.",
      },
    ],
    practice: null,
  },
];

export function lessonById(id) {
  return ACADEMY_LESSONS.find((lesson) => lesson.id === id) ?? ACADEMY_LESSONS[0];
}

export function mediaById(id) {
  return id ? ACADEMY_MEDIA[id] ?? null : null;
}
