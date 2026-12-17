/// Uniform API error mirroring SwapSpace's Express error contract:
/// `{ "error": { "code": "...", "message": "...", "details": ... } }`
final class ApiError implements Exception {
  const ApiError({
    required this.status,
    required this.code,
    required this.message,
    this.details,
  });

  factory ApiError.network() {
    return const ApiError(
      status: 0,
      code: 'NETWORK_ERROR',
      message:
          "Can't reach the SwapSpace server. Check your connection and try again.",
    );
  }

  factory ApiError.unauthenticated() {
    return const ApiError(
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Please log in to continue.',
    );
  }

  factory ApiError.fromResponse(int status, Object? body) {
    if (body is Map<String, dynamic>) {
      final error = body['error'];
      if (error is Map<String, dynamic>) {
        final code = error['code'] is String
            ? error['code'] as String
            : 'UNKNOWN_ERROR';
        final message = error['message'] is String
            ? error['message'] as String
            : 'Request failed with status $status';
        return ApiError(
          status: status,
          code: code,
          message: message,
          details: error['details'],
        );
      }
    }
    return ApiError(
      status: status,
      code: 'UNKNOWN_ERROR',
      message: 'Request failed with status $status',
    );
  }

  final int status;
  final String code;
  final String message;
  final Object? details;

  bool get isNetworkError => status == 0 || code == 'NETWORK_ERROR';

  @override
  String toString() => 'ApiError($status, $code): $message';
}

/// Extracts per-field Zod validation messages from a 400 `VALIDATION_ERROR`,
/// keeping the first issue per field (mirrors `web/src/lib/fieldErrors.ts`).
///
/// Whole-body issues (`field == null`) are stored under the empty-string key `''`.
Map<String, String> fieldErrorsOf(Object error) {
  if (error is! ApiError || error.code != 'VALIDATION_ERROR') return const {};
  final details = error.details;
  if (details is! Map<String, dynamic>) return const {};
  final issues = details['issues'];
  if (issues is! List) return const {};

  final result = <String, String>{};
  for (final issue in issues) {
    if (issue is! Map<String, dynamic>) continue;
    final message = issue['message'];
    if (message is! String || message.isEmpty) continue;
    final field = issue['field'] is String ? issue['field'] as String : '';
    result.putIfAbsent(field, () => message);
  }
  return result;
}
