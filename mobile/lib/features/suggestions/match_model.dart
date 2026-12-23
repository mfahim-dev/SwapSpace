import '../listings/listing_model.dart';
import '../needs/need_model.dart';

/// Stable Firestore document ID for a dismissed (need, listing) pair at
/// `users/{uid}/dismissedSuggestions/{key}`.
String suggestionDismissalKey(String needId, String listingId) =>
    '${needId}__$listingId';

/// One explainable reason a listing matches a student's need.
/// Points are used strictly for sorting (never displayed as a percentage).
final class MatchSignal {
  const MatchSignal({
    required this.code,
    required this.label,
    required this.detail,
    required this.points,
  });

  final String code; // category | type | mode | availability | recency | campus
  final String label;
  final String detail;
  final int points;
}

/// Verified two-way match proof (`docs/matching.md` §4).
final class MutualMatchInfo {
  const MutualMatchInfo({
    required this.theirNeedId,
    required this.theirNeedTitle,
    required this.yourListingId,
    required this.yourListingTitle,
    required this.detail,
  });

  final String theirNeedId;
  final String theirNeedTitle;
  final String yourListingId;
  final String yourListingTitle;
  final String detail;
}

/// A deterministic, explainable suggestion connecting one of the viewer's open
/// needs to another student's active listing.
final class SuggestionItem {
  const SuggestionItem({
    required this.need,
    required this.listing,
    required this.score,
    required this.signals,
    required this.reasonSentence,
    this.mutual,
  });

  final Need need;
  final Listing listing;
  final int score;
  final List<MatchSignal> signals;
  final String reasonSentence;
  final MutualMatchInfo? mutual;

  bool get isMutual => mutual != null;

  String get dismissalKey => suggestionDismissalKey(need.id, listing.id);
}
