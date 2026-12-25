import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/network/api_client.dart';
import 'package:swapspace_mobile/features/profile/campus_model.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';

class _MapAdapter implements HttpClientAdapter {
  _MapAdapter(this.responses);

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
  group('StudentProfile', () {
    test('checks completeness and formats COMSATS email', () {
      const incomplete = StudentProfile(
        uid: 'u1',
        email: 'sp24-bcs-084@cuiatd.edu.pk',
        displayName: 'Muhammad Fahim',
      );
      expect(incomplete.isComplete, isFalse);
      expect(incomplete.formattedEmail, 'SP24-BCS-084@cuiatd.edu.pk');

      final complete = incomplete.copyWith(
        campusId: 'main',
        campusName: 'Main campus',
        whatsapp: '+923001234567',
        instagram: 'fahim.dev',
      );
      expect(complete.isComplete, isTrue);

      final publicMap = complete.toUpdateMap();
      expect(publicMap['campusId'], 'main');
      expect(publicMap.containsKey('savedContacts'), isFalse);
      expect(publicMap.containsKey('whatsapp'), isFalse);
      expect(publicMap.containsKey('instagram'), isFalse);

      final privateMap = complete.toPrivateContactsMap();
      expect(privateMap['whatsapp'], '+923001234567');
      expect(privateMap['instagram'], 'fahim.dev');

      final stripped = complete.withoutPrivateContacts();
      expect(stripped.whatsapp, isNull);
      expect(stripped.instagram, isNull);
      expect(stripped.displayName, 'Muhammad Fahim');
      expect(stripped.campusId, 'main');
    });

    test('prefers privateContacts over legacy savedContacts and falls back cleanly', () {
      final migrated = StudentProfile.fromMap(
        'u1',
        {
          'email': 'sp24-bcs-084@cuiatd.edu.pk',
          'displayName': 'Muhammad Fahim',
          'savedContacts': {'whatsapp': '+923000000000', 'instagram': 'old'},
        },
        privateContacts: {
          'whatsapp': '+923001112223',
          'instagram': 'new_handle',
        },
      );
      expect(migrated.whatsapp, '+923001112223');
      expect(migrated.instagram, 'new_handle');

      final legacy = StudentProfile.fromMap('u1', {
        'email': 'sp24-bcs-084@cuiatd.edu.pk',
        'displayName': 'Muhammad Fahim',
        'savedContacts': {'whatsapp': '+923000000000', 'instagram': 'old'},
      });
      expect(legacy.whatsapp, '+923000000000');
      expect(legacy.instagram, 'old');
    });
  });

  group('CampusRepository', () {
    test('loads live campuses and profile options from Express API', () async {
      final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
        ..httpClientAdapter = _MapAdapter({
          '/api/v1/campuses': {
            'items': [
              {'id': 'c-1', 'slug': 'main', 'name': 'Main campus'},
              {'id': 'c-2', 'slug': 'dhamtour', 'name': 'Dhamtour'},
            ],
          },
          '/api/v1/profile-options': {
            'semesters': [
              {'value': '6', 'label': 'Semester 6'},
            ],
            'languages': [
              {'value': 'urdu', 'label': 'Urdu'},
              {'value': 'english', 'label': 'English'},
            ],
          },
        });

      final repo = CampusRepository(
        ApiClient(dio: dio, tokenProvider: const NullTokenProvider()),
      );
      final meta = await repo.fetchProfileMeta();

      expect(meta.fromLiveApi, isTrue);
      expect(meta.campuses.map((c) => c.name), ['Main campus', 'Dhamtour']);
      expect(meta.semesterLabel('6'), 'Semester 6');
      expect(meta.languageLabel('urdu'), 'Urdu');
    });

    test('falls back cleanly when API is unreachable', () async {
      final dio = Dio(BaseOptions(baseUrl: 'https://api.swapspace.page'))
        ..httpClientAdapter = _MapAdapter(const {});
      final repo = CampusRepository(
        ApiClient(dio: dio, tokenProvider: const NullTokenProvider()),
      );

      final meta = await repo.fetchProfileMeta();
      expect(meta.fromLiveApi, isFalse);
      expect(meta.campuses, isNotEmpty);
      expect(meta.campuses.first.name, ProfileMetaBundle.fallback.campuses.first.name);
    });
  });
}
