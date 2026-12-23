import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/features/listings/listing_model.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_model.dart';
import 'package:swapspace_mobile/features/needs/need_model.dart';
import 'package:swapspace_mobile/features/suggestions/match_model.dart';
import 'package:swapspace_mobile/features/suggestions/match_rules.dart';

void main() {
  final meta = ListingMetaBundle.fallback;
  final now = DateTime.utc(2026, 12, 23, 12, 0);
  final yesterday = now.subtract(const Duration(days: 1, hours: 1));

  Need makeNeed({
    String id = 'n-1',
    String ownerId = 'u-sara',
    String ownerName = 'Sara K.',
    String? ownerCampus = 'Dhamtour',
    String categorySlug = 'databases',
    String categoryName = 'Databases',
    String title = 'Database tutoring',
    List<String> desiredTypes = const ['skill'],
    List<String> acceptableModes = const ['skill_exchange'],
    List<String> availability = const ['tue_morning'],
    String status = 'open',
  }) {
    return Need(
      id: id,
      ownerId: ownerId,
      ownerName: ownerName,
      ownerCampus: ownerCampus,
      categorySlug: categorySlug,
      categoryName: categoryName,
      title: title,
      description: 'Need help with SQL joins before quiz.',
      desiredTypes: desiredTypes,
      acceptableModes: acceptableModes,
      availability: availability,
      status: status,
      createdAt: yesterday,
      updatedAt: yesterday,
    );
  }

  Listing makeListing({
    String id = 'l-1',
    String ownerId = 'u-ali',
    String ownerName = 'Ali R.',
    String? ownerCampus = 'Dhamtour',
    String type = 'skill',
    String categorySlug = 'databases',
    String categoryName = 'Databases',
    String title = 'SQL help',
    List<String> exchangeModes = const ['skill_exchange', 'free_help'],
    List<String> availability = const ['tue_morning'],
    String status = 'active',
    DateTime? updatedAt,
  }) {
    final t = updatedAt ?? yesterday;
    return Listing(
      id: id,
      ownerId: ownerId,
      ownerName: ownerName,
      ownerCampus: ownerCampus,
      type: type,
      categorySlug: categorySlug,
      categoryName: categoryName,
      title: title,
      description: 'Happy to tutor SQL joins and normalization.',
      exchangeModes: exchangeModes,
      availability: availability,
      status: status,
      createdAt: t,
      updatedAt: t,
    );
  }

  group('scoreSuggestion (docs/matching.md worked example)', () {
    test('scores 99 when all 6 signals match and listing updated yesterday', () {
      final result = scoreSuggestion(
        need: makeNeed(),
        listing: makeListing(),
        meta: meta,
        viewerCampusName: 'Dhamtour',
        now: now,
      );

      expect(result, isNotNull);
      expect(result!.score, 99); // 40 + 20 + 15 + 10 + 9 + 5
      expect(
        result.signals.map((s) => s.code).toList(),
        ['category', 'type', 'mode', 'availability', 'recency', 'campus'],
      );
      expect(result.reasonSentence, 'Matches your need for “Database tutoring”');
    });

    test('enforces all hard exclusion rules', () {
      final need = makeNeed();
      final listing = makeListing();

      // Own listing
      expect(
        scoreSuggestion(
          need: need,
          listing: makeListing(ownerId: 'u-sara'),
          meta: meta,
          now: now,
        ),
        isNull,
      );

      // Different category
      expect(
        scoreSuggestion(
          need: need,
          listing: makeListing(categorySlug: 'calculus'),
          meta: meta,
          now: now,
        ),
        isNull,
      );

      // No overlapping exchange mode
      expect(
        scoreSuggestion(
          need: need,
          listing: makeListing(exchangeModes: const ['lend']),
          meta: meta,
          now: now,
        ),
        isNull,
      );

      // Already has open exchange request
      expect(
        scoreSuggestion(
          need: need,
          listing: listing,
          meta: meta,
          openRequestedListingIds: const {'l-1'},
          now: now,
        ),
        isNull,
      );

      // Dismissed for this specific need
      expect(
        scoreSuggestion(
          need: need,
          listing: listing,
          meta: meta,
          dismissedKeys: {suggestionDismissalKey('n-1', 'l-1')},
          now: now,
        ),
        isNull,
      );

      // Dismissed for another need does NOT hide it for n-1
      expect(
        scoreSuggestion(
          need: need,
          listing: listing,
          meta: meta,
          dismissedKeys: {suggestionDismissalKey('n-other', 'l-1')},
          now: now,
        ),
        isNotNull,
      );
    });
  });

  group('findMutualMatch', () {
    test('detects verified two-way match without altering score', () {
      final myCalcListing = makeListing(
        id: 'l-calc',
        ownerId: 'u-sara',
        ownerName: 'Sara K.',
        type: 'physical_resource',
        categorySlug: 'calculators',
        categoryName: 'Calculators',
        title: 'Casio fx-991',
        exchangeModes: const ['lend'],
      );
      final aliCalcNeed = makeNeed(
        id: 'n-ali-calc',
        ownerId: 'u-ali',
        ownerName: 'Ali R.',
        categorySlug: 'calculators',
        categoryName: 'Calculators',
        title: 'Calculator for the exam',
        desiredTypes: const ['physical_resource'],
        acceptableModes: const ['lend', 'swap'],
      );

      final result = scoreSuggestion(
        need: makeNeed(),
        listing: makeListing(),
        meta: meta,
        viewerCampusName: 'Dhamtour',
        myActiveListings: [myCalcListing],
        allOpenNeeds: [aliCalcNeed],
        now: now,
      );

      expect(result, isNotNull);
      expect(result!.isMutual, isTrue);
      expect(result.score, 99);
      expect(
        result.mutual!.detail,
        'Your “Casio fx-991” fits Ali R.’s need “Calculator for the exam”',
      );
    });
  });
}
