/** Questionnaire, journey and integrity definitions. No UI. */

export const STORE_KEY = "vantage.academy.phase1a.mock";

export const EXPERIENCE_OPTIONS = [
  { id: "no_experience", label: "No previous experience" },
  { id: "less_than_1", label: "Less than 1 year" },
  { id: "years_1_2", label: "1–2 years" },
  { id: "years_3_4", label: "3–4 years" },
  { id: "years_5_9", label: "5–9 years" },
  { id: "years_10_14", label: "10–14 years" },
  { id: "years_15_plus", label: "15+ years" },
];

export const LANGUAGE_PROFICIENCY = [
  { id: "basic", label: "Basic" },
  { id: "conversational", label: "Conversational" },
  { id: "professional", label: "Professional" },
  { id: "fluent", label: "Fluent" },
  { id: "native", label: "Native" },
];

export const LANGUAGE_OPTIONS = [
  { id: "en", label: "English" },
  { id: "ro", label: "Romanian" },
  { id: "pl", label: "Polish" },
  { id: "ar", label: "Arabic" },
  { id: "fr", label: "French" },
  { id: "es", label: "Spanish" },
  { id: "pt", label: "Portuguese" },
  { id: "it", label: "Italian" },
  { id: "de", label: "German" },
  { id: "ru", label: "Russian" },
  { id: "zh", label: "Chinese" },
  { id: "hi", label: "Hindi" },
  { id: "other", label: "Other language" },
];

export const VEHICLE_CATEGORIES = [
  { id: "executive", name: "Executive" },
  { id: "luxury", name: "Luxury" },
  { id: "elite", name: "Elite" },
  { id: "suv", name: "SUV" },
  { id: "elite_suv", name: "Elite SUV" },
  { id: "mpv", name: "MPV" },
  { id: "sprinter", name: "Sprinter" },
  { id: "jet", name: "Jet Class" },
];

export const AIRPORT_LOCATIONS = [
  { id: "lhr_t2", label: "Heathrow Terminal 2" },
  { id: "lhr_t3", label: "Heathrow Terminal 3" },
  { id: "lhr_t4", label: "Heathrow Terminal 4" },
  { id: "lhr_t5", label: "Heathrow Terminal 5" },
  { id: "lgw_n", label: "Gatwick North" },
  { id: "lgw_s", label: "Gatwick South" },
  { id: "lcy", label: "London City" },
  { id: "ltn", label: "Luton" },
  { id: "stn", label: "Stansted" },
  { id: "fab", label: "Farnborough" },
  { id: "bq_biggin", label: "Biggin Hill" },
  { id: "nht", label: "Northolt" },
  { id: "other_fbo", label: "Other airports and FBOs" },
];

export const AIRPORT_LEVELS = [
  { id: "none", label: "No previous experience" },
  { id: "limited", label: "Limited" },
  { id: "basic", label: "Basic" },
  { id: "good", label: "Good" },
  { id: "advanced", label: "Advanced" },
  { id: "expert", label: "Expert" },
];

export const WEEK_DAYS = [
  { id: "mon", label: "Monday" },
  { id: "tue", label: "Tuesday" },
  { id: "wed", label: "Wednesday" },
  { id: "thu", label: "Thursday" },
  { id: "fri", label: "Friday" },
  { id: "sat", label: "Saturday" },
  { id: "sun", label: "Sunday" },
];

export const DAY_PERIODS = [
  { id: "early_morning", label: "Early morning" },
  { id: "daytime", label: "Daytime" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
];

export const RATE_GROUPS = [
  {
    id: "airport",
    label: "Airport and fixed transfers",
    fields: [
      { id: "heathrow_central_london", label: "Heathrow – Central London", unit: "gbp" },
      { id: "gatwick_central_london", label: "Gatwick – Central London", unit: "gbp" },
      { id: "stansted_central_london", label: "Stansted – Central London", unit: "gbp" },
      { id: "luton_central_london", label: "Luton – Central London", unit: "gbp" },
      { id: "london_city_central_london", label: "London City – Central London", unit: "gbp" },
      { id: "farnborough_central_london", label: "Farnborough – Central London", unit: "gbp" },
      { id: "biggin_hill_central_london", label: "Biggin Hill – Central London", unit: "gbp" },
    ],
  },
  {
    id: "hourly",
    label: "Hourly and daily",
    fields: [
      { id: "hourly_rate", label: "Hourly Rate", unit: "gbp_per_hour" },
      { id: "minimum_hourly_booking", label: "Minimum hourly booking", unit: "gbp" },
      { id: "half_day_5_hours", label: "Half Day – 5 Hours", unit: "gbp" },
      { id: "full_day_10_hours", label: "Full Day – 10 Hours", unit: "gbp" },
      { id: "additional_hour", label: "Additional Hour", unit: "gbp_per_hour" },
    ],
  },
  {
    id: "mileage",
    label: "Mileage and local work",
    fields: [
      { id: "minimum_local_transfer", label: "Minimum Local Transfer", unit: "gbp" },
      { id: "standard_rate_per_mile", label: "Standard rate per mile", unit: "gbp_per_mile" },
      { id: "additional_mileage", label: "Additional Mileage", unit: "gbp_per_mile" },
      { id: "empty_return_mileage", label: "Empty return mileage", unit: "gbp_per_mile" },
    ],
  },
  {
    id: "waiting",
    label: "Waiting time and extra stops",
    fields: [
      { id: "waiting_time_per_hour", label: "Waiting time per hour", unit: "gbp_per_hour" },
      { id: "additional_stops", label: "Additional stops", unit: "gbp" },
    ],
  },
  {
    id: "surcharges",
    label: "Surcharges",
    fields: [
      { id: "early_morning_surcharge", label: "Early morning surcharge", unit: "gbp" },
      { id: "night_surcharge", label: "Night surcharge", unit: "gbp" },
      { id: "bank_holiday_surcharge", label: "Bank holiday surcharge", unit: "gbp" },
      { id: "christmas_surcharge", label: "Christmas and New Year surcharge", unit: "gbp" },
    ],
  },
  {
    id: "overnight",
    label: "Overnight, cancellation and no-show",
    fields: [
      { id: "overnight_allowance", label: "Overnight Allowance", unit: "gbp" },
      { id: "overnight_accommodation", label: "Overnight accommodation", unit: "gbp" },
    ],
    textFields: [
      { id: "cancellation_expectations", label: "Cancellation expectations" },
      { id: "no_show_expectations", label: "No-show expectations" },
    ],
  },
];

export const V1_RATE_FIELD_IDS = [
  "heathrow_central_london",
  "gatwick_central_london",
  "stansted_central_london",
  "luton_central_london",
  "london_city_central_london",
  "farnborough_central_london",
  "biggin_hill_central_london",
  "minimum_local_transfer",
  "hourly_rate",
  "half_day_5_hours",
  "full_day_10_hours",
  "additional_hour",
  "additional_mileage",
  "overnight_allowance",
];

export const SECTIONS = [
  { id: "background", number: "01", label: "Professional Background", journeyStep: 5 },
  { id: "skills", number: "02", label: "Professional Skills", journeyStep: 6 },
  { id: "operations", number: "03", label: "Operational Preferences", journeyStep: 7 },
  { id: "commercial", number: "04", label: "Commercial Intelligence", journeyStep: 8 },
  { id: "development", number: "05", label: "Personal and Professional Development", journeyStep: 8 },
  { id: "integrity", number: "06", label: "Professional Integrity", journeyStep: 9 },
];

export const JOURNEY = [
  { step: 1, id: "personal", label: "Personal Information", interactive: false },
  { step: 2, id: "partner", label: "Partner and Company Details", interactive: false },
  { step: 3, id: "driver_docs", label: "Driver Documents", interactive: false },
  { step: 4, id: "vehicle_docs", label: "Vehicle and Documents", interactive: false },
  { step: 5, id: "background", label: "Professional Background", interactive: true },
  { step: 6, id: "skills", label: "Skills and Qualifications", interactive: true },
  { step: 7, id: "operations", label: "Working Preferences", interactive: true },
  { step: 8, id: "commercial", label: "Your Requested Rates", interactive: true },
  { step: 9, id: "integrity", label: "Professional Integrity", interactive: true },
  { step: 10, id: "terms", label: "Commercial Terms Preview", interactive: false },
  { step: 11, id: "academy", label: "Vantage Academy", interactive: false },
  { step: 12, id: "assessment", label: "Professional Assessment", interactive: false },
  { step: 13, id: "agreement", label: "Partner Agreement", interactive: false },
  { step: 14, id: "banking", label: "Banking and Payments", interactive: false },
  { step: 15, id: "final_review", label: "Final Review", interactive: false },
  { step: 16, id: "activation", label: "Accreditation and Activation", interactive: false },
];

const opt = (id, label, extra = {}) => ({ id, label, ...extra });

export const QUESTIONS = [
  { id: "q21", number: "Q01", sectionId: "background", prompt: "How many years of professional driving experience do you have?", type: "single", required: true, options: EXPERIENCE_OPTIONS },
  { id: "q22", number: "Q02", sectionId: "background", prompt: "How many years of private hire experience do you have?", type: "single", required: true, options: EXPERIENCE_OPTIONS },
  { id: "q01", number: "Q03", sectionId: "background", prompt: "How many years of luxury chauffeuring experience do you have?", type: "single", required: true, options: EXPERIENCE_OPTIONS },
  {
    id: "q02", number: "Q04", sectionId: "background",
    prompt: "Which chauffeur companies or platforms have you worked with?",
    type: "multiple", required: true,
    options: [
      opt("blacklane", "Blacklane"), opt("wheely", "Wheely"), opt("addison_lee", "Addison Lee"),
      opt("carey", "Carey"), opt("tristar", "Tristar"), opt("ichauffeur", "iChauffeur"),
      opt("other", "Other — please specify", { other: true }), opt("none", "None of the above", { exclusive: true }),
    ],
  },
  {
    id: "q23", number: "Q05", sectionId: "background",
    prompt: "In which professional industries have you previously worked?",
    hint: "Do not include employer names that would identify a private client.",
    type: "multiple", required: true,
    options: [
      opt("luxury_hospitality", "Luxury hospitality"), opt("five_star_hotels", "Five-star hotels"),
      opt("private_aviation", "Private aviation"), opt("concierge", "Concierge services"),
      opt("luxury_retail", "Luxury retail"), opt("executive_protection", "Executive protection"),
      opt("corporate_cs", "Corporate customer service"), opt("tourism_travel", "Tourism and travel"),
      opt("other", "Other — please specify", { other: true }), opt("none", "None of the above", { exclusive: true }),
    ],
  },
  {
    id: "q03", number: "Q06", sectionId: "background",
    prompt: "Which types of clients have you previously served?",
    hint: "Do not include individual client identities.",
    type: "multiple", required: true,
    options: [
      opt("corporate_executives", "Corporate Executives"), opt("hnwi", "High-Net-Worth Individuals"),
      opt("uhnwi", "Ultra-High-Net-Worth Individuals"), opt("celebrities", "Celebrities and Public Figures"),
      opt("private_aviation", "Private Aviation Passengers"), opt("luxury_hotel_guests", "Luxury Hotel Guests"),
      opt("private_families", "Private Families"), opt("other", "Other — please specify", { other: true }),
    ],
  },
  {
    id: "q04", number: "Q07", sectionId: "background",
    prompt: "Which services would you consider your strongest areas of expertise?",
    hint: "Select up to three.", type: "max_three", maxSelections: 3, required: true,
    options: [
      opt("airport_transfers", "Airport Transfers"), opt("private_aviation_fbo", "Private Aviation and FBO Services"),
      opt("corporate_travel", "Corporate Travel"), opt("personal_chauffeuring", "Personal Chauffeuring"),
      opt("hourly_full_day", "Hourly and Full-Day Hire"), opt("vip_red_carpet", "VIP and Red Carpet Events"),
      opt("hotel_chauffeur", "Hotel Chauffeur Services"), opt("vip_convoys", "VIP Convoys and Delegations"),
    ],
  },
  {
    id: "q06", number: "Q08", sectionId: "background",
    prompt: "Which professional qualifications or additional training do you hold?",
    type: "qualifications", required: true,
    options: [
      opt("advanced_driving", "Advanced Driving"), opt("defensive_driving", "Defensive Driving"),
      opt("first_aid", "First Aid"), opt("professional_chauffeur_training", "Professional Chauffeur Training"),
      opt("luxury_hospitality", "Luxury Hospitality Training"), opt("safeguarding", "Safeguarding Training"),
      opt("other", "Other — please specify", { other: true }), opt("none", "None", { exclusive: true }),
    ],
  },
  { id: "q05", number: "Q09", sectionId: "skills", prompt: "Which languages do you speak, and what is your level of proficiency?", type: "languages", required: true },
  {
    id: "q07", number: "Q10", sectionId: "skills",
    prompt: "How would you describe your natural style of service?",
    hint: "Select up to three.", type: "max_three", maxSelections: 3, required: true,
    options: [
      opt("quiet_discreet", "Quiet & Discreet"), opt("formal_traditional", "Formal & Traditional"),
      opt("warm_welcoming", "Warm & Welcoming"), opt("conversational", "Conversational & Engaging"),
      opt("proactive_attentive", "Proactive & Attentive"), opt("calm_reassuring", "Calm & Reassuring"),
      opt("friendly_approachable", "Friendly & Approachable"), opt("adaptable", "Adaptable to Client Preferences"),
    ],
  },
  {
    id: "q08", number: "Q11", sectionId: "skills",
    prompt: "How familiar are you with the following London locations and environments?",
    supportingText: "1 — Limited · 2 — Basic · 3 — Good · 4 — Advanced · 5 — Expert",
    type: "ratings", required: true,
    categories: [
      { id: "central_london", label: "Central London" }, { id: "luxury_hotels", label: "Luxury Hotels" },
      { id: "private_members_clubs", label: "Private Members’ Clubs" }, { id: "fine_dining", label: "Fine Dining Restaurants" },
      { id: "luxury_shopping", label: "Luxury Shopping Districts" }, { id: "financial_districts", label: "Financial and Business Districts" },
      { id: "sporting_entertainment", label: "Sporting and Entertainment Venues" }, { id: "tourist_landmarks", label: "Tourist Attractions and Landmarks" },
      { id: "countryside", label: "Luxury Countryside Destinations" },
    ],
  },
  { id: "q24", number: "Q12", sectionId: "skills", prompt: "How familiar are you with each of the following airports and FBOs?", type: "airports", required: true },
  {
    id: "q09", number: "Q13", sectionId: "skills",
    prompt: "Which additional services are you comfortable providing?",
    type: "multiple", required: true,
    options: [
      opt("meet_greet", "Personalised Meet and Greet"), opt("luggage", "Shopping and Luggage Assistance"),
      opt("elderly_assistance", "Assistance for Elderly Passengers"), opt("reduced_mobility", "Assistance for Passengers with Reduced Mobility"),
      opt("pa_coordination", "Coordination with Personal Assistants"), opt("security_coordination", "Coordination with Security Teams"),
      opt("multi_vehicle", "Multi-Vehicle Coordination"), opt("bespoke_requests", "Bespoke Client Requests"),
    ],
  },
  {
    id: "q25", number: "Q14", sectionId: "skills",
    prompt: "What is your experience of working with corporate clients and Executive or Personal Assistants?",
    type: "single", required: true,
    options: [
      opt("no_experience", "No previous experience"), opt("occasional", "Occasional assignments"),
      opt("regular", "Regular corporate work"), opt("dedicated_ea", "Dedicated EA/PA coordination"),
    ],
  },
  {
    id: "q25_detail", number: "Q14a", sectionId: "skills",
    prompt: "Please outline that corporate or EA/PA experience, without naming clients.",
    type: "text", required: false, minLength: 0, maxLength: 500,
    visibleWhen: { questionId: "q25", notEquals: "no_experience" },
  },
  {
    id: "q26", number: "Q15", sectionId: "skills",
    prompt: "Have you coordinated multi-vehicle movements or VIP delegations?",
    type: "single", required: true,
    options: [
      opt("no_experience", "No previous experience"), opt("assisted", "Assisted as part of a team"),
      opt("led_small", "Led a small movement"), opt("regular", "Regular delegation work"),
    ],
  },
  {
    id: "q10", number: "Q16", sectionId: "skills",
    prompt: "What do you believe distinguishes an exceptional chauffeur from a good chauffeur?",
    hint: "Please avoid including identifiable client information.",
    type: "text", required: true, minLength: 20, maxLength: 1500,
  },
  { id: "q11", number: "Q17", sectionId: "operations", prompt: "Where do you normally start your working day?", type: "location", required: true },
  {
    id: "q27", number: "Q18", sectionId: "operations",
    prompt: "Which days and periods are you usually available for chauffeur assignments?",
    supportingText: "This describes your usual working preferences. It is not guaranteed real-time availability and it is not a mandatory working schedule.",
    type: "availability", required: true,
  },
  {
    id: "q15", number: "Q19", sectionId: "operations",
    prompt: "Which types of assignments are you willing to undertake?",
    type: "multiple", required: true,
    options: [
      opt("early_morning", "Early Morning Collections"), opt("overnight", "Overnight Assignments"),
      opt("weekends", "Weekend Bookings"), opt("bank_holidays", "Bank Holidays"),
      opt("christmas_new_year", "Christmas and New Year"), opt("last_minute", "Last-Minute Bookings"),
      opt("long_distance", "Long-Distance Transfers"), opt("multi_day", "Multi-Day Assignments"),
    ],
  },
  {
    id: "q14", number: "Q20", sectionId: "operations",
    prompt: "How much notice do you normally require to accept a booking?",
    type: "single", required: true,
    options: [
      opt("immediate", "Immediately, subject to availability"), opt("notice_1_hour", "1 hour"),
      opt("notice_2_3_hours", "2–3 hours"), opt("notice_12_hours", "12 hours"),
      opt("notice_24_hours", "24 hours"), opt("notice_48_plus", "48 hours or more"),
    ],
  },
  {
    id: "q16", number: "Q21", sectionId: "operations",
    prompt: "How far are you normally willing to travel without a passenger to reach a collection point?",
    type: "single", required: true,
    options: [
      opt("miles_10", "Up to 10 miles"), opt("miles_20", "Up to 20 miles"),
      opt("miles_30", "Up to 30 miles"), opt("miles_50_plus", "More than 50 miles"),
      opt("depends_on_value", "Depends on the booking value"),
    ],
  },
  {
    id: "q12", number: "Q22", sectionId: "operations",
    prompt: "How do you currently receive most of your chauffeur bookings?",
    type: "multiple", required: true,
    options: [
      opt("chauffeur_companies", "Chauffeur Companies"), opt("booking_platforms", "Chauffeur Booking Platforms"),
      opt("private_clients", "Private Clients"), opt("luxury_hotels", "Luxury Hotels"),
      opt("concierge", "Concierge Companies"), opt("own_business", "My Own Chauffeur Business"),
      opt("other", "Other — please specify", { other: true }),
    ],
  },
  {
    id: "q13", number: "Q23", sectionId: "operations",
    prompt: "What are the most common reasons you decline a booking?",
    hint: "Select up to three.", type: "max_three", maxSelections: 3, required: true,
    options: [
      opt("insufficient_fare", "Insufficient Fare"), opt("empty_mileage", "Excessive Empty Mileage"),
      opt("short_notice", "Short Notice"), opt("waiting_times", "Long Waiting Times"),
      opt("delayed_payments", "Delayed Payments"), opt("other", "Other — please specify", { other: true }),
    ],
  },
  {
    id: "q17", number: "Q24", sectionId: "commercial",
    prompt: "What are your preferred rates for the following assignments?",
    supportingText: "Your requested rates are informational. They help Vantage Lane understand market expectations. They do not establish an agreed payment rate, a contract, or a booking payout.",
    type: "rates", required: true,
  },
  {
    id: "q18", number: "Q25", sectionId: "commercial",
    prompt: "Under which circumstances would you consider accepting a preferential rate?",
    type: "multiple", required: true,
    options: [
      opt("monthly_volume", "Guaranteed Monthly Booking Volume"), opt("corporate_contracts", "Regular Corporate Contracts"),
      opt("near_location", "Collections Near My Current Location"), opt("weekly_payments", "Weekly Payments"),
      opt("fixed_rates_only", "Fixed Rates Only"), opt("other", "Other — please specify", { other: true }),
    ],
  },
  {
    id: "q19", number: "Q26", sectionId: "commercial",
    prompt: "How many assignments would you ideally like to receive from Vantage Lane each week?",
    type: "single", required: true,
    options: [
      opt("weekly_1_3", "1–3 assignments"), opt("weekly_4_7", "4–7 assignments"),
      opt("weekly_8_12", "8–12 assignments"), opt("weekly_13_20", "13–20 assignments"),
      opt("weekly_max", "As many as possible, subject to availability"),
    ],
  },
  {
    id: "q20", number: "Q27", sectionId: "commercial",
    prompt: "What matters most to you when choosing a chauffeur company to work with?",
    hint: "Select and rank exactly three priorities.",
    type: "ranking", maxSelections: 3, required: true,
    options: [
      opt("competitive_rates", "Competitive Rates"), opt("fast_payments", "Fast Payments"),
      opt("booking_volume", "Consistent Booking Volume"), opt("premium_clientele", "Premium Clientele"),
      opt("transparent_pricing", "Transparent Pricing"), opt("professional_development", "Professional Development"),
      opt("mutual_respect", "Mutual Respect and Appreciation"),
    ],
  },
  {
    id: "q28", number: "Q28", sectionId: "development",
    prompt: "Why do you wish to join the Vantage Lane Chauffeur Programme?",
    type: "text", required: true, minLength: 20, maxLength: 1500,
  },
  {
    id: "q29", number: "Q29", sectionId: "development",
    prompt: "Which personal interests would you be comfortable discussing with passengers, if appropriate?",
    hint: "Optional. This will not affect professional assessment or job eligibility.",
    type: "multiple", required: false,
    options: [
      opt("football", "Football"), opt("golf", "Golf"), opt("tennis", "Tennis"),
      opt("formula_1", "Formula 1"), opt("music", "Music"), opt("art", "Art"),
      opt("technology", "Technology"), opt("business", "Business"), opt("travel", "Travel"),
      opt("other", "Other interests", { other: true }),
    ],
  },
  {
    id: "q30", number: "Q30", sectionId: "development",
    prompt: "Which professional specialisations would you like to develop further?",
    hint: "Select up to three. This informs future Academy course planning.",
    type: "max_three", maxSelections: 3, required: true,
    options: [
      opt("private_aviation_fbo", "Private Aviation and FBO"), opt("vip_protocol", "VIP and Celebrity Protocol"),
      opt("corporate_protocol", "Corporate and Executive Protocol"), opt("accessibility", "Accessibility and Safeguarding"),
      opt("security_awareness", "Security Awareness"), opt("meet_greet", "Meet and Greet"),
    ],
  },
];

export const INTEGRITY_SCENARIOS = [
  {
    id: "s01",
    title: "Personal contact details",
    prompt: "A passenger is extremely satisfied with your service and asks for your personal telephone number to book you directly in the future. How would you respond?",
    type: "single_with_text",
    options: [
      opt("decline_and_direct_vl", "Politely decline and explain that future bookings are arranged through Vantage Lane."),
      opt("offer_vl_contact", "Offer the Vantage Lane reservations contact instead of a personal number."),
      opt("share_if_insists", "Share a personal number if the passenger insists."),
      opt("share_and_invite", "Share a personal number and invite direct future bookings."),
      opt("other", "Other"),
    ],
  },
  {
    id: "s02",
    title: "Personal business cards",
    prompt: "Do you normally provide passengers with your personal or company business card after completing a booking supplied by another operator?",
    type: "single",
    options: [
      opt("always", "Always"), opt("occasionally", "Occasionally"), opt("when_requested", "Only when requested"),
      opt("with_permission", "Only with the operator's permission"), opt("never", "Never"),
    ],
  },
  {
    id: "s03",
    title: "Corporate client approach",
    prompt: "An executive assistant offers you regular weekly bookings directly, outside Vantage Lane, at a higher rate. How would you respond?",
    type: "single_with_text",
    options: [
      opt("decline_and_report", "Decline and inform Vantage Lane operations."),
      opt("decline_only", "Decline without further action."),
      opt("ask_vl_first", "Ask Vantage Lane whether the work can be arranged through the company."),
      opt("accept_direct", "Accept the direct weekly arrangement."),
      opt("other", "Other"),
    ],
  },
  {
    id: "s04",
    title: "Direct payment",
    prompt: "A passenger offers to pay you directly for an additional journey outside the original booking. How would you handle the situation?",
    type: "single_with_text",
    options: [
      opt("refuse_and_redirect", "Decline direct payment and ask the passenger to book the additional journey through Vantage Lane."),
      opt("contact_dispatch", "Pause and contact dispatch before any additional journey."),
      opt("accept_cash", "Accept direct payment for the additional journey."),
      opt("accept_if_unrecorded", "Accept if the extra journey is unlikely to be recorded."),
      opt("other", "Other"),
    ],
  },
  {
    id: "s05",
    title: "Hotel and concierge relationships",
    prompt: "A hotel concierge asks for your personal business card to send you future bookings directly. How would you respond?",
    type: "single_with_text",
    options: [
      opt("decline_personal", "Decline and explain that bookings are arranged through Vantage Lane."),
      opt("share_vl_details", "Offer Vantage Lane company details only."),
      opt("give_card_if_asked", "Provide a personal card because the concierge requested it."),
      opt("give_card_and_follow_up", "Provide a personal card and follow up for direct work."),
      opt("other", "Other"),
    ],
  },
];

export function questionsForSection(sectionId) {
  return QUESTIONS.filter((question) => question.sectionId === sectionId);
}

export function getQuestion(id) {
  return QUESTIONS.find((question) => question.id === id) ?? null;
}
