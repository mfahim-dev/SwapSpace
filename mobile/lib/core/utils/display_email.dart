// How an email is shown in the UI (port of `web/src/lib/displayEmail.ts`).
//
// The API stores emails in lowercase so `SP24-BCS-084@...` and `sp24-bcs-084@...`
// never become two accounts. For display we uppercase COMSATS registration
// numbers (e.g. `SP24-BCS-084@cuiatd.edu.pk`); other addresses stay as-is.
final RegExp _registrationNumber = RegExp(
  r'^(fa|sp)\d{2}-[a-z]{2,4}-\d{3}$',
  caseSensitive: false,
);

String displayEmail(String email) {
  final at = email.lastIndexOf('@');
  if (at <= 0) return email;
  final local = email.substring(0, at);
  final domain = email.substring(at + 1).toLowerCase();
  final formattedLocal =
      _registrationNumber.hasMatch(local) ? local.toUpperCase() : local;
  return '$formattedLocal@$domain';
}

/// Short name shown before a student picks a display name (e.g. `SP24-BCS-084`).
String emailName(String email) {
  final formatted = displayEmail(email);
  final at = formatted.indexOf('@');
  return at > 0 ? formatted.substring(0, at) : formatted;
}
