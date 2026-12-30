import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_response_cache.dart';
import '../meta/listing_meta_model.dart';
import 'exchange_options_model.dart';

/// Fetches live exchange labels, decline/cancel reasons, meeting formats, and
/// limits from SwapSpace's Express Web Service (`GET /api/v1/exchange-options`),
/// caching the last live response in [SharedPreferences].
class ExchangeOptionsRepository {
  const ExchangeOptionsRepository(this._client, {ApiResponseCache? cache})
      : _cache = cache;

  final ApiClient _client;
  final ApiResponseCache? _cache;

  static const _cacheKey = 'exchange_options';

  Future<ExchangeOptionsBundle> fetchExchangeOptions() async {
    try {
      final map = await _client.request('/api/v1/exchange-options')
          as Map<String, dynamic>;
      await _cache?.writeJson(_cacheKey, map);
      return _parse(map, fromLiveApi: true);
    } catch (_) {
      final cached = _cache?.readJson(_cacheKey);
      if (cached != null) {
        return _parse(cached, fromLiveApi: false);
      }
      return ExchangeOptionsBundle.fallback;
    }
  }

  ExchangeOptionsBundle _parse(
    Map<String, dynamic> map, {
    required bool fromLiveApi,
  }) {
    final statuses = (map['statuses'] as List<dynamic>? ?? const [])
        .map((e) => LabelledOption.fromJson(e as Map<String, dynamic>))
        .where((s) => s.value.isNotEmpty)
        .toList(growable: false);

    final declineReasons =
        (map['declineReasons'] as List<dynamic>? ?? const [])
            .map((e) => LabelledOption.fromJson(e as Map<String, dynamic>))
            .where((r) => r.value.isNotEmpty)
            .toList(growable: false);

    final cancelReasons =
        (map['cancelReasons'] as List<dynamic>? ?? const [])
            .map((e) => LabelledOption.fromJson(e as Map<String, dynamic>))
            .where((r) => r.value.isNotEmpty)
            .toList(growable: false);

    final meetingFormats =
        (map['meetingFormats'] as List<dynamic>? ?? const [])
            .map(
              (e) => MeetingFormatOption.fromJson(e as Map<String, dynamic>),
            )
            .where((f) => f.value.isNotEmpty)
            .toList(growable: false);

    final limitsMap = map['limits'] is Map<String, dynamic>
        ? map['limits'] as Map<String, dynamic>
        : const <String, dynamic>{};

    const fb = ExchangeOptionsBundle.fallback;
    return ExchangeOptionsBundle(
      statuses: statuses.isNotEmpty ? statuses : fb.statuses,
      declineReasons:
          declineReasons.isNotEmpty ? declineReasons : fb.declineReasons,
      cancelReasons:
          cancelReasons.isNotEmpty ? cancelReasons : fb.cancelReasons,
      meetingFormats:
          meetingFormats.isNotEmpty ? meetingFormats : fb.meetingFormats,
      campusSpots: ExchangeOptionsBundle.defaultCampusSpots,
      limits: ExchangeLimits.fromJson(limitsMap),
      fromLiveApi: fromLiveApi,
    );
  }
}

final exchangeOptionsRepositoryProvider = Provider<ExchangeOptionsRepository>((
  ref,
) {
  return ExchangeOptionsRepository(
    ref.watch(apiClientProvider),
    cache: ref.watch(apiResponseCacheProvider),
  );
});

final exchangeOptionsProvider = FutureProvider<ExchangeOptionsBundle>((ref) {
  return ref.watch(exchangeOptionsRepositoryProvider).fetchExchangeOptions();
});
