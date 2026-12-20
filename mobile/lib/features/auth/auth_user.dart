/// Lightweight representation of the currently signed-in student.
/// Keeps screens and tests decoupled from `firebase_auth`'s concrete `User`.
final class AuthUser {
  const AuthUser({
    required this.uid,
    required this.email,
    required this.emailVerified,
    this.displayName,
  });

  final String uid;
  final String email;
  final bool emailVerified;
  final String? displayName;
}
