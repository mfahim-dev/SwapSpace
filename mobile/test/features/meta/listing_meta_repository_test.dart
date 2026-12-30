import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/core/network/api_client.dart';
import 'package:swapspace_mobile/core/network/api_response_cache.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_model.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';

class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.responses);

  final Map<String, Map<String, dynamic>> responses;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final body = responses[options.path];
    if (body == null) {
      throw DioException.connectionError(
        requestOptions: options,
        reason: 'Offline',
      );
    }
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test('parses live /categories and /listing-options from Express API', () async {
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = _StubAdapter({
        '/api/v1/categories': {
          'items': [
            {
              'id': 'cat-1',
              'slug': 'computer-science',
              'name': 'Computer Science',
            },
          ],
        },
        '/api/v1/listing-options': {
          'types': [
            {
              'value': 'skill',
              'label': 'Skill or help',
              'description': 'Tutoring',
              'allowedExchangeModes': ['skill_exchange', 'free_help'],
              'requiresCondition': false,
              'requiresRightsDeclaration': false,
            },
          ],
          'exchangeModes': [
            {'value': 'skill_exchange', 'label': 'Skill exchange'},
            {'value': 'free_help', 'label': 'Free help'},
            {'value': 'lend', 'label': 'Lend'},
          ],
          'conditions': [
            {'value': 'good', 'label': 'Good'},
          ],
          'availability': [
            {
              'value': 'mon_morning',
              'day': 'mon',
              'part': 'morning',
              'label': 'Monday morning',
            },
          ],
          'availabilityDays': [
            {'value': 'mon', 'label': 'Monday', 'shortLabel': 'Mon'},
          ],
          'availabilityParts': [
            {'value': 'morning', 'label': 'Morning', 'description': '8–12'},
          ],
          'limits': {
            'titleMin': 3,
            'titleMax': 100,
            'descriptionMin': 10,
            'descriptionMax': 1000,
          },
          'sorts': [
            {'value': 'newest', 'label': 'Newest'},
          ],
        },
      });

    final repo = ListingMetaRepository(
      ApiClient(dio: dio, tokenProvider: const NullTokenProvider()),
    );
    final meta = await repo.fetchListingMeta();

    expect(meta.fromLiveApi, isTrue);
    expect(meta.categories.single.name, 'Computer Science');
    expect(
      meta.allowedModesForTypes(['skill']).map((m) => m.value),
      ['skill_exchange', 'free_help'],
    );
    expect(
      meta.describeAvailability(['mon_morning']),
      ['Monday: morning'],
    );
  });

  test('falls back cleanly when Express API is unreachable', () async {
    final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = _StubAdapter(const {});
    final repo = ListingMetaRepository(
      ApiClient(dio: dio, tokenProvider: const NullTokenProvider()),
    );

    final meta = await repo.fetchListingMeta();
    expect(meta.fromLiveApi, isFalse);
    expect(meta.categories.length, ListingMetaBundle.fallback.categories.length);
    expect(meta.describeAvailability(const []), ['Flexible, any time']);
  });

  test('caches live API metadata and restores it when later offline', () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final cache = ApiResponseCache(prefs);

    final onlineDio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = _StubAdapter({
        '/api/v1/categories': {
          'items': [
            {
              'id': 'cat-99',
              'slug': 'robotics-club',
              'name': 'Robotics & Embedded Lab',
            },
          ],
        },
        '/api/v1/listing-options': {
          'types': const [],
          'exchangeModes': const [],
          'conditions': const [],
          'availability': const [],
          'availabilityDays': const [],
          'availabilityParts': const [],
          'limits': const {},
          'sorts': const [],
        },
      });

    final onlineRepo = ListingMetaRepository(
      ApiClient(dio: onlineDio, tokenProvider: const NullTokenProvider()),
      cache: cache,
    );
    final liveMeta = await onlineRepo.fetchListingMeta();
    expect(liveMeta.fromLiveApi, isTrue);
    expect(liveMeta.categories.single.name, 'Robotics & Embedded Lab');

    // Now simulate an offline / cold-start device with the same SharedPreferences cache
    final offlineDio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
      ..httpClientAdapter = _StubAdapter(const {});
    final offlineRepo = ListingMetaRepository(
      ApiClient(dio: offlineDio, tokenProvider: const NullTokenProvider()),
      cache: cache,
    );
    final restoredMeta = await offlineRepo.fetchListingMeta();

    expect(restoredMeta.fromLiveApi, isFalse);
    expect(restoredMeta.categories.single.name, 'Robotics & Embedded Lab');
  });
}
