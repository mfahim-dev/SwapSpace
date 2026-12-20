import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/config/app_config.dart';
import 'package:swapspace_mobile/features/auth/auth_error_messages.dart';

void main() {
  const campusConfig = AppConfig(
    apiOrigin: 'https://api.swapspace.page',
    allowedEmailDomains: ['cuiatd.edu.pk'],
  );

  const openConfig = AppConfig(
    apiOrigin: 'https://api.swapspace.page',
    allowedEmailDomains: [],
  );

  group('validateEmailInput', () {
    test('accepts campus emails and rejects other domains when restricted', () {
      expect(
        validateEmailInput('SP24-BCS-084@cuiatd.edu.pk', campusConfig),
        isNull,
      );
      expect(
        validateEmailInput('student@gmail.com', campusConfig),
        contains('@cuiatd.edu.pk'),
      );
    });

    test('accepts any valid email when allowedEmailDomains is empty', () {
      expect(validateEmailInput('student@gmail.com', openConfig), isNull);
      expect(validateEmailInput('not-an-email', openConfig), isNotNull);
    });
  });

  group('validatePasswordInput', () {
    test('enforces length + letter + digit when requireStrong is true', () {
      expect(validatePasswordInput('short1', requireStrong: true), isNotNull);
      expect(validatePasswordInput('onlyletters', requireStrong: true), isNotNull);
      expect(validatePasswordInput('Campus123', requireStrong: true), isNull);
    });
  });

  group('friendlyFirebaseAuthMessage', () {
    test('maps common Firebase Auth codes to plain-language guidance', () {
      expect(
        friendlyFirebaseAuthMessage('invalid-credential'),
        contains("don't match"),
      );
      expect(
        friendlyFirebaseAuthMessage('email-already-in-use'),
        contains('already exists'),
      );
      expect(
        friendlyFirebaseAuthMessage('network-request-failed'),
        contains('connection'),
      );
    });
  });
}
