import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import 'campus_model.dart';

/// Fetches live campus and profile dropdown metadata from SwapSpace's Express
/// Web Service (`/api/v1/campuses` and `/api/v1/profile-options`), falling back
/// gracefully to built-in defaults if the device is offline.
class CampusRepository {
  const CampusRepository(this._client);

  final ApiClient _client;

  Future<ProfileMetaBundle> fetchProfileMeta() async {
    try {
      final results = await Future.wait<dynamic>([
        _client.request('/api/v1/campuses'),
        _client.request('/api/v1/profile-options'),
      ]);

      final campusMap = results[0] as Map<String, dynamic>;
      final optionsMap = results[1] as Map<String, dynamic>;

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
        fromLiveApi: true,
      );
    } catch (_) {
      return ProfileMetaBundle.fallback;
    }
  }
}

final campusRepositoryProvider = Provider<CampusRepository>((ref) {
  return CampusRepository(ref.watch(apiClientProvider));
});

final profileMetaProvider = FutureProvider<ProfileMetaBundle>((ref) {
  return ref.watch(campusRepositoryProvider).fetchProfileMeta();
});
