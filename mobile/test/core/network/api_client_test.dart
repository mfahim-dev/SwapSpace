import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/network/api_client.dart';
import 'package:swapspace_mobile/core/network/api_error.dart';

typedef _AdapterHandler = Future<ResponseBody> Function(RequestOptions options);

class _FakeHttpClientAdapter implements HttpClientAdapter {
  _FakeHttpClientAdapter(this.handler);

  final _AdapterHandler handler;
  final List<RequestOptions> requests = [];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    requests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

class _FakeTokenProvider implements TokenProvider {
  _FakeTokenProvider({this.token, this.refreshedToken});

  String? token;
  String? refreshedToken;
  int refreshCalls = 0;

  @override
  Future<String?> getAccessToken() async => token;

  @override
  Future<String?> refreshAccessToken() async {
    refreshCalls += 1;
    return refreshedToken;
  }
}

ResponseBody _jsonResponse(int status, Map<String, dynamic> body) {
  return ResponseBody.fromString(
    jsonEncode(body),
    status,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  test('attaches Bearer token on auth requests', () async {
    final adapter = _FakeHttpClientAdapter(
      (_) async => _jsonResponse(200, {'id': 'u1'}),
    );
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = adapter;
    final client = ApiClient(
      dio: dio,
      tokenProvider: _FakeTokenProvider(token: 'jwt-1'),
    );

    final data = await client.request('/api/v1/me', auth: true);
    expect(data, {'id': 'u1'});
    expect(adapter.requests.single.headers['Authorization'], 'Bearer jwt-1');
  });

  test('throws 401 UNAUTHENTICATED without hitting network when token missing', () async {
    final adapter = _FakeHttpClientAdapter(
      (_) async => _jsonResponse(200, {}),
    );
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = adapter;
    final client = ApiClient(
      dio: dio,
      tokenProvider: const NullTokenProvider(),
    );

    await expectLater(
      client.request('/api/v1/me', auth: true),
      throwsA(
        isA<ApiError>()
            .having((e) => e.status, 'status', 401)
            .having((e) => e.code, 'code', 'UNAUTHENTICATED'),
      ),
    );
    expect(adapter.requests, isEmpty);
  });

  test('refreshes once and retries on 401 TOKEN_EXPIRED', () async {
    var call = 0;
    final adapter = _FakeHttpClientAdapter((options) async {
      call += 1;
      if (call == 1) {
        return _jsonResponse(401, {
          'error': {'code': 'TOKEN_EXPIRED', 'message': 'Expired', 'details': null},
        });
      }
      return _jsonResponse(200, {'ok': true});
    });
    final tokens = _FakeTokenProvider(token: 'old', refreshedToken: 'fresh');
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = adapter;
    final client = ApiClient(dio: dio, tokenProvider: tokens);

    final data = await client.request('/api/v1/me', auth: true);
    expect(data, {'ok': true});
    expect(tokens.refreshCalls, 1);
    expect(adapter.requests, hasLength(2));
    expect(adapter.requests[0].headers['Authorization'], 'Bearer old');
    expect(adapter.requests[1].headers['Authorization'], 'Bearer fresh');
  });

  test('accepts 503 as data when included in acceptStatuses', () async {
    final adapter = _FakeHttpClientAdapter(
      (_) async => _jsonResponse(503, {
        'status': 'degraded',
        'database': 'unreachable',
      }),
    );
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = adapter;
    final client = ApiClient(dio: dio, tokenProvider: const NullTokenProvider());

    final data = await client.request('/health', acceptStatuses: const {503});
    expect(data['status'], 'degraded');
    expect(data['database'], 'unreachable');
  });

  test('normalizes DioException into NETWORK_ERROR', () async {
    final adapter = _FakeHttpClientAdapter(
      (options) => throw DioException.connectionError(
        requestOptions: options,
        reason: 'Offline',
      ),
    );
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = adapter;
    final client = ApiClient(dio: dio, tokenProvider: const NullTokenProvider());

    await expectLater(
      client.request('/health'),
      throwsA(
        isA<ApiError>()
            .having((e) => e.status, 'status', 0)
            .having((e) => e.code, 'code', 'NETWORK_ERROR'),
      ),
    );
  });

  test('sends raw bytes with explicit Content-Type for photo uploads', () async {
    final adapter = _FakeHttpClientAdapter(
      (_) async => _jsonResponse(200, {'status': 'approved'}),
    );
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = adapter;
    final client = ApiClient(
      dio: dio,
      tokenProvider: _FakeTokenProvider(token: 'jwt-1'),
    );

    final bytes = Uint8List.fromList([1, 2, 3, 4]);
    await client.postRawBytes(
      '/api/v1/me/photo',
      bytes: bytes,
      contentType: 'image/webp',
    );

    expect(adapter.requests.single.method, 'POST');
    expect(adapter.requests.single.headers['Content-Type'], 'image/webp');
    expect(adapter.requests.single.headers['Authorization'], 'Bearer jwt-1');
  });
}
