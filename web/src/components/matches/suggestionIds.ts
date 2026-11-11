import type { Match } from '../../api/matches'

// The DOM id of a suggestion card's title link, so focus can return to it after Undo.
export const suggestionTitleId = (match: Match) => `suggestion-${match.need.id}-${match.listing.id}`
