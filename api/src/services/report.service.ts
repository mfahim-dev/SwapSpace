import type { SignedInUser } from "../lib/auth/types.js";
import type { CreateReportInput } from "../schemas/report.schema.js";
import { AppError } from "../utils/AppError.js";
import { getListing } from "./listing.service.js";
import { getNeed } from "./need.service.js";
import { requireDatabase } from "./profile.service.js";
import { REPORT_LIMITS } from "./reportRules.js";
import { isUniqueViolation } from "./serviceHelpers.js";

// Reporting (M6a, spec: docs/moderation.md §2). Any signed-in student can report a listing,
// a need or a person. The reported person is never told, and reporter_id is never returned
// by any endpoint. The queue, actions and audit log arrive in M6c.

const DAY_MS = 24 * 60 * 60 * 1000;

// Same answer whether the exchange is missing, isn't yours, or doesn't involve the person:
// a 400 that never confirms whether a given exchange exists.
function badExchangeLink(): AppError {
  return new AppError(400, "VALIDATION_ERROR", "Some fields are invalid", {
    issues: [{ field: "exchangeId", message: "That exchange doesn't match this report" }],
  });
}

function cannotReportOwn(): AppError {
  return new AppError(409, "CANNOT_REPORT_OWN", "You can't report your own post or account");
}

// Returns the owner of what's being reported (so we can block self-reports), after checking
// the reporter is allowed to SEE it. getListing / getNeed already throw 404 for anything the
// viewer may not see, so an invisible target looks exactly like a missing one.
async function resolveReportedOwner(viewer: SignedInUser, input: CreateReportInput): Promise<string> {
  const db = requireDatabase();

  if (input.targetType === "listing") {
    const listing = await getListing(viewer, input.targetId);
    return listing.owner.id;
  }
  if (input.targetType === "need") {
    const need = await getNeed(viewer, input.targetId);
    return need.owner.id;
  }

  // Person report. The profile must exist (otherwise 404, like any missing target).
  const profile = await db.profile.findUnique({ where: { id: input.targetId }, select: { id: true } });
  if (!profile) throw new AppError(404, "NOT_FOUND", "That person isn't available to report");

  // When it comes from an exchange ("Report Sara" on the exchange page), the reporter must be
  // a participant and the reported person the OTHER participant, so the moderator sees a real
  // interaction and nobody can staple a stranger's dispute onto someone else.
  if (input.exchangeId) {
    const exchange = await db.exchangeRequest.findUnique({
      where: { id: input.exchangeId },
      select: { requesterId: true, ownerId: true },
    });
    if (!exchange) throw badExchangeLink();
    const participants = [exchange.requesterId, exchange.ownerId];
    const iAmIn = participants.includes(viewer.userId);
    const theyAreTheOther = participants.includes(input.targetId) && input.targetId !== viewer.userId;
    if (!iAmIn || !theyAreTheOther) throw badExchangeLink();
  }

  return profile.id; // the reported person is their own "owner" for the self-check below
}

// POST /api/v1/reports -> 201 { id }
export async function createReport(viewer: SignedInUser, input: CreateReportInput): Promise<{ id: string }> {
  const db = requireDatabase();

  const reportedOwnerId = await resolveReportedOwner(viewer, input);
  if (reportedOwnerId === viewer.userId) throw cannotReportOwn();

  // A soft cap so one upset student can't flood the queue. Counted from the database (a long
  // 24h window survives restarts, unlike the per-minute in-memory burst limiter on the route).
  const since = new Date(Date.now() - DAY_MS);
  const recent = await db.report.count({ where: { reporterId: viewer.userId, createdAt: { gte: since } } });
  if (recent >= REPORT_LIMITS.perUserPer24h) {
    throw new AppError(429, "TOO_MANY_REPORTS", "You've sent a lot of reports today. Please try again tomorrow.");
  }

  try {
    const report = await db.report.create({
      data: {
        reporterId: viewer.userId,
        targetType: input.targetType,
        listingId: input.targetType === "listing" ? input.targetId : null,
        needId: input.targetType === "need" ? input.targetId : null,
        userId: input.targetType === "user" ? input.targetId : null,
        exchangeId: input.exchangeId ?? null,
        reason: input.reason,
        details: input.details ?? null,
      },
      select: { id: true },
    });
    return report;
  } catch (err) {
    // The partial unique index (one OPEN report per reporter per target) refused a duplicate.
    if (isUniqueViolation(err)) {
      throw new AppError(409, "ALREADY_REPORTED", "You already reported this. A moderator will look at it.");
    }
    throw err;
  }
}
