/**
 * Strict catalogue of issuing authorities.
 *
 * `normalizeLicenceAuthority` in authority.ts mirrors the live SQL engine, which still
 * recognises some OCR sentence fragments. This module is the strict validator used for
 * input, display and data-quality review. A value is valid only when the whole value is
 * the name of an authority.
 */

export type AuthorityKind = "private_hire" | "driving";

export type AuthorityOption = { value: string; label: string; group: "common" | "other" | "driving" };

const COMMON = ["TfL", "Hertsmere", "Castle Point", "Surrey Heath", "Reigate and Banstead"] as const;

/** Other UK licensing authorities. Stored with a "Council" suffix so the live SQL engine accepts them. */
const OTHER_COUNCILS = [
  "Aberdeen City", "Adur", "Arun", "Ashford", "Babergh", "Basildon", "Basingstoke and Deane", "Bath and North East Somerset",
  "Bedford", "Birmingham", "Blackburn with Darwen", "Blackpool", "Bolsover", "Bolton", "Bournemouth Christchurch and Poole",
  "Bracknell Forest", "Bradford", "Braintree", "Brentwood", "Brighton and Hove", "Bristol", "Broxbourne", "Buckinghamshire",
  "Burnley", "Bury", "Calderdale", "Cambridge", "Canterbury", "Cardiff", "Central Bedfordshire", "Chelmsford", "Cheltenham",
  "Cherwell", "Cheshire East", "Cheshire West and Chester", "Chichester", "Chorley", "Colchester", "Cornwall", "Coventry",
  "Crawley", "Cumberland", "Dacorum", "Darlington", "Dartford", "Derby", "Doncaster", "Dorset", "Dover", "Dudley",
  "East Devon", "East Hampshire", "East Hertfordshire", "East Suffolk", "Eastbourne", "Eastleigh", "Edinburgh", "Elmbridge",
  "Epping Forest", "Epsom and Ewell", "Exeter", "Fareham", "Folkestone and Hythe", "Gateshead", "Gedling", "Glasgow",
  "Gloucester", "Gosport", "Gravesham", "Guildford", "Harlow", "Hart", "Hastings", "Havant", "Herefordshire", "Horsham",
  "Hull", "Huntingdonshire", "Ipswich", "Isle of Wight", "Kirklees", "Knowsley", "Lancaster", "Leeds", "Leicester", "Lewes",
  "Lincoln", "Liverpool", "Luton", "Maidstone", "Maldon", "Manchester", "Medway", "Mid Devon", "Mid Suffolk", "Mid Sussex",
  "Milton Keynes", "Mole Valley", "New Forest", "Newcastle", "Newport", "North East Lincolnshire", "North Hertfordshire",
  "North Lincolnshire", "North Northamptonshire", "North Somerset", "North Tyneside", "North Yorkshire", "Northumberland",
  "Norwich", "Nottingham", "Oldham", "Oxford", "Peterborough", "Plymouth", "Portsmouth", "Preston", "Reading", "Redditch",
  "Rochdale", "Rochford", "Rother", "Rotherham", "Runnymede", "Rushmoor", "Salford", "Sandwell", "Sefton", "Sevenoaks",
  "Sheffield", "Shropshire", "Slough", "Solihull", "Somerset", "South Cambridgeshire", "South Gloucestershire",
  "South Hams", "South Oxfordshire", "South Tyneside", "Southampton", "Southend-on-Sea", "Spelthorne", "St Albans",
  "St Helens", "Stevenage", "Stockport", "Stockton-on-Tees", "Stoke-on-Trent", "Stratford-on-Avon", "Stroud", "Sunderland",
  "Swale", "Swansea", "Swindon", "Tameside", "Tandridge", "Teignbridge", "Telford and Wrekin", "Tendring", "Test Valley",
  "Thanet", "Three Rivers", "Thurrock", "Tonbridge and Malling", "Torbay", "Trafford", "Tunbridge Wells", "Uttlesford",
  "Wakefield", "Walsall", "Warrington", "Warwick", "Watford", "Waverley", "Wealden", "Welwyn Hatfield",
  "West Berkshire", "West Northamptonshire", "West Oxfordshire", "West Suffolk", "Westmorland and Furness", "Wigan",
  "Wiltshire", "Winchester", "Windsor and Maidenhead", "Wirral", "Woking", "Wokingham", "Wolverhampton", "Worcester",
  "Worthing", "Wychavon", "York",
];

export const DRIVING_AUTHORITIES: AuthorityOption[] = [
  { value: "DVLA", label: "DVLA (Great Britain)", group: "driving" },
  { value: "DVA", label: "DVA (Northern Ireland)", group: "driving" },
];

function councilValue(name: string) {
  const value = `${name} Council`;
  return value.length <= 40 ? value : `${name.replace(/ and /g, " ")} Council`;
}

export const PRIVATE_HIRE_AUTHORITIES: AuthorityOption[] = [
  ...COMMON.map((value) => ({
    value,
    label: value === "TfL" ? "TfL (Transport for London)" : value,
    group: "common" as const,
  })),
  ...OTHER_COUNCILS.map((name) => ({ value: councilValue(name), label: name, group: "other" as const })),
];

function key(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const ALIASES = new Map<string, string>();
for (const alias of [
  "tfl",
  "transport for london",
  "transport for london tfl",
  "tfl transport for london",
  "mayor of london",
  "mayor of london transport for london",
  "transport for london mayor of london",
  "tfl taxi and private hire",
  "transport for london taxi and private hire",
  "london taxi and private hire",
  "public carriage office",

]) {
  ALIASES.set(alias, "TfL");
}
for (const value of COMMON.slice(1)) ALIASES.set(key(value), value);
ALIASES.set("reigate", "Reigate and Banstead");
ALIASES.set("herts mere", "Hertsmere");
for (const name of OTHER_COUNCILS) {
  ALIASES.set(key(name), councilValue(name));
  ALIASES.set(key(councilValue(name)), councilValue(name));
}
for (const [alias, name] of [
  ["wolverhampton city", "Wolverhampton"],
  ["bcp", "Bournemouth Christchurch and Poole"],
  ["mk", "Milton Keynes"],
  ["southend", "Southend-on-Sea"],
  ["saint albans", "St Albans"],
  ["kingston upon hull", "Hull"],
  ["newcastle upon tyne", "Newcastle"],
  ["city of edinburgh", "Edinburgh"],
] as const) {
  ALIASES.set(alias, councilValue(name));
}

const PREFIXES = [
  "issued by ",
  "licensing authority ",
  "the council of the city of ",
  "council of the city of ",
  "the council of the ",
  "council of the ",
  "the royal borough of ",
  "royal borough of ",
  "the city of ",
  "city of ",
  "the borough of ",
  "borough of ",
  "the ",
];
const SUFFIXES = [
  " licensing authority",
  " licensing team",
  " licensing services",
  " licensing service",
  " licensing department",
  " licensing",
  " metropolitan borough council",
  " metropolitan district council",
  " county borough council",
  " borough council",
  " district council",
  " city council",
  " county council",
  " unitary council",
  " council",
  " borough",
  " district",
  " mbc",
  " bc",
  " dc",
];

export function authorityKindForDocument(documentType: string | null | undefined): AuthorityKind {
  return documentType === "driving_licence" || documentType === "electronic_counterpart" ? "driving" : "private_hire";
}

export function authorityOptionsFor(documentType: string | null | undefined): AuthorityOption[] {
  return authorityKindForDocument(documentType) === "driving" ? DRIVING_AUTHORITIES : PRIVATE_HIRE_AUTHORITIES;
}

function strictDriving(value: string): string | null {
  const k = key(value);
  if (/^(dvla|dvla swansea|driver and vehicle licensing agency|driver and vehicle licensing agency dvla|dvla driver and vehicle licensing agency|dvla great britain)$/.test(k)) return "DVLA";
  if (/^(dva|dva northern ireland|driver and vehicle agency|driver and vehicle agency dva)$/.test(k)) return "DVA";
  return null;
}

function strictPrivateHire(value: string): string | null {
  let k = key(value);
  if (!k || k.length > 60) return null;
  if (ALIASES.has(k)) return ALIASES.get(k)!;
  for (const prefix of PREFIXES) {
    if (k.startsWith(prefix)) {
      k = k.slice(prefix.length);
      if (ALIASES.has(k)) return ALIASES.get(k)!;
    }
  }
  for (const suffix of SUFFIXES) {
    if (k.endsWith(suffix)) {
      k = k.slice(0, -suffix.length);
      if (ALIASES.has(k)) return ALIASES.get(k)!;
    }
  }
  return null;
}

/** Canonical authority, or null when the whole value is not a recognised authority. */
export function canonicalAuthority(value: string | null | undefined, documentType?: string | null): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!documentType) return strictPrivateHire(raw) || strictDriving(raw);
  return authorityKindForDocument(documentType) === "driving" ? strictDriving(raw) : strictPrivateHire(raw);
}

export function isValidAuthority(value: string | null | undefined, documentType?: string | null) {
  return canonicalAuthority(value, documentType) !== null;
}

export function searchAuthorities(documentType: string | null | undefined, query: string): AuthorityOption[] {
  const options = authorityOptionsFor(documentType);
  const q = key(query);
  if (!q) return options;
  const exact = canonicalAuthority(query, documentType || "pco_licence");
  return options.filter((option) => option.value === exact || key(`${option.label} ${option.value}`).includes(q));
}

export type AuthorityCheck = {
  state: "valid" | "missing" | "invalid";
  saved: string | null;
  canonical: string | null;
  suggestion: string | null;
  suggestionSource: "ocr" | "other_document" | "fragment" | null;
  message: string | null;
};

const FRAGMENT_HINTS: Array<[RegExp, string]> = [
  [/\btfl\b|\bfor london|mayor of london|private hire vehicles are not permitted|holder is entitled to car+y out private hire|licensee with the provisions of the private hire|this licence authorises the vehic/i, "TfL"],
  [/hertsmere/i, "Hertsmere"],
  [/castle point/i, "Castle Point"],
  [/surrey heath/i, "Surrey Heath"],
  [/reigate/i, "Reigate and Banstead"],
];

export function checkAuthority(input: {
  documentType: string;
  saved: string | null | undefined;
  ocr?: string | null;
  related?: string | null;
}): AuthorityCheck {
  const saved = String(input.saved ?? "").trim() || null;
  const canonical = canonicalAuthority(saved, input.documentType);
  if (canonical) return { state: "valid", saved, canonical, suggestion: null, suggestionSource: null, message: null };
  const ocr = canonicalAuthority(input.ocr, input.documentType);
  const related = canonicalAuthority(input.related, input.documentType);
  const hint =
    saved && authorityKindForDocument(input.documentType) === "private_hire"
      ? FRAGMENT_HINTS.find(([pattern]) => pattern.test(saved))?.[1] || null
      : null;
  return {
    state: saved ? "invalid" : "missing",
    saved,
    canonical: null,
    suggestion: ocr || hint || related,
    suggestionSource: ocr ? "ocr" : hint ? "fragment" : related ? "other_document" : null,
    message: saved ? "Issuing authority could not be recognised" : "Issuing authority is missing",
  };
}
