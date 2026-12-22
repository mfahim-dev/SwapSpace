import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';

final class MobileOtpChallenge {
  const MobileOtpChallenge({
    required this.challengeToken,
    required this.expiresInSeconds,
    required this.retryAfterSeconds,
  });

  final String challengeToken;
  final int expiresInSeconds;
  final int retryAfterSeconds;
}

abstract interface class MobileOtpRepository {
  Future<MobileOtpChallenge> sendCode({
    required String email,
    String? displayName,
  });

  Future<void> verifyCode({
    required String email,
    required String code,
    required String challengeToken,
  });
}

/// Calls SwapSpace's live Express API (`POST /api/v1/mobile-otp/send` and
/// `/verify`) to email a branded 6-digit SwapSpace verification code via Brevo.
class ApiMobileOtpRepository implements MobileOtpRepository {
  ApiMobileOtpRepository({required ApiClient apiClient})
      : _apiClient = apiClient;

  final ApiClient _apiClient;

  @override
  Future<MobileOtpChallenge> sendCode({
    required String email,
    String? displayName,
  }) async {
    final cleanName = displayName?.trim();
    final raw = await _apiClient.request(
      '/api/v1/mobile-otp/send',
      method: 'POST',
      auth: false,
      body: {
        'email': email.trim().toLowerCase(),
        if (cleanName != null && cleanName.isNotEmpty) 'displayName': cleanName,
      },
    );
    final data =
        raw is Map<String, dynamic> ? raw : const <String, dynamic>{};
    return MobileOtpChallenge(
      challengeToken: data['challengeToken'] as String? ?? '',
      expiresInSeconds: (data['expiresInSeconds'] as num?)?.toInt() ?? 600,
      retryAfterSeconds: (data['retryAfterSeconds'] as num?)?.toInt() ?? 45,
    );
  }

  @override
  Future<void> verifyCode({
    required String email,
    required String code,
    required String challengeToken,
  }) async {
    await _apiClient.request(
      '/api/v1/mobile-otp/verify',
      method: 'POST',
      auth: false,
      body: {
        'email': email.trim().toLowerCase(),
        'code': code.trim(),
        'challengeToken': challengeToken,
      },
    );
  }
}

final mobileOtpRepositoryProvider = Provider<MobileOtpRepository>((ref) {
  return ApiMobileOtpRepository(apiClient: ref.watch(apiClientProvider));
});
