import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import 'report_options_model.dart';

/// Fetches live target-filtered report reasons and limits from SwapSpace's
/// Express Web Service (`GET /api/v1/report-options`).
class ReportOptionsRepository {
  const ReportOptionsRepository(this._client);

  final ApiClient _client;

  Future<ReportOptionsBundle> fetchReportOptions() async {
    try {
      final map = await _client.request('/api/v1/report-options')
          as Map<String, dynamic>;

      final rawReasons = map['reasons'] as Map<String, dynamic>? ?? const {};
      final parsedReasons = <String, List<ReportReasonOption>>{};

      for (final target in const [
        ReportTargetType.listing,
        ReportTargetType.need,
        ReportTargetType.user,
      ]) {
        final list = (rawReasons[target] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(ReportReasonOption.fromJson)
            .where((r) => r.code.isNotEmpty && r.label.isNotEmpty)
            .toList(growable: false);
        if (list.isNotEmpty) {
          parsedReasons[target] = list;
        }
      }

      final limitsMap = map['limits'] is Map<String, dynamic>
          ? map['limits'] as Map<String, dynamic>
          : const <String, dynamic>{};

      const fb = ReportOptionsBundle.fallback;
      return ReportOptionsBundle(
        reasonsByTarget: parsedReasons.isNotEmpty
            ? {
                ...fb.reasonsByTarget,
                ...parsedReasons,
              }
            : fb.reasonsByTarget,
        limits: ReportLimits.fromJson(limitsMap),
        fromLiveApi: true,
      );
    } catch (_) {
      return ReportOptionsBundle.fallback;
    }
  }
}

final reportOptionsRepositoryProvider = Provider<ReportOptionsRepository>((
  ref,
) {
  return ReportOptionsRepository(ref.watch(apiClientProvider));
});

final reportOptionsProvider = FutureProvider<ReportOptionsBundle>((ref) {
  return ref.watch(reportOptionsRepositoryProvider).fetchReportOptions();
});
