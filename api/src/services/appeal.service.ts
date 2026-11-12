import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type { AdminAppealsQuery, CreateAppealInput, DecideAppealInput } from "../schemas/appeal.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { appealDeadline, APPEAL_STATUS_LABELS, decideBlock, withinAppealWindow } from "./appealRules.js";
import { EXCHANGE_TRANSACTION_OPTIONS } from "./exchange.service.js";
import { reasonLabelFor } from "./moderationRules.js";
import { requireDatabase } from "./profile.service.js";
import { isRecordNotFound, isUniqueViolation } from "./serviceHelpers.js";

// Appeals of hidden posts (M6g, spec: docs/moderation.md §4a). The owner asks for a review of
// ONE hide (one appeal per hide); a different staff member decides. Overturning restores the
// post (a restore_* audit row, like a restore from the case page); upholding writes
// uphold_appeal with a reason the owner sees. The staff note stays internal.

const HIDE_ACTIONS = ["hide_listing", "hide_need"] as const;

function notFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Nothing to appeal here");
}

// ---------------------------------------------------------------------------------------
// POST /appeals: the owner of a hidden post asks for a review
// ---------------------------------------------------------------------------------------

export async function createAppeal(viewer: SignedInUser, input: CreateAppealInput): Promise<{ id: string }> {
  const db = requireDatabase();
  const action = await db.moderationAction.findUnique({
    where: { id: input.actionId },
    select: { id: true, action: true, targetType: true, targetId: true, createdAt: true },
  });
  if (!action || !(HIDE_ACTIONS as readonly string[]).includes(action.action)) throw notFound();

  // The post must be yours (anything else is a 404: you may not even know it exists).
  const post =
    action.targetType === "listing"
      ? await db.listing.findUnique({ where: { id: action.targetId }, select: { ownerId: true, hiddenByActionId: true } })
      : await db.need.findUnique({ where: { id: action.targetId }, select: { ownerId: true, hiddenByActionId: true } });
  if (!post || post.ownerId !== viewer.userId) throw notFound();

  const existing = await db.appeal.findUnique({ where: { actionId: action.id }, select: { id: true } });
  if (existing) throw alreadyAppealed();
  // Restored since (by staff): nothing left to ask for.
  if (post.hiddenByActionId !== action.id) {
    throw new AppError(409, "NOT_HIDDEN", "This post is no longer hidden, so there is nothing to appeal");
  }
  if (!withinAppealWindow(action.createdAt, new Date())) {
    throw new AppError(409, "APPEAL_WINDOW_CLOSED", "The time to ask for a review of this decision has passed");
  }

  try {
    const appeal = await db.appeal.create({
      data: { actionId: action.id, appellantId: viewer.userId, message: input.message },
      select: { id: true },
    });
    return appeal;
  } catch (err) {
    if (isUniqueViolation(err)) throw alreadyAppealed(); // two clicks at once
    throw err;
  }
}

function alreadyAppealed(): AppError {
  return new AppError(409, "ALREADY_APPEALED", "You already asked for a review of this decision");
}

// ---------------------------------------------------------------------------------------
// GET /admin/appeals: the staff queue
// ---------------------------------------------------------------------------------------

export interface AppealRow {
  id: string;
  status: "pending" | "upheld" | "overturned";
  statusLabel: string;
  message: string;
  createdAt: string;
  decidedAt: string | null;
  decidedReasonLabel: string | null;
  decidedBy: { id: string; displayName: string | null } | null;
  target: { type: "listing" | "need"; id: string; title: string };
  owner: { id: string; displayName: string | null };
  hide: {
    actionId: string;
    reasonLabel: string | null;
    note: string | null; // internal: staff only
    hiddenAt: string;
    by: { id: string; displayName: string | null };
  };
  reportId: string | null; // one report the hide closed, to open the case (history, reports)
  appealableUntil: string;
  viewerCan: { decide: boolean };
  decideBlockedReason: "own_post" | "own_decision" | null; // why not, for the screen's sentence
}

const person = { select: { id: true, displayName: true } } as const;

// Active staff = who could review at all. Needed for the "only one staff member" exception.
async function countActiveStaff(): Promise<number> {
  return requireDatabase().profile.count({ where: { role: { in: ["moderator", "admin"] }, accountStatus: "active" } });
}

type AppealWithAction = Prisma.AppealGetPayload<{
  include: {
    appellant: typeof person;
    action: { include: { actor: typeof person } };
    decidedBy: { include: { actor: typeof person } };
  };
}>;

async function toRows(viewer: SignedInUser, appeals: AppealWithAction[]): Promise<AppealRow[]> {
  if (appeals.length === 0) return [];
  const db = requireDatabase();
  const listingIds = appeals.filter((a) => a.action.targetType === "listing").map((a) => a.action.targetId);
  const needIds = appeals.filter((a) => a.action.targetType === "need").map((a) => a.action.targetId);
  const [listings, needs, reports, staffCount] = await Promise.all([
    db.listing.findMany({ where: { id: { in: listingIds } }, select: { id: true, title: true } }),
    db.need.findMany({ where: { id: { in: needIds } }, select: { id: true, title: true } }),
    // Never selects reporter_id.
    db.report.findMany({
      where: { closedByActionId: { in: appeals.map((a) => a.actionId) } },
      select: { id: true, closedByActionId: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    countActiveStaff(),
  ]);
  const titles = new Map([...listings, ...needs].map((p) => [p.id, p.title]));
  return appeals.map((a) => {
    const blocked = decideBlock(viewer, { appellantId: a.appellantId, hiddenById: a.action.actorId, activeStaffCount: staffCount });
    const outcome = a.status === "pending" ? null : a.status;
    return {
      id: a.id,
      status: a.status,
      statusLabel: APPEAL_STATUS_LABELS[a.status],
      message: a.message,
      createdAt: a.createdAt.toISOString(),
      decidedAt: a.decidedAt?.toISOString() ?? null,
      decidedReasonLabel: a.decidedBy ? reasonLabelFor(a.decidedBy.action, a.decidedBy.reason) : null,
      decidedBy: a.decidedBy?.actor ?? null,
      target: { type: a.action.targetType as "listing" | "need", id: a.action.targetId, title: titles.get(a.action.targetId) ?? "" },
      owner: a.appellant,
      hide: {
        actionId: a.actionId,
        reasonLabel: reasonLabelFor(a.action.action, a.action.reason),
        note: a.action.note,
        hiddenAt: a.action.createdAt.toISOString(),
        by: a.action.actor,
      },
      reportId: reports.find((r) => r.closedByActionId === a.actionId)?.id ?? null,
      appealableUntil: appealDeadline(a.action.createdAt).toISOString(),
      viewerCan: { decide: outcome === null && blocked === null },
      decideBlockedReason: outcome === null ? blocked : null,
    };
  });
}

const rowInclude = {
  appellant: person,
  action: { include: { actor: person } },
  decidedBy: { include: { actor: person } },
} as const;

export async function listAppeals(viewer: SignedInUser, query: AdminAppealsQuery): Promise<Page<AppealRow>> {
  const db = requireDatabase();
  // Your own post's appeal is not yours to see (the message may be about the staff).
  const where: Prisma.AppealWhereInput = {
    appellantId: { not: viewer.userId },
    status: query.status === "pending" ? "pending" : { not: "pending" },
  };
  const [rows, total] = await db.$transaction([
    db.appeal.findMany({
      where,
      include: rowInclude,
      // Pending: waiting longest first. Decided: newest decision first.
      orderBy: query.status === "pending" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ decidedAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    db.appeal.count({ where }),
  ]);
  return toPage(await toRows(viewer, rows), total, query.page, query.limit);
}

// ---------------------------------------------------------------------------------------
// POST /admin/appeals/:id/decide
// ---------------------------------------------------------------------------------------

function decided(): AppError {
  return new AppError(409, "APPEAL_DECIDED", "This appeal has already been decided. Reload to see the result.");
}

export async function decideAppeal(viewer: SignedInUser, id: string, input: DecideAppealInput): Promise<AppealRow> {
  const db = requireDatabase();
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "NOT_FOUND", "Appeal not found");
  const appeal = await db.appeal.findUnique({ where: { id }, include: rowInclude });
  if (!appeal) throw new AppError(404, "NOT_FOUND", "Appeal not found");

  switch (decideBlock(viewer, { appellantId: appeal.appellantId, hiddenById: appeal.action.actorId, activeStaffCount: await countActiveStaff() })) {
    case "own_post":
      throw new AppError(403, "OWN_CASE", "This is about your own post, so another staff member has to decide");
    case "own_decision":
      throw new AppError(403, "OWN_DECISION", "You made the decision being appealed, so another staff member has to review it");
  }
  if (appeal.status !== "pending") throw decided();

  const targetType = appeal.action.targetType as "listing" | "need";
  const targetId = appeal.action.targetId;
  const hideId = appeal.actionId;
  const overturn = input.outcome === "overturned";
  const action = overturn ? (targetType === "listing" ? "restore_listing" : "restore_need") : "uphold_appeal";

  await db.$transaction(async (tx) => {
    const now = new Date();
    // 1. The audit row, which is what the appeal points to as its decision.
    const audit = await tx.moderationAction.create({
      data: {
        actorId: viewer.userId,
        action,
        targetType,
        targetId,
        reason: input.reason,
        note: input.note,
        details: overturn
          ? { status: targetType === "listing" ? ["archived", "active"] : ["closed", "open"], undoes: hideId, appeal: id }
          : { appeal: id, upholds: hideId },
      },
      select: { id: true },
    });
    // 2. The appeal, only while it is still pending (two staff at once: one wins).
    try {
      await tx.appeal.update({
        where: { id, status: "pending" },
        data: { status: input.outcome, decidedAt: now, decidedByActionId: audit.id },
      });
    } catch (err) {
      if (isRecordNotFound(err)) throw decided();
      throw err;
    }
    // 3. Overturned: the post comes back, only if it is still hidden by THAT action.
    if (overturn) {
      try {
        if (targetType === "listing") {
          await tx.listing.update({
            where: { id: targetId, hiddenByActionId: hideId },
            data: { status: "active", archivedAt: null, hiddenByActionId: null },
          });
        } else {
          await tx.need.update({
            where: { id: targetId, hiddenByActionId: hideId },
            data: { status: "open", closedAt: null, hiddenByActionId: null },
          });
        }
      } catch (err) {
        if (isRecordNotFound(err)) {
          throw new AppError(409, "NOT_HIDDEN", "This post is no longer hidden, so there is nothing to restore");
        }
        throw err;
      }
    }
  }, EXCHANGE_TRANSACTION_OPTIONS);

  const fresh = await db.appeal.findUniqueOrThrow({ where: { id }, include: rowInclude });
  return (await toRows(viewer, [fresh]))[0]!;
}
