import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import 'api_error.dart';

/// Supplies and refreshes an optional Bearer JWT for authenticated API calls.
/// Public SwapSpace web service endpoints (`/health`, `/categories`, `/campuses`,
/// `/listing-options`, `/exchange-options`, `/report-options`, `/mobile-otp/*`)
/// run with `auth: false`.
abstract interface class TokenProvider {
  Future<String?> getAccessToken();
  Future<String?> refreshAccessToken();
}

final class NullTokenProvider implements TokenProvider {
  const NullTokenProvider();

  @override
  Future<String?> getAccessToken() async => null;

  @override
  Future<String?> refreshAccessToken() async => null;
}

/// Thin HTTP client for the SwapSpace Express API (`web/src/api/client.ts` port).
///
/// Handles:
/// - Attaching `Authorization: Bearer <jwt>` when `auth: true`.
/// - Retrying once after refreshing the token if the API answers `401 TOKEN_EXPIRED`.
/// - Accepting non-2xx statuses as data when explicitly requested (e.g. `503` on `/health`).
/// - Normalizing network and HTTP failures into [ApiError].
class ApiClient {
  ApiClient({
    required this.dio,
    required this.tokenProvider,
  });

  final Dio dio;
  final TokenProvider tokenProvider;

  Future<dynamic> request(
    String path, {
    String method = 'GET',
    Map<String, dynamic>? queryParameters,
    Object? body,
    bool auth = false,
    Set<int> acceptStatuses = const {},
  }) async {
    return _send(
      path,
      method: method,
      queryParameters: queryParameters,
      data: body,
      contentType: body != null ? Headers.jsonContentType : null,
      auth: auth,
      acceptStatuses: acceptStatuses,
    );
  }

  /// Uploads raw image bytes (e.g. `POST /api/v1/me/photo`) without multipart framing,
  /// matching Express's `express.raw(...)` handler.
  Future<dynamic> postRawBytes(
    String path, {
    required Uint8List bytes,
    required String contentType,
    bool auth = true,
  }) async {
    return _send(
      path,
      method: 'POST',
      data: bytes,
      contentType: contentType,
      auth: auth,
    );
  }

  Future<dynamic> _send(
    String path, {
    required String method,
    Map<String, dynamic>? queryParameters,
    Object? data,
    String? contentType,
    required bool auth,
    Set<int> acceptStatuses = const {},
  }) async {
    String? token;
    if (auth) {
      token = await tokenProvider.getAccessToken();
      if (token == null || token.isEmpty) {
        throw ApiError.unauthenticated();
      }
    }

    var response = await _execute(
      path,
      method: method,
      queryParameters: queryParameters,
      data: data,
      contentType: contentType,
      token: token,
    );

    // Token expired between Supabase's automatic refreshes: refresh once and retry.
    if (auth && response.statusCode == 401) {
      final err = ApiError.fromResponse(401, response.data);
      if (err.code == 'TOKEN_EXPIRED') {
        final freshToken = await tokenProvider.refreshAccessToken();
        if (freshToken != null && freshToken.isNotEmpty) {
          response = await _execute(
            path,
            method: method,
            queryParameters: queryParameters,
            data: data,
            contentType: contentType,
            token: freshToken,
          );
        }
      }
    }

    final status = response.statusCode ?? 0;
    final isSuccess = status >= 200 && status < 300;
    if (isSuccess || acceptStatuses.contains(status)) {
      return response.data;
    }

    throw ApiError.fromResponse(status, response.data);
  }

  Future<Response<dynamic>> _execute(
    String path, {
    required String method,
    Map<String, dynamic>? queryParameters,
    Object? data,
    String? contentType,
    String? token,
  }) async {
    final headers = <String, dynamic>{
      'Accept': 'application/json',
      'Content-Type': ?contentType,
      if (token != null) 'Authorization': 'Bearer $token',
    };

    try {
      return await dio.request<dynamic>(
        path,
        queryParameters: queryParameters,
        data: data,
        options: Options(
          method: method,
          headers: headers,
          // Let ApiClient inspect all HTTP statuses uniformly (including 401/503).
          validateStatus: (_) => true,
        ),
      );
    } on DioException {
      throw ApiError.network();
    }
  }
}

final tokenProviderProvider = Provider<TokenProvider>(
  (ref) => const NullTokenProvider(),
);

final dioProvider = Provider<Dio>((ref) {
  final config = ref.watch(appConfigProvider);
  return Dio(
    BaseOptions(
      baseUrl: config.apiOrigin,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 20),
      sendTimeout: const Duration(seconds: 20),
    ),
  );
});

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(
    dio: ref.watch(dioProvider),
    tokenProvider: ref.watch(tokenProviderProvider),
  );
});
