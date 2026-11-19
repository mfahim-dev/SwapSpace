import { campusDate } from "./exchangeRules.js";

// Profile details in ONE place (spec: docs/profile-photo.md). Used by the schemas, the
// services and GET /profile-options, so clients never hard-code values or labels. The
// migration's CHECKs mirror these lists; change both together.

// Semesters: "1".."12" (some students need more than 8) or "graduated".
export const SEMESTERS = {
  "1": "Semester 1",
  "2": "Semester 2",
  "3": "Semester 3",
  "4": "Semester 4",
  "5": "Semester 5",
  "6": "Semester 6",
  "7": "Semester 7",
  "8": "Semester 8",
  "9": "Semester 9",
  "10": "Semester 10",
  "11": "Semester 11",
  "12": "Semester 12",
  graduated: "Graduated",
} as const;
export type SemesterCode = keyof typeof SEMESTERS;

// Languages someone can help in or talk in at a handover. Real languages of the region,
// plus a few widely studied ones. Order = display order.
export const LANGUAGES = {
  english: "English",
  urdu: "Urdu",
  hindko: "Hindko",
  pashto: "Pashto",
  punjabi: "Punjabi",
  saraiki: "Saraiki",
  sindhi: "Sindhi",
  balochi: "Balochi",
  kashmiri: "Kashmiri",
  arabic: "Arabic",
  chinese: "Chinese",
} as const;
export type LanguageCode = keyof typeof LANGUAGES;

// Not saying = null (no third value needed).
export const GENDERS = { female: "Female", male: "Male" } as const;
export type GenderCode = keyof typeof GENDERS;

// Who may see a detail (and the photo). Staff (moderators/admins) see what an exchange
// partner sees, so they can judge reports; "only me" stays hidden even from them.
export const VISIBILITIES = {
  everyone: { label: "Everyone on campus", description: "Any signed-in student" },
  partners: { label: "Exchange partners", description: "Students you have an accepted exchange with" },
  only_me: { label: "Only me", description: "Nobody else sees it" },
} as const;
export type VisibilityCode = keyof typeof VISIBILITIES;

// A photo is uploaded to be seen, so it has no "only me".
export const PHOTO_VISIBILITIES = ["everyone", "partners"] as const satisfies readonly VisibilityCode[];

export const DETAIL_FIELDS = ["programme", "semester", "languages", "gender"] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

// New profiles: study details are public by default, gender is private (spec §2).
export const DEFAULT_VISIBILITY: Record<DetailField, VisibilityCode> = {
  programme: "everyone",
  semester: "everyone",
  languages: "everyone",
  gender: "only_me",
};

export const PROFILE_LIMITS = { headlineMax: 80, bioMax: 300, languagesMax: 6, programmeMin: 2, programmeMax: 80 } as const;

// ---------------------------------------------------------------------------------------
// Who is looking
// ---------------------------------------------------------------------------------------

// self = the owner; partner = shares an accepted (or later) exchange with them;
// staff = a moderator/admin who isn't a partner; other = any other student.
export type ViewerRelation = "self" | "partner" | "staff" | "other";

export function relationOf(opts: { isSelf: boolean; isPartner: boolean; isStaff: boolean }): ViewerRelation {
  if (opts.isSelf) return "self";
  if (opts.isPartner) return "partner";
  return opts.isStaff ? "staff" : "other";
}

export function canSee(visibility: VisibilityCode, relation: ViewerRelation): boolean {
  if (relation === "self" || visibility === "everyone") return true;
  if (visibility === "partners") return relation === "partner" || relation === "staff";
  return false; // only_me
}

// Exchange statuses that make two students "exchange partners": the request was accepted
// (they may meet). Pending, declined and cancelled-before-accept never count.
export const PARTNER_STATUSES = ["accepted", "in_progress", "completed"] as const;

// ---------------------------------------------------------------------------------------
// Suggestions from a COMSATS registration-number email, e.g. sp24-bcs-084@cuiatd.edu.pk
// ---------------------------------------------------------------------------------------

const REGISTRATION_EMAIL = /^(fa|sp)(\d{2})-([a-z]{2,6})-\d{2,4}@/i;

// Terms counted as one number: spring of year Y = 2Y, fall = 2Y + 1. On campus, spring
// classes run February to August (with the summer break) and fall from September to
// January, so January still belongs to the previous fall.
function termIndex(year: number, term: "sp" | "fa"): number {
  return year * 2 + (term === "fa" ? 1 : 0);
}

function currentTermIndex(today: Date): number {
  const [year, month] = campusDate(today).split("-").map(Number) as [number, number];
  if (month >= 9) return termIndex(year, "fa");
  if (month >= 2) return termIndex(year, "sp");
  return termIndex(year - 1, "fa");
}

export interface EmailSuggestion {
  programmeCode: string | null; // e.g. "BCS" (finds what classmates with the same code typed)
  semester: SemesterCode | null;
}

// Only a SUGGESTION: the student confirms or corrects it. Emails that aren't registration
// numbers (staff, "sara.khan@...") suggest nothing.
export function suggestFromEmail(email: string, today: Date = new Date()): EmailSuggestion {
  const match = REGISTRATION_EMAIL.exec(email);
  if (!match) return { programmeCode: null, semester: null };
  const [, term, yy, code] = match as unknown as [string, string, string, string];
  const intake = termIndex(2000 + Number(yy), term.toLowerCase() as "sp" | "fa");
  const number = currentTermIndex(today) - intake + 1;
  const semester = number >= 1 && number <= 12 ? (String(number) as SemesterCode) : null;
  return { programmeCode: code.toUpperCase(), semester };
}
