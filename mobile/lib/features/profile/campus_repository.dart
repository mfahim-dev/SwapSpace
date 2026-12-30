import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_response_cache.dart';
import 'campus_model.dart';

/// Fetches live campus and profile dropdown metadata from SwapSpace's Express
/// Web Service (`/api/v1/campuses` and `/api/v1/profile-options`), caching the
/// last live response in [SharedPreferences] for offline resilience.
class CampusRepository {
  const CampusRepository(this._client, {ApiResponseCache? cache})
      : _cache = cache;

  final ApiClient _client;
  final ApiResponseCache? _cache;

  static const _cacheKey = 'profile_meta';

  Future<ProfileMetaBundle> fetchProfileMeta() async {
    try {
      final results = await Future.wait<dynamic>([
        _client.request('/api/v1/campuses'),
        _client.request('/api/v1/profile-options'),
      ]);

      final campusMap = results[0] as Map<String, dynamic>;
      final optionsMap = results[1] as Map<String, dynamic>;

      await _cache?.writeJson(_cacheKey, {
        'campuses': campusMap,
        'options': optionsMap,
      });

      return _parse(campusMap, optionsMap, fromLiveApi: true);
    } catch (_) {
      final cached = _cache?.readJson(_cacheKey);
      if (cached != null &&
          cached['campuses'] is Map<String, dynamic> &&
          cached['options'] is Map<String, dynamic>) {
        return _parse(
          cached['campuses'] as Map<String, dynamic>,
          cached['options'] as Map<String, dynamic>,
          fromLiveApi: false,
        );
      }
      return ProfileMetaBundle.fallback;
    }
  }

  ProfileMetaBundle _parse(
    Map<String, dynamic> campusMap,
    Map<String, dynamic> optionsMap, {
    required bool fromLiveApi,
  }) {
    final campuses = (campusMap['items'] as List<dynamic>? ?? const [])
        .map((e) => CampusOption.fromJson(e as Map<String, dynamic>))
        .where((c) => c.id.isNotEmpty && c.name.isNotEmpty)
        .toList(growable: false);

    final semesters = (optionsMap['semesters'] as List<dynamic>? ?? const [])
        .map((e) => LabelOption.fromJson(e as Map<String, dynamic>))
        .where((o) => o.value.isNotEmpty)
        .toList(growable: false);

    final languages = (optionsMap['languages'] as List<dynamic>? ?? const [])
        .map((e) => LabelOption.fromJson(e as Map<String, dynamic>))
        .where((o) => o.value.isNotEmpty)
        .toList(growable: false);

    return ProfileMetaBundle(
      campuses: campuses.isNotEmpty
          ? campuses
          : ProfileMetaBundle.fallback.campuses,
      semesters: semesters.isNotEmpty
          ? semesters
          : ProfileMetaBundle.fallback.semesters,
      languages: languages.isNotEmpty
          ? languages
          : ProfileMetaBundle.fallback.languages,
      fromLiveApi: fromLiveApi,
    );
  }
}

final campusRepositoryProvider = Provider<CampusRepository>((ref) {
  return CampusRepository(
    ref.watch(apiClientProvider),
    cache: ref.watch(apiResponseCacheProvider),
  );
});

final profileMetaProvider = FutureProvider<ProfileMetaBundle>((ref) {
  return ref.watch(campusRepositoryProvider).fetchProfileMeta();
});
