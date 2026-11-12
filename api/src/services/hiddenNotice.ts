import { appealDeadline, APPEAL_STATUS_LABELS, withinAppealWindow } from "./appealRules.js";
import { reasonLabelFor } from "./moderationRules.js";
import { requireDatabase } from "./profile.service.js";

// For the owner's own listing/need page (and staff): "Hidden by a moderator: <reason label>".
// The reason's LABEL only, never the internal note (it might hint at who reported).
// Its own small file so the listing and need services can use it without importing the
// moderation service (which imports them).

export interface AppealNotice {
  status: "pending" | "upheld" | "overturned";
  statusLabel: string;
  message: string;
  createdAt: string;
  decidedAt: string | null;
  decidedReasonLabel: string | null; // the reason label only, never the staff note
}

export interface HiddenNotice {
  actionId: string; // what POST /appeals refers to
  hiddenReasonLabel: string | null;
  hiddenAt: string;
  appealableUntil: string; // one appeal per hide, within the window (appealRules)
  appeal: AppealNotice | null;
}

export async function hiddenNoticeFor(actionId: string | null): Promise<HiddenNotice | null> {
  if (!actionId) return null;
  const action = await requireDatabase().moderationAction.findUnique({
    where: { id: actionId },
    select: {
      action: true,
      reason: true,
      createdAt: true,
      appealAgainst: {
        select: {
          status: true,
          message: true,
          createdAt: true,
          decidedAt: true,
          decidedBy: { select: { action: true, reason: true } },
        },
      },
    },
  });
  if (!action) return null;
  const appeal = action.appealAgainst;
  return {
    actionId,
    hiddenReasonLabel: reasonLabelFor(action.action, action.reason),
    hiddenAt: action.createdAt.toISOString(),
    appealableUntil: appealDeadline(action.createdAt).toISOString(),
    appeal: appeal
      ? {
          status: appeal.status,
          statusLabel: APPEAL_STATUS_LABELS[appeal.status],
          message: appeal.message,
          createdAt: appeal.createdAt.toISOString(),
          decidedAt: appeal.decidedAt?.toISOString() ?? null,
          decidedReasonLabel: appeal.decidedBy ? reasonLabelFor(appeal.decidedBy.action, appeal.decidedBy.reason) : null,
        }
      : null,
  };
}

// Can the owner still ask for a review of this hide?
export function canAppeal(notice: HiddenNotice | null, now = new Date()): boolean {
  return notice !== null && notice.appeal === null && withinAppealWindow(new Date(notice.hiddenAt), now);
}
