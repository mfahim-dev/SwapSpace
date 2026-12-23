import '../../core/utils/campus_time.dart';
import '../listings/listing_model.dart';
import '../meta/listing_meta_model.dart';
import '../needs/need_model.dart';
import 'match_model.dart';

/// Pure deterministic matching engine porting `docs/matching.md` §2–§4 & §6.
///
/// Hard rules (must all pass or null is returned):
/// - Need is open and listing is active
/// - Not the viewer's own listing
/// - Same category (`categorySlug`)
/// - At least one shared exchange mode (`listing.exchangeModes` ∩ `need.acceptableModes`)
/// - No open exchange request from the viewer on that listing
/// - Not dismissed by the viewer for this specific need
SuggestionItem? scoreSuggestion({
  required Need need,
  required Listing listing,
  required ListingMetaBundle meta,
  String? viewerCampusName,
  Set<String> openRequestedListingIds = const {},
  Set<String> dismissedKeys = const {},
  List<Listing> myActiveListings = const [],
  List<Need> allOpenNeeds = const [],
  DateTime? now,
}) {
  if (!need.isOpen || !listing.isActive) return null;
  if (listing.ownerId == need.ownerId) return null;
  if (listing.categorySlug != need.categorySlug) return null;
  if (openRequestedListingIds.contains(listing.id)) return null;

  final key = suggestionDismissalKey(need.id, listing.id);
  if (dismissedKeys.contains(key)) return null;

  final sharedModes = listing.exchangeModes
      .where((m) => need.acceptableModes.contains(m))
      .toList(growable: false);
  if (sharedModes.isEmpty) return null;

  final signals = <MatchSignal>[];
  var score = 0;

  // 1. Category (40 pts — always present since it is a hard rule)
  signals.add(
    MatchSignal(
      code: 'category',
      label: 'Same category',
      detail: 'Both are in ${listing.categoryName}',
      points: 40,
    ),
  );
  score += 40;

  // 2. Type fits (20 pts)
  if (need.desiredTypes.contains(listing.type)) {
    final typeLabel = meta.labelForType(listing.type).toLowerCase();
    signals.add(
      MatchSignal(
        code: 'type',
        label: 'Type fits',
        detail: 'You asked for $typeLabel, and this is $typeLabel',
        points: 20,
      ),
    );
    score += 20;
  }

  // 3. Exchange mode fits (15 pts — always present since it is a hard rule)
  final modeLabels = sharedModes
      .map((m) => meta.labelForMode(m).toLowerCase())
      .join(' or ');
  signals.add(
    MatchSignal(
      code: 'mode',
      label: 'Exchange mode fits',
      detail: 'Offered as $modeLabels, which you accept',
      points: 15,
    ),
  );
  score += 15;

  // 4. Shared availability (10 pts flat bonus if at least one slot overlaps)
  if (need.availability.isNotEmpty && listing.availability.isNotEmpty) {
    final needSlots = need.availability.toSet();
    final overlap = listing.availability
        .where(needSlots.contains)
        .toList(growable: false);
    if (overlap.isNotEmpty) {
      final described = meta.describeAvailability(overlap.take(3).toList());
      signals.add(
        MatchSignal(
          code: 'availability',
          label: 'Free at the same times',
          detail: 'You’re both free ${described.join('; ')}',
          points: 10,
        ),
      );
      score += 10;
    }
  }

  // 5. Recency (10 - full days since updatedAt, min 0)
  final refNow = (now ?? DateTime.now()).toUtc();
  final ageDays = refNow.difference(listing.updatedAt.toUtc()).inDays;
  final recencyPoints = ageDays < 0 ? 10 : (10 - ageDays).clamp(0, 10);
  if (recencyPoints > 0) {
    signals.add(
      MatchSignal(
        code: 'recency',
        label: 'Recently updated',
        detail: 'Updated ${relativeDay(listing.updatedAt, now: refNow).toLowerCase()}',
        points: recencyPoints,
      ),
    );
    score += recencyPoints;
  }

  // 6. Same campus (5 pts if both campuses are known and match)
  final myCampus = (viewerCampusName ?? need.ownerCampus)?.trim();
  final theirCampus = listing.ownerCampus?.trim();
  if (myCampus != null &&
      myCampus.isNotEmpty &&
      theirCampus != null &&
      theirCampus.isNotEmpty &&
      myCampus.toLowerCase() == theirCampus.toLowerCase()) {
    signals.add(
      MatchSignal(
        code: 'campus',
        label: 'Same campus',
        detail: 'You’re both at $theirCampus',
        points: 5,
      ),
    );
    score += 5;
  }

  // Verified mutual match (label only, never changes score order)
  final mutual = findMutualMatch(
    otherOwnerId: listing.ownerId,
    otherOwnerName: listing.ownerName,
    myActiveListings: myActiveListings,
    allOpenNeeds: allOpenNeeds,
  );

  return SuggestionItem(
    need: need,
    listing: listing,
    score: score,
    signals: List.unmodifiable(signals),
    reasonSentence: 'Matches your need for “${need.title}”',
    mutual: mutual,
  );
}

/// Checks whether one of [myActiveListings] fits one of [otherOwnerId]'s open
/// needs by the same hard rules (same category + at least one shared mode).
/// When multiple pairs fit, picks their newest need and your most recently
/// updated fitting listing (`docs/matching.md` §4).
MutualMatchInfo? findMutualMatch({
  required String otherOwnerId,
  required String otherOwnerName,
  required List<Listing> myActiveListings,
  required List<Need> allOpenNeeds,
}) {
  if (myActiveListings.isEmpty || allOpenNeeds.isEmpty) return null;

  final theirNeeds = allOpenNeeds
      .where((n) => n.isOpen && n.ownerId == otherOwnerId)
      .toList(growable: false);
  if (theirNeeds.isEmpty) return null;

  theirNeeds.sort((a, b) => b.createdAt.compareTo(a.createdAt));

  final activeMine = myActiveListings
      .where((l) => l.isActive)
      .toList(growable: false);
  activeMine.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));

  for (final theirNeed in theirNeeds) {
    for (final myListing in activeMine) {
      if (myListing.categorySlug != theirNeed.categorySlug) continue;
      final modeOverlap = myListing.exchangeModes.any(
        (m) => theirNeed.acceptableModes.contains(m),
      );
      if (modeOverlap) {
        return MutualMatchInfo(
          theirNeedId: theirNeed.id,
          theirNeedTitle: theirNeed.title,
          yourListingId: myListing.id,
          yourListingTitle: myListing.title,
          detail:
              'Your “${myListing.title}” fits $otherOwnerName’s need “${theirNeed.title}”',
        );
      }
    }
  }
  return null;
}

/// Computes and deterministically sorts all suggestions for [myOpenNeeds]
/// against [activeListings].
///
/// Sort order (`docs/matching.md` §6):
/// score desc → listing.updatedAt desc → listing.id asc → need.id asc.
List<SuggestionItem> buildSuggestions({
  required List<Need> myOpenNeeds,
  required List<Listing> activeListings,
  required ListingMetaBundle meta,
  String? viewerCampusName,
  Set<String> openRequestedListingIds = const {},
  Set<String> dismissedKeys = const {},
  List<Listing> myActiveListings = const [],
  List<Need> allOpenNeeds = const [],
  DateTime? now,
}) {
  final results = <SuggestionItem>[];
  for (final need in myOpenNeeds) {
    if (!need.isOpen) continue;
    for (final listing in activeListings) {
      final match = scoreSuggestion(
        need: need,
        listing: listing,
        meta: meta,
        viewerCampusName: viewerCampusName,
        openRequestedListingIds: openRequestedListingIds,
        dismissedKeys: dismissedKeys,
        myActiveListings: myActiveListings,
        allOpenNeeds: allOpenNeeds,
        now: now,
      );
      if (match != null) results.add(match);
    }
  }

  results.sort((a, b) {
    final byScore = b.score.compareTo(a.score);
    if (byScore != 0) return byScore;
    final byUpdated = b.listing.updatedAt.compareTo(a.listing.updatedAt);
    if (byUpdated != 0) return byUpdated;
    final byListingId = a.listing.id.compareTo(b.listing.id);
    if (byListingId != 0) return byListingId;
    return a.need.id.compareTo(b.need.id);
  });

  return List.unmodifiable(results);
}
