import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/network/api_error.dart';

void main() {
  group('ApiError.fromResponse', () {
    test('parses structured Express error body', () {
      final err = ApiError.fromResponse(409, {
        'error': {
          'code': 'PROFILE_INCOMPLETE',
          'message': 'Add your display name and campus first.',
          'details': {
            'missing': ['campusId'],
          },
        },
      });

      expect(err.status, 409);
      expect(err.code, 'PROFILE_INCOMPLETE');
      expect(err.message, 'Add your display name and campus first.');
      expect(err.details, {'missing': ['campusId']});
    });

    test('falls back cleanly when body is not JSON error envelope', () {
      final err = ApiError.fromResponse(502, 'Bad Gateway');
      expect(err.status, 502);
      expect(err.code, 'UNKNOWN_ERROR');
      expect(err.message, 'Request failed with status 502');
    });
  });

  group('fieldErrorsOf', () {
    test('maps field issues and keeps the first message per field', () {
      const err = ApiError(
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid',
        details: {
          'issues': [
            {'field': 'displayName', 'message': 'Must be at least 2 characters'},
            {'field': 'displayName', 'message': 'Second message ignored'},
            {'field': null, 'message': 'Send at least one field'},
          ],
        },
      );

      expect(fieldErrorsOf(err), {
        'displayName': 'Must be at least 2 characters',
        '': 'Send at least one field',
      });
    });

    test('returns empty map for non-validation errors', () {
      expect(fieldErrorsOf(ApiError.network()), isEmpty);
      expect(fieldErrorsOf(Exception('boom')), isEmpty);
    });
  });
}
