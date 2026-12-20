import '../../core/config/app_config.dart';

/// Plain-language error messages for Firebase Auth error codes.
final class AuthFailure implements Exception {
  const AuthFailure({
    required this.code,
    required this.message,
  });

  final String code;
  final String message;

  @override
  String toString() => 'AuthFailure($code): $message';
}

String friendlyFirebaseAuthMessage(String code, {String? fallback}) {
  return switch (code) {
    'invalid-credential' ||
    'wrong-password' ||
    'user-not-found' ||
    'INVALID_LOGIN_CREDENTIALS' =>
      "That email and password don't match. Check them and try again.",
    'email-already-in-use' =>
      'An account with that email already exists. Try logging in instead.',
    'invalid-email' => "That email address isn't valid.",
    'weak-password' =>
      'That password is too weak. Use at least 8 characters with letters and numbers.',
    'too-many-requests' =>
      'Too many attempts just now. Please wait a minute and try again.',
    'network-request-failed' =>
      "Can't reach the sign-in service. Check your connection and try again.",
    'user-disabled' =>
      'This account has been disabled. Contact support@swapspace.page for help.',
    'operation-not-allowed' =>
      'Email and password sign-in is not enabled in Firebase Authentication yet.',
    'not-configured' =>
      'Firebase is not configured on this build yet. Run `flutterfire configure` in `mobile/`.',
    _ => fallback != null && fallback.isNotEmpty
        ? fallback
        : 'Something went wrong. Please try again.',
  };
}

final RegExp _basicEmailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

String? validateEmailInput(String? raw, AppConfig config, {bool enforceDomain = true}) {
  final value = (raw ?? '').trim().toLowerCase();
  if (value.isEmpty) return 'Enter your email address.';
  if (!_basicEmailPattern.hasMatch(value)) {
    return 'Enter a valid email address.';
  }
  if (enforceDomain && !config.isAllowedEmail(value)) {
    return config.domainHint;
  }
  return null;
}

String? validatePasswordInput(String? raw, {bool requireStrong = false}) {
  final value = raw ?? '';
  if (value.isEmpty) return 'Enter your password.';
  if (requireStrong) {
    if (value.length < 8) {
      return 'Use at least 8 characters.';
    }
    final hasLetter = RegExp(r'[A-Za-z]').hasMatch(value);
    final hasDigit = RegExp(r'\d').hasMatch(value);
    if (!hasLetter || !hasDigit) {
      return 'Include at least one letter and one number.';
    }
  }
  return null;
}

String? validateDisplayNameInput(String? raw) {
  final value = (raw ?? '').trim().replaceAll(RegExp(r'\s+'), ' ');
  if (value.length < 2) {
    return 'Display name must be at least 2 characters.';
  }
  if (value.length > 50) {
    return 'Display name must be 50 characters or fewer.';
  }
  return null;
}
