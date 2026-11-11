import { reasonLabelFor } from "./moderationRules.js";
import { requireDatabase } from "./profile.service.js";

// For the owner's own listing/need page (and staff): "Hidden by a moderator: <reason label>".
// The reason's LABEL only, never the internal note (it might hint at who reported).
// Its own small file so the listing and need services can use it without importing the
// moderation service (which imports them).

export interface HiddenNotice {
  hiddenReasonLabel: string | null;
  hiddenAt: string;
}

export async function hiddenNoticeFor(actionId: string | null): Promise<HiddenNotice | null> {
  if (!actionId) return null;
  const action = await requireDatabase().moderationAction.findUnique({
    where: { id: actionId },
    select: { action: true, reason: true, createdAt: true },
  });
  if (!action) return null;
  return { hiddenReasonLabel: reasonLabelFor(action.action, action.reason), hiddenAt: action.createdAt.toISOString() };
}
