import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/features/browse/browse_filters.dart';
import 'package:swapspace_mobile/features/listings/listing_model.dart';
import 'package:swapspace_mobile/features/needs/need_model.dart';

void main() {
  final listings = [
    Listing(
      id: 'l1',
      ownerId: 'u1',
      ownerName: 'Ali R.',
      type: 'physical_resource',
      categorySlug: 'engineering',
      categoryName: 'Electrical & Electronics',
      title: 'Arduino Uno lab kit',
      description: 'Complete kit with breadboard and jumper wires',
      exchangeModes: const ['lend', 'swap'],
      condition: 'good',
      availability: const ['mon_morning'],
      createdAt: DateTime.utc(2026, 12, 10),
      updatedAt: DateTime.utc(2026, 12, 10),
    ),
    Listing(
      id: 'l2',
      ownerId: 'u2',
      ownerName: 'Sara K.',
      type: 'skill',
      categorySlug: 'computer-science',
      categoryName: 'Computer Science & Programming',
      title: 'Python & SQL tutoring',
      description: 'Happy to help before database midterms',
      exchangeModes: const ['free_help'],
      availability: const ['sat_evening'],
      createdAt: DateTime.utc(2026, 12, 15),
      updatedAt: DateTime.utc(2026, 12, 15),
    ),
    Listing(
      id: 'l3',
      ownerId: 'u2',
      ownerName: 'Sara K.',
      type: 'skill',
      categorySlug: 'computer-science',
      categoryName: 'Computer Science & Programming',
      title: 'Archived old listing',
      description: 'Should not appear in Browse',
      exchangeModes: const ['free_help'],
      status: 'archived',
      createdAt: DateTime.utc(2026, 12, 18),
      updatedAt: DateTime.utc(2026, 12, 18),
    ),
  ];

  test('filters out archived listings and sorts newest/oldest/title', () {
    final newest = filterAndSortListings(listings, BrowseFilters.empty);
    expect(newest.map((e) => e.id), ['l2', 'l1']);

    final oldest = filterAndSortListings(
      listings,
      const BrowseFilters(sort: 'oldest'),
    );
    expect(oldest.map((e) => e.id), ['l1', 'l2']);

    final byTitle = filterAndSortListings(
      listings,
      const BrowseFilters(sort: 'title'),
    );
    expect(byTitle.map((e) => e.id), ['l1', 'l2']);
  });

  test('combines multi-word search, category, type, mode, and availability', () {
    final bySearch = filterAndSortListings(
      listings,
      const BrowseFilters(query: 'arduino breadboard'),
    );
    expect(bySearch.map((e) => e.id), ['l1']);

    final byMode = filterAndSortListings(
      listings,
      const BrowseFilters(
        categorySlug: 'computer-science',
        types: {'skill'},
        modes: {'free_help'},
        availability: {'sat_evening'},
      ),
    );
    expect(byMode.map((e) => e.id), ['l2']);
  });

  test('filters open needs cleanly', () {
    final needs = [
      Need(
        id: 'n1',
        ownerId: 'u1',
        ownerName: 'Ali R.',
        categorySlug: 'computer-science',
        categoryName: 'Computer Science & Programming',
        title: 'Need DBMS notes',
        description: 'Looking for clear ER diagram notes',
        desiredTypes: const ['digital_resource'],
        acceptableModes: const ['give_away'],
        createdAt: DateTime.utc(2026, 12, 12),
        updatedAt: DateTime.utc(2026, 12, 12),
      ),
      Need(
        id: 'n2',
        ownerId: 'u1',
        ownerName: 'Ali R.',
        categorySlug: 'computer-science',
        categoryName: 'Computer Science & Programming',
        title: 'Closed need',
        description: 'Already resolved',
        desiredTypes: const ['digital_resource'],
        acceptableModes: const ['give_away'],
        status: 'closed',
        createdAt: DateTime.utc(2026, 12, 14),
        updatedAt: DateTime.utc(2026, 12, 14),
      ),
    ];

    final open = filterAndSortNeeds(needs, const BrowseFilters(query: 'dbms'));
    expect(open.map((n) => n.id), ['n1']);
  });
}
