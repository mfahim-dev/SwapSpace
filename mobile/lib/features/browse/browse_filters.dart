import '../listings/listing_model.dart';
import '../needs/need_model.dart';

/// Filter & sort state shared across Browse Listings and Browse Needs
/// (mirrors `web/src/lib/browseParams.ts`).
final class BrowseFilters {
  const BrowseFilters({
    this.query = '',
    this.categorySlug,
    this.types = const {},
    this.modes = const {},
    this.availability = const {},
    this.sort = 'newest',
  });

  final String query;
  final String? categorySlug;
  final Set<String> types;
  final Set<String> modes;
  final Set<String> availability;
  final String sort;

  int get activeFilterCount {
    var count = 0;
    if (categorySlug != null && categorySlug!.isNotEmpty) count += 1;
    if (types.isNotEmpty) count += 1;
    if (modes.isNotEmpty) count += 1;
    if (availability.isNotEmpty) count += 1;
    return count;
  }

  bool get hasAny => activeFilterCount > 0 || query.trim().isNotEmpty;

  BrowseFilters copyWith({
    String? query,
    String? categorySlug,
    bool clearCategory = false,
    Set<String>? types,
    Set<String>? modes,
    Set<String>? availability,
    String? sort,
  }) {
    return BrowseFilters(
      query: query ?? this.query,
      categorySlug: clearCategory ? null : (categorySlug ?? this.categorySlug),
      types: types ?? this.types,
      modes: modes ?? this.modes,
      availability: availability ?? this.availability,
      sort: sort ?? this.sort,
    );
  }

  static const empty = BrowseFilters();
}

List<String> _searchWords(String query) {
  return query
      .trim()
      .toLowerCase()
      .split(RegExp(r'\s+'))
      .where((w) => w.isNotEmpty)
      .take(6)
      .toList(growable: false);
}

bool _matchesWords(String title, String description, List<String> words) {
  if (words.isEmpty) return true;
  final hay = '${title.toLowerCase()} ${description.toLowerCase()}';
  return words.every(hay.contains);
}

List<Listing> filterAndSortListings(
  List<Listing> source,
  BrowseFilters filters,
) {
  final words = _searchWords(filters.query);
  final filtered = source.where((item) {
    if (!item.isActive) return false;
    if (!_matchesWords(item.title, item.description, words)) return false;
    if (filters.categorySlug != null &&
        filters.categorySlug!.isNotEmpty &&
        item.categorySlug != filters.categorySlug) {
      return false;
    }
    if (filters.types.isNotEmpty && !filters.types.contains(item.type)) {
      return false;
    }
    if (filters.modes.isNotEmpty &&
        !item.exchangeModes.any(filters.modes.contains)) {
      return false;
    }
    if (filters.availability.isNotEmpty &&
        !item.availability.any(filters.availability.contains)) {
      return false;
    }
    return true;
  }).toList();

  filtered.sort((a, b) => switch (filters.sort) {
        'oldest' => a.createdAt.compareTo(b.createdAt),
        'title' => a.title.toLowerCase().compareTo(b.title.toLowerCase()),
        _ => b.createdAt.compareTo(a.createdAt),
      });
  return filtered;
}

List<Need> filterAndSortNeeds(
  List<Need> source,
  BrowseFilters filters,
) {
  final words = _searchWords(filters.query);
  final filtered = source.where((item) {
    if (!item.isOpen) return false;
    if (!_matchesWords(item.title, item.description, words)) return false;
    if (filters.categorySlug != null &&
        filters.categorySlug!.isNotEmpty &&
        item.categorySlug != filters.categorySlug) {
      return false;
    }
    if (filters.types.isNotEmpty &&
        !item.desiredTypes.any(filters.types.contains)) {
      return false;
    }
    if (filters.modes.isNotEmpty &&
        !item.acceptableModes.any(filters.modes.contains)) {
      return false;
    }
    if (filters.availability.isNotEmpty &&
        !item.availability.any(filters.availability.contains)) {
      return false;
    }
    return true;
  }).toList();

  filtered.sort((a, b) => switch (filters.sort) {
        'oldest' => a.createdAt.compareTo(b.createdAt),
        'title' => a.title.toLowerCase().compareTo(b.title.toLowerCase()),
        _ => b.createdAt.compareTo(a.createdAt),
      });
  return filtered;
}
