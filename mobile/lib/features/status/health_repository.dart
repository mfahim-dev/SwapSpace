import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import 'health_model.dart';

class HealthRepository {
  const HealthRepository(this._client);

  final ApiClient _client;

  /// Calls `GET /health`. Accepts `503` as data because the API still returns
  /// a structured report ("API up, database unreachable").
  Future<HealthReport> fetchHealth() async {
    final data = await _client.request(
      '/health',
      acceptStatuses: const {503},
    );
    return HealthReport.fromJson(data as Map<String, dynamic>);
  }
}

final healthRepositoryProvider = Provider<HealthRepository>((ref) {
  return HealthRepository(ref.watch(apiClientProvider));
});

final healthStatusProvider = FutureProvider.autoDispose<HealthReport>((ref) {
  return ref.watch(healthRepositoryProvider).fetchHealth();
});
