import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_response_cache.dart';
import '../../core/utils/availability_chips.dart';
import 'listing_meta_model.dart';

/// Fetches live campus categories and listing rules from SwapSpace's Express
/// Web Service (`GET /api/v1/categories` and `GET /api/v1/listing-options`),
/// caching successful responses in [SharedPreferences] for offline resilience.
class ListingMetaRepository {
  const ListingMetaRepository(this._client, {ApiResponseCache? cache})
      : _cache = cache;

  final ApiClient _client;
  final ApiResponseCache? _cache;

  static const _cacheKey = 'listing_meta';

  Future<ListingMetaBundle> fetchListingMeta() async {
    try {
      final results = await Future.wait<dynamic>([
        _client.request('/api/v1/categories'),
        _client.request('/api/v1/listing-options'),
      ]);

      final catMap = results[0] as Map<String, dynamic>;
      final optMap = results[1] as Map<String, dynamic>;

      await _cache?.writeJson(_cacheKey, {
        'categories': catMap,
        'options': optMap,
      });

      return _parse(catMap, optMap, fromLiveApi: true);
    } catch (_) {
      final cached = _cache?.readJson(_cacheKey);
      if (cached != null &&
          cached['categories'] is Map<String, dynamic> &&
          cached['options'] is Map<String, dynamic>) {
        return _parse(
          cached['categories'] as Map<String, dynamic>,
          cached['options'] as Map<String, dynamic>,
          fromLiveApi: false,
        );
      }
      return ListingMetaBundle.fallback;
    }
  }

  ListingMetaBundle _parse(
    Map<String, dynamic> catMap,
    Map<String, dynamic> optMap, {
    required bool fromLiveApi,
  }) {
    final categories = (catMap['items'] as List<dynamic>? ?? const [])
        .map((e) => CategoryOption.fromJson(e as Map<String, dynamic>))
        .where((c) => c.slug.isNotEmpty && c.name.isNotEmpty)
        .toList(growable: false);

    final types = (optMap['types'] as List<dynamic>? ?? const [])
        .map((e) => ListingTypeOption.fromJson(e as Map<String, dynamic>))
        .where((t) => t.value.isNotEmpty)
        .toList(growable: false);

    final modes = (optMap['exchangeModes'] as List<dynamic>? ?? const [])
        .map((e) => LabelledOption.fromJson(e as Map<String, dynamic>))
        .where((m) => m.value.isNotEmpty)
        .toList(growable: false);

    final conditions = (optMap['conditions'] as List<dynamic>? ?? const [])
        .map((e) => LabelledOption.fromJson(e as Map<String, dynamic>))
        .where((c) => c.value.isNotEmpty)
        .toList(growable: false);

    final availability = (optMap['availability'] as List<dynamic>? ?? const [])
        .map((e) {
          final map = e as Map<String, dynamic>;
          return AvailabilitySlotOption(
            value: map['value'] as String? ?? '',
            day: map['day'] as String? ?? '',
            part: map['part'] as String? ?? '',
            label: map['label'] as String? ?? '',
          );
        })
        .where((s) => s.value.isNotEmpty)
        .toList(growable: false);

    final days = (optMap['availabilityDays'] as List<dynamic>? ?? const [])
        .map((e) => AvailabilityDayOption.fromJson(e as Map<String, dynamic>))
        .where((d) => d.value.isNotEmpty)
        .toList(growable: false);

    final parts = (optMap['availabilityParts'] as List<dynamic>? ?? const [])
        .map((e) => LabelledOption.fromJson(e as Map<String, dynamic>))
        .where((p) => p.value.isNotEmpty)
        .toList(growable: false);

    final sorts = (optMap['sorts'] as List<dynamic>? ?? const [])
        .map((e) => LabelledOption.fromJson(e as Map<String, dynamic>))
        .where((s) => s.value.isNotEmpty)
        .toList(growable: false);

    final limitsMap = optMap['limits'] is Map<String, dynamic>
        ? optMap['limits'] as Map<String, dynamic>
        : const <String, dynamic>{};

    final fb = ListingMetaBundle.fallback;
    return ListingMetaBundle(
      categories: categories.isNotEmpty ? categories : fb.categories,
      types: types.isNotEmpty ? types : fb.types,
      exchangeModes: modes.isNotEmpty ? modes : fb.exchangeModes,
      conditions: conditions.isNotEmpty ? conditions : fb.conditions,
      availability: availability.isNotEmpty ? availability : fb.availability,
      availabilityDays: days.isNotEmpty ? days : fb.availabilityDays,
      availabilityParts: parts.isNotEmpty ? parts : fb.availabilityParts,
      limits: ListingLimits.fromJson(limitsMap),
      sorts: sorts.isNotEmpty ? sorts : fb.sorts,
      fromLiveApi: fromLiveApi,
    );
  }
}

final listingMetaRepositoryProvider = Provider<ListingMetaRepository>((ref) {
  return ListingMetaRepository(
    ref.watch(apiClientProvider),
    cache: ref.watch(apiResponseCacheProvider),
  );
});

final listingMetaProvider = FutureProvider<ListingMetaBundle>((ref) {
  return ref.watch(listingMetaRepositoryProvider).fetchListingMeta();
});
