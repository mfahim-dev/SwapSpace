import { z } from "zod";
import type { Prisma, ReportStatus, ReportTargetType } from "../generated/prisma/client.js";
import type { SignedInUser } from "../lib/auth/types.js";
import type { AdminReportsQuery, ResolveReportInput, RestorePostInput } from "../schemas/moderation.schema.js";
import { toPage, type Page } from "../schemas/pagination.js";
import { AppError } from "../utils/AppError.js";
import { fieldError } from "../utils/validation.js";
import { notifyExchange, type ExchangeNotice } from "./notification.service.js";
import {
  cancelPendingRequestsForListing,
  cancelPendingRequestsForSuspendedUser,
  EXCHANGE_TRANSACTION_OPTIONS,
} from "./exchange.service.js";
import { EXCHANGE_STATUS_LABELS, reasonLabel as exchangeReasonLabel } from "./exchangeRules.js";
import { getListing, type ListingView } from "./listing.service.js";
import {
  MODERATION_ACTION_LABELS,
  reasonLabelFor,
  RESOLVE_RULES,
  resolveBlock,
  type CaseFacts,
  type ModerationActionCode,
} from "./moderationRules.js";
import { getNeed, type NeedView } from "./need.service.js";
import { requireDatabase } from "./profile.service.js";
import { REPORT_REASONS, REPORT_STATUS_LABELS, type ReportReasonCode } from "./reportRules.js";
import { isRecordNotFound } from "./serviceHelpers.js";

// Moderation (M6c, spec: docs/moderation.md §3, §4, §6). Reports are reviewed per TARGET
// ("case"): one listing, need or person with all its reports. Every staff decision writes one
// moderation_actions row in the same transaction as the change. Reporters are never returned.
// Who may do what is decided in moderationRules.ts; this file follows it.

// ---------------------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------------------

interface TargetRef {
  type: ReportTargetType;
  id: string;
}

const refKey = (ref: TargetRef) => `${ref.type}:${ref.id}`;

function refOf(row: { targetType: ReportTargetType; listingId: string | null; needId: string | null; userId: string | null }): TargetRef {
  const id = row.listingId ?? row.needId ?? row.userId;
  if (!id) throw new Error("Report without a target"); // impossible: CHECK reports_one_target
  return { type: row.targetType, id };
}

function reportsOn(ref: TargetRef): Prisma.ReportWhereInput {
  if (ref.type === "listing") return { listingId: ref.id };
  if (ref.type === "need") return { needId: ref.id };
  return { userId: ref.id };
}

// Cases about the viewer or the viewer's own posts are left out of their queue (docs §1: no
// self-judging; the reports' details might even point at who reported them). Written as
// three positive conditions, not NOT(...), because NOT over a NULL column filters rows out.
function notMyCase(viewerId: string): Prisma.ReportWhereInput[] {
  return [
    { targetType: "listing", listing: { is: { ownerId: { not: viewerId } } } },
    { targetType: "need", need: { is: { ownerId: { not: viewerId } } } },
    { targetType: "user", userId: { not: viewerId } },
  ];
}

const personSelect = { select: { id: true, displayName: true, accountStatus: true } } as const;

export interface TargetSummary {
  type: ReportTargetType;
  id: string;
  title: string | null; // the post's title; null for a person
  status: string; // listing active/archived, need open/closed, person active/suspended
  hiddenByModerator: boolean;
  owner: { id: string; displayName: string | null; accountStatus: string }; // for a person: themselves
}

export interface TargetDetail extends TargetSummary {
  description: string | null;
  category: string | null;
  listingType: string | null;
  createdAt: string;
}

async function loadTargets(refs: TargetRef[]): Promise<Map<string, TargetDetail>> {
  const db = requireDatabase();
  const ids = (type: ReportTargetType) => refs.filter((r) => r.type === type).map((r) => r.id);
  const [listings, needs, people] = await Promise.all([
    db.listing.findMany({ where: { id: { in: ids("listing") } }, include: { owner: personSelect, category: { select: { name: true } } } }),
    db.need.findMany({ where: { id: { in: ids("need") } }, include: { owner: personSelect, category: { select: { name: true } } } }),
    db.profile.findMany({ where: { id: { in: ids("user") } }, select: { id: true, displayName: true, accountStatus: true, createdAt: true } }),
  ]);

  const map = new Map<string, TargetDetail>();
  for (const l of listings) {
    map.set(refKey({ type: "listing", id: l.id }), {
      type: "listing",
      id: l.id,
      title: l.title,
      status: l.status,
      hiddenByModerator: l.hiddenByActionId !== null,
      owner: l.owner,
      description: l.description,
      category: l.category.name,
      listingType: l.type,
      createdAt: l.createdAt.toISOString(),
    });
  }
  for (const n of needs) {
    map.set(refKey({ type: "need", id: n.id }), {
      type: "need",
      id: n.id,
      title: n.title,
      status: n.status,
      hiddenByModerator: n.hiddenByActionId !== null,
      owner: n.owner,
      description: n.description,
      category: n.category.name,
      listingType: null,
      createdAt: n.createdAt.toISOString(),
    });
  }
  for (const p of people) {
    map.set(refKey({ type: "user", id: p.id }), {
      type: "user",
      id: p.id,
      title: null,
      status: p.accountStatus,
      hiddenByModerator: false,
      owner: { id: p.id, displayName: p.displayName, accountStatus: p.accountStatus },
      description: null,
      category: null,
      listingType: null,
      createdAt: p.createdAt.toISOString(),
    });
  }
  return map;
}

// Short summary for queue rows (no description).
function toSummary(detail: TargetDetail): TargetSummary {
  const { type, id, title, status, hiddenByModerator, owner } = detail;
  return { type, id, title, status, hiddenByModerator, owner };
}

// Can other students still see it? (Only then is "hide" meaningful.)
function isVisible(target: TargetSummary): boolean {
  return target.type === "listing" ? target.status === "active" : target.type === "need" ? target.status === "open" : false;
}

// ---------------------------------------------------------------------------------------
// GET /admin/reports: the queue, one row per case
// ---------------------------------------------------------------------------------------

export interface ReportCaseRow {
  reportId: string; // open the case with GET /admin/reports/:reportId (the newest report)
  targetType: ReportTargetType;
  target: TargetSummary;
  reportCount: number;
  reasons: { code: string; label: string; count: number }[]; // most common first
  firstReportedAt: string;
  lastReportedAt: string;
}

export async function listReportCases(viewer: SignedInUser, query: AdminReportsQuery): Promise<Page<ReportCaseRow>> {
  const db = requireDatabase();
  const where: Prisma.ReportWhereInput = {
    status: query.status,
    ...(query.targetType ? { targetType: query.targetType } : {}),
    OR: notMyCase(viewer.userId),
  };

  // Grouped in the database; the page is cut in memory (a campus pilot has tens of cases,
  // not thousands). Open cases: the one waiting longest first. Closed: most recent first.
  const groups = await db.report.groupBy({
    by: ["targetType", "listingId", "needId", "userId"],
    where,
    _count: { _all: true },
    _min: { createdAt: true },
    _max: { createdAt: true },
  });
  const sorted = groups
    .map((g) => ({ ref: refOf(g), count: g._count._all, first: g._min.createdAt!, last: g._max.createdAt! }))
    .sort((a, b) =>
      query.status === "open"
        ? a.first.getTime() - b.first.getTime() || refKey(a.ref).localeCompare(refKey(b.ref))
        : b.last.getTime() - a.last.getTime() || refKey(a.ref).localeCompare(refKey(b.ref)),
    );
  const pageGroups = sorted.slice((query.page - 1) * query.limit, query.page * query.limit);
  if (pageGroups.length === 0) return toPage([], sorted.length, query.page, query.limit);

  const refs = pageGroups.map((g) => g.ref);
  const [reports, targets] = await Promise.all([
    db.report.findMany({
      where: { status: query.status, OR: refs.map(reportsOn) },
      select: { id: true, reason: true, createdAt: true, targetType: true, listingId: true, needId: true, userId: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    loadTargets(refs),
  ]);

  const items: ReportCaseRow[] = [];
  for (const group of pageGroups) {
    const key = refKey(group.ref);
    const target = targets.get(key);
    const own = reports.filter((r) => refKey(refOf(r)) === key);
    if (!target || own.length === 0) continue; // can't happen (FKs), but never crash the queue
    const counts = new Map<string, number>();
    for (const r of own) counts.set(r.reason, (counts.get(r.reason) ?? 0) + 1);
    items.push({
      reportId: own[0]!.id,
      targetType: group.ref.type,
      target: toSummary(target),
      reportCount: group.count,
      reasons: [...counts]
        .map(([code, count]) => ({ code, label: REPORT_REASONS[code as ReportReasonCode]?.label ?? code, count }))
        .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)),
      firstReportedAt: group.first.toISOString(),
      lastReportedAt: group.last.toISOString(),
    });
  }
  return toPage(items, sorted.length, query.page, query.limit);
}

// ---------------------------------------------------------------------------------------
// GET /admin/reports/:id: one case
// ---------------------------------------------------------------------------------------

export interface CaseReportView {
  id: string;
  reason: string;
  reasonLabel: string;
  details: string | null;
  status: ReportStatus;
  statusLabel: string;
  exchangeId: string | null;
  createdAt: string;
  closedAt: string | null;
  // Never: reporterId (docs/moderation.md §2, not even for staff).
}

export interface StaffExchangeView {
  id: string;
  status: string;
  statusLabel: string;
  mode: string;
  note: string; // the request note: part of "what happened"
  listing: { id: string; title: string };
  requester: { id: string; displayName: string | null };
  owner: { id: string; displayName: string | null };
  events: {
    id: string;
    type: string;
    actor: { id: string; displayName: string | null };
    reason: string | null;
    reasonLabel: string | null;
    createdAt: string;
  }[];
  createdAt: string;
  // Never: contact details or the meeting plan.
}

export interface HistoryItem {
  id: string;
  action: string;
  actionLabel: string;
  reason: string | null;
  reasonLabel: string | null;
  note: string | null; // internal: staff only
  details: unknown;
  actor: { id: string; displayName: string | null };
  createdAt: string;
}

export interface ReportCaseView {
  reportId: string;
  targetType: ReportTargetType;
  target: TargetDetail;
  status: "open" | "closed"; // open while any report on it is open
  openReportCount: number;
  reports: CaseReportView[]; // oldest first ("Report 1, 2, 3")
  exchanges: StaffExchangeView[];
  history: HistoryItem[]; // newest first
  viewerCan: { dismiss: boolean; hide: boolean; suspend: boolean; restore: boolean };
}

function reportNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "Report not found");
}

function ownCase(): AppError {
  return new AppError(403, "OWN_CASE", "This case is about you or your own post, so another staff member has to handle it");
}

// The report, its case and the target. 404 for a malformed/missing id, 403 for your own case.
async function loadCase(viewer: SignedInUser, reportId: string) {
  if (!z.uuid().safeParse(reportId).success) throw reportNotFound();
  const report = await requireDatabase().report.findUnique({
    where: { id: reportId },
    select: { id: true, targetType: true, listingId: true, needId: true, userId: true },
  });
  if (!report) throw reportNotFound();
  const ref = refOf(report);
  const target = (await loadTargets([ref])).get(refKey(ref));
  if (!target) throw reportNotFound();
  if (target.owner.id === viewer.userId) throw ownCase();
  return { report, ref, target };
}

// The exchanges person reports point to, as staff see them. The first time a staff member
// opens one, that's logged (view_exchange): exchanges are private to their two students.
async function exchangesForStaff(viewer: SignedInUser, ids: string[]): Promise<StaffExchangeView[]> {
  if (ids.length === 0) return [];
  const db = requireDatabase();
  const person = { select: { id: true, displayName: true } } as const;
  const [rows, seen] = await Promise.all([
    db.exchangeRequest.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        status: true,
        mode: true,
        note: true,
        createdAt: true,
        listing: { select: { id: true, title: true } },
        requester: person,
        owner: person,
        events: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, type: true, reason: true, createdAt: true, actor: person },
        },
      },
    }),
    db.moderationAction.findMany({
      where: { actorId: viewer.userId, action: "view_exchange", targetType: "exchange", targetId: { in: ids } },
      select: { targetId: true },
    }),
  ]);
  const already = new Set(seen.map((s) => s.targetId));
  const firstViews = rows.filter((r) => !already.has(r.id));
  if (firstViews.length > 0) {
    await db.moderationAction.createMany({
      data: firstViews.map((r) => ({ actorId: viewer.userId, action: "view_exchange", targetType: "exchange", targetId: r.id })),
    });
  }
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    statusLabel: EXCHANGE_STATUS_LABELS[r.status],
    mode: r.mode,
    note: r.note,
    listing: r.listing,
    requester: r.requester,
    owner: r.owner,
    events: r.events.map((e) => ({
      id: e.id,
      type: e.type,
      actor: e.actor,
      reason: e.reason,
      reasonLabel: exchangeReasonLabel(e.type, e.reason),
      createdAt: e.createdAt.toISOString(),
    })),
    createdAt: r.createdAt.toISOString(),
  }));
}

function caseViewerCan(viewer: SignedInUser, target: TargetDetail, openReports: number): ReportCaseView["viewerCan"] {
  const facts: CaseFacts = { targetType: target.type, ownerId: target.owner.id };
  const may = (action: keyof typeof RESOLVE_RULES) => openReports > 0 && resolveBlock(viewer, facts, action) === null;
  return {
    dismiss: may("dismiss_reports"),
    hide: may("hide_target") && isVisible(target),
    suspend: may("suspend_owner") && target.owner.accountStatus === "active",
    restore: target.hiddenByModerator, // own cases never get this far
  };
}

export async function getReportCase(viewer: SignedInUser, reportId: string): Promise<ReportCaseView> {
  const db = requireDatabase();
  const { report, ref, target } = await loadCase(viewer, reportId);

  const reports = await db.report.findMany({
    where: reportsOn(ref),
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    // An explicit select: reporter_id can't slip out, whatever is added to the table later.
    select: { id: true, reason: true, details: true, status: true, exchangeId: true, createdAt: true, closedAt: true, closedByActionId: true },
  });
  const exchangeIds = [...new Set(reports.flatMap((r) => (r.exchangeId ? [r.exchangeId] : [])))];
  const closingActions = [...new Set(reports.flatMap((r) => (r.closedByActionId ? [r.closedByActionId] : [])))];

  const exchanges = await exchangesForStaff(viewer, exchangeIds); // logs first views, so before history
  const history = await db.moderationAction.findMany({
    where: {
      OR: [
        { targetType: ref.type, targetId: ref.id },
        { id: { in: closingActions } }, // e.g. "suspended the account" closed this listing's reports
        { targetType: "exchange", targetId: { in: exchangeIds } },
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { actor: { select: { id: true, displayName: true } } },
  });

  const openReportCount = reports.filter((r) => r.status === "open").length;
  return {
    reportId: report.id,
    targetType: ref.type,
    target,
    status: openReportCount > 0 ? "open" : "closed",
    openReportCount,
    reports: reports.map((r) => ({
      id: r.id,
      reason: r.reason,
      reasonLabel: REPORT_REASONS[r.reason as ReportReasonCode]?.label ?? r.reason,
      details: r.details,
      status: r.status,
      statusLabel: REPORT_STATUS_LABELS[r.status],
      exchangeId: r.exchangeId,
      createdAt: r.createdAt.toISOString(),
      closedAt: r.closedAt?.toISOString() ?? null,
    })),
    exchanges,
    history: history.map((h) => ({
      id: h.id,
      action: h.action,
      actionLabel: MODERATION_ACTION_LABELS[h.action as ModerationActionCode] ?? h.action,
      reason: h.reason,
      reasonLabel: reasonLabelFor(h.action, h.reason),
      note: h.note,
      details: h.details,
      actor: h.actor,
      createdAt: h.createdAt.toISOString(),
    })),
    viewerCan: caseViewerCan(viewer, target, openReportCount),
  };
}

// ---------------------------------------------------------------------------------------
// POST /admin/reports/:id/resolve
// ---------------------------------------------------------------------------------------

function reportClosed(): AppError {
  return new AppError(409, "REPORT_CLOSED", "This case has already been handled. Reload to see what was done.");
}

function alreadyHidden(target: TargetSummary): AppError {
  return new AppError(
    409,
    "TARGET_ALREADY_HIDDEN",
    `Other students can't see this ${target.type} any more (its owner removed it). Dismiss the reports as "Already removed by its owner", or suspend the account.`,
  );
}

function alreadySuspended(): AppError {
  return new AppError(409, "ALREADY_SUSPENDED", "This account is already suspended.");
}

export async function resolveReportCase(viewer: SignedInUser, reportId: string, input: ResolveReportInput): Promise<ReportCaseView> {
  const db = requireDatabase();
  const { ref, target } = await loadCase(viewer, reportId);

  switch (resolveBlock(viewer, { targetType: ref.type, ownerId: target.owner.id }, input.action, input.reason)) {
    case "own_case":
      throw ownCase();
    case "not_allowed_for_role":
      throw new AppError(403, "FORBIDDEN", "Only an admin can suspend an account");
    case "wrong_target":
      throw fieldError("action", "A person can't be hidden. Suspend the account instead.");
    case "reason_doesnt_fit":
      throw fieldError("reason", `That reason doesn't apply to a ${ref.type}`);
  }

  // Friendly answers for the common cases; the guarded writes below still decide races.
  if (input.action === "hide_target" && !isVisible(target)) throw alreadyHidden(target);
  if (input.action === "suspend_owner" && target.owner.accountStatus !== "active") throw alreadySuspended();

  const rule = RESOLVE_RULES[input.action];
  const action: ModerationActionCode =
    input.action === "dismiss_reports"
      ? "dismiss_reports"
      : input.action === "suspend_owner"
        ? "suspend_account"
        : ref.type === "listing"
          ? "hide_listing"
          : "hide_need";
  const auditTarget: TargetRef = input.action === "suspend_owner" ? { type: "user", id: target.owner.id } : ref;
  const details: Prisma.InputJsonValue | undefined =
    action === "hide_listing"
      ? { status: ["active", "archived"] }
      : action === "hide_need"
        ? { status: ["open", "closed"] }
        : action === "suspend_account"
          ? { accountStatus: ["active", "suspended"], case: { type: ref.type, id: ref.id } }
          : undefined;

  let notices: ExchangeNotice[] = []; // emails for cancelled requests, sent after the commit
  await db.$transaction(async (tx) => {
    const now = new Date();
    // 1. The audit row (its id is what the reports and the hidden post point to).
    const audit = await tx.moderationAction.create({
      data: {
        actorId: viewer.userId,
        action,
        targetType: auditTarget.type,
        targetId: auditTarget.id,
        reason: input.reason,
        note: input.note,
        ...(details ? { details } : {}),
      },
      select: { id: true },
    });
    // 2. Close EVERY open report on the case. None left = another staff member was faster
    //    (their transaction committed first): roll everything back.
    const closed = await tx.report.updateMany({
      where: { ...reportsOn(ref), status: "open" },
      data: { status: rule.reportStatus, closedAt: now, closedByActionId: audit.id },
    });
    if (closed.count === 0) throw reportClosed();

    // 3. The change itself. Each UPDATE repeats the state it expects (race-safe).
    if (action === "hide_listing") {
      try {
        await tx.listing.update({
          where: { id: ref.id, status: "active" },
          data: { status: "archived", archivedAt: now, hiddenByActionId: audit.id },
        });
      } catch (err) {
        if (isRecordNotFound(err)) throw alreadyHidden(target);
        throw err;
      }
      notices = await cancelPendingRequestsForListing(tx, ref.id, target.owner.id, now, "listing_hidden");
    } else if (action === "hide_need") {
      try {
        await tx.need.update({
          where: { id: ref.id, status: "open" },
          data: { status: "closed", closedAt: now, hiddenByActionId: audit.id },
        });
      } catch (err) {
        if (isRecordNotFound(err)) throw alreadyHidden(target);
        throw err;
      }
    } else if (action === "suspend_account") {
      try {
        await tx.profile.update({
          where: { id: target.owner.id, accountStatus: "active" },
          data: { accountStatus: "suspended" },
        });
      } catch (err) {
        if (isRecordNotFound(err)) throw alreadySuspended();
        throw err;
      }
      notices = await cancelPendingRequestsForSuspendedUser(tx, target.owner.id, now);
    }
  }, EXCHANGE_TRANSACTION_OPTIONS);
  notifyExchange(notices);

  return getReportCase(viewer, reportId);
}

// ---------------------------------------------------------------------------------------
// POST /admin/listings/:id/restore, /admin/needs/:id/restore: undo a moderator's hide
// ---------------------------------------------------------------------------------------

function notHidden(kind: "listing" | "need"): AppError {
  return new AppError(409, "NOT_HIDDEN", `Only a ${kind} hidden by a moderator can be restored`);
}

// A restore from the case page also answers a pending appeal of that hide (it would be moot),
// with the restore as its decision.
async function closeAppealOnRestore(tx: Prisma.TransactionClient, hideActionId: string, restoreActionId: string) {
  await tx.appeal.updateMany({
    where: { actionId: hideActionId, status: "pending" },
    data: { status: "overturned", decidedAt: new Date(), decidedByActionId: restoreActionId },
  });
}

export async function restoreListing(viewer: SignedInUser, id: string, input: RestorePostInput): Promise<ListingView> {
  const db = requireDatabase();
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "NOT_FOUND", "Listing not found");
  const row = await db.listing.findUnique({ where: { id }, select: { id: true, ownerId: true, hiddenByActionId: true } });
  if (!row) throw new AppError(404, "NOT_FOUND", "Listing not found");
  if (row.ownerId === viewer.userId) throw ownCase();
  const hiddenBy = row.hiddenByActionId;
  if (!hiddenBy) throw notHidden("listing");

  await db.$transaction(async (tx) => {
    const audit = await tx.moderationAction.create({
      data: {
        actorId: viewer.userId,
        action: "restore_listing",
        targetType: "listing",
        targetId: id,
        reason: input.reason,
        note: input.note,
        details: { status: ["archived", "active"], undoes: hiddenBy },
      },
      select: { id: true },
    });
    await closeAppealOnRestore(tx, hiddenBy, audit.id);
    try {
      // Only if it's still hidden by THAT action (two restores at once: one wins, one gets 409).
      await tx.listing.update({
        where: { id, hiddenByActionId: hiddenBy },
        data: { status: "active", archivedAt: null, hiddenByActionId: null },
      });
    } catch (err) {
      if (isRecordNotFound(err)) throw notHidden("listing");
      throw err;
    }
  }, EXCHANGE_TRANSACTION_OPTIONS);
  return getListing(viewer, id);
}

export async function restoreNeed(viewer: SignedInUser, id: string, input: RestorePostInput): Promise<NeedView> {
  const db = requireDatabase();
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "NOT_FOUND", "Need not found");
  const row = await db.need.findUnique({ where: { id }, select: { id: true, ownerId: true, hiddenByActionId: true } });
  if (!row) throw new AppError(404, "NOT_FOUND", "Need not found");
  if (row.ownerId === viewer.userId) throw ownCase();
  const hiddenBy = row.hiddenByActionId;
  if (!hiddenBy) throw notHidden("need");

  await db.$transaction(async (tx) => {
    const audit = await tx.moderationAction.create({
      data: {
        actorId: viewer.userId,
        action: "restore_need",
        targetType: "need",
        targetId: id,
        reason: input.reason,
        note: input.note,
        details: { status: ["closed", "open"], undoes: hiddenBy },
      },
      select: { id: true },
    });
    await closeAppealOnRestore(tx, hiddenBy, audit.id);
    try {
      await tx.need.update({
        where: { id, hiddenByActionId: hiddenBy },
        data: { status: "open", closedAt: null, hiddenByActionId: null },
      });
    } catch (err) {
      if (isRecordNotFound(err)) throw notHidden("need");
      throw err;
    }
  }, EXCHANGE_TRANSACTION_OPTIONS);
  return getNeed(viewer, id);
}
