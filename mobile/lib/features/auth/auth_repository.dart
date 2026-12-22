import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart' as fb;

import 'auth_error_messages.dart';
import 'auth_user.dart';

abstract interface class AuthRepository {
  Stream<AuthUser?> authStateChanges();
  AuthUser? get currentUser;

  Future<AuthUser> signUp({
    required String email,
    required String password,
    required String displayName,
  });

  Future<AuthUser> logIn({
    required String email,
    required String password,
  });

  Future<void> sendPasswordReset(String email);
  Future<void> resendVerificationEmail();
  Future<AuthUser?> reloadUser();
  Future<void> signOut();
}

/// Real Firebase Auth + Firestore profile bootstrap implementation.
class FirebaseAuthRepository implements AuthRepository {
  FirebaseAuthRepository({
    fb.FirebaseAuth? auth,
    FirebaseFirestore? firestore,
  })  : _auth = auth ?? fb.FirebaseAuth.instance,
        _firestore = firestore ?? FirebaseFirestore.instance;

  final fb.FirebaseAuth _auth;
  final FirebaseFirestore _firestore;

  AuthUser? _mapUser(fb.User? user) {
    if (user == null) return null;
    return AuthUser(
      uid: user.uid,
      email: (user.email ?? '').toLowerCase(),
      emailVerified: user.emailVerified,
      displayName: user.displayName,
    );
  }

  @override
  Stream<AuthUser?> authStateChanges() => _auth.userChanges().map(_mapUser);

  @override
  AuthUser? get currentUser => _mapUser(_auth.currentUser);

  @override
  Future<AuthUser> signUp({
    required String email,
    required String password,
    required String displayName,
  }) async {
    final normalizedEmail = email.trim().toLowerCase();
    final cleanName = displayName.trim().replaceAll(RegExp(r'\s+'), ' ');

    try {
      final credential = await _auth.createUserWithEmailAndPassword(
        email: normalizedEmail,
        password: password,
      );
      final user = credential.user;
      if (user == null) {
        throw const AuthFailure(
          code: 'unknown',
          message: 'Account was created, but no user session was returned.',
        );
      }

      await user.updateDisplayName(cleanName);

      // Seed the student's Firestore profile document immediately so it appears
      // live in Cloud Firestore upon sign-up. Verification uses SwapSpace's
      // branded 6-digit code via the Express API instead of Firebase's generic link.
      final now = FieldValue.serverTimestamp();
      await _firestore.collection('users').doc(user.uid).set({
        'email': normalizedEmail,
        'displayName': cleanName,
        'emailVerified': false,
        'campusId': null,
        'campusName': null,
        'headline': null,
        'bio': null,
        'programme': null,
        'semester': null,
        'languages': <String>[],
        'photoBase64': null,
        'savedContacts': {'whatsapp': null, 'instagram': null},
        'createdAt': now,
        'updatedAt': now,
      }, SetOptions(merge: true));

      await user.reload();
      return _mapUser(_auth.currentUser) ??
          AuthUser(
            uid: user.uid,
            email: normalizedEmail,
            emailVerified: user.emailVerified,
            displayName: cleanName,
          );
    } on fb.FirebaseAuthException catch (e) {
      throw AuthFailure(
        code: e.code,
        message: friendlyFirebaseAuthMessage(e.code, fallback: e.message),
      );
    } on FirebaseException catch (e) {
      throw AuthFailure(
        code: e.code,
        message: friendlyFirebaseAuthMessage(e.code, fallback: e.message),
      );
    }
  }

  @override
  Future<AuthUser> logIn({
    required String email,
    required String password,
  }) async {
    final normalizedEmail = email.trim().toLowerCase();
    try {
      final credential = await _auth.signInWithEmailAndPassword(
        email: normalizedEmail,
        password: password,
      );
      final user = credential.user;
      if (user == null) {
        throw const AuthFailure(
          code: 'unknown',
          message: 'Could not complete sign-in. Please try again.',
        );
      }

      // Ensure a Firestore profile doc exists even if the account was created
      // directly in the Firebase Console.
      final docRef = _firestore.collection('users').doc(user.uid);
      final snap = await docRef.get();
      if (!snap.exists) {
        final now = FieldValue.serverTimestamp();
        await docRef.set({
          'email': normalizedEmail,
          'displayName': user.displayName ?? '',
          'emailVerified': user.emailVerified,
          'campusId': null,
          'campusName': null,
          'headline': null,
          'bio': null,
          'programme': null,
          'semester': null,
          'languages': <String>[],
          'photoBase64': null,
          'savedContacts': {'whatsapp': null, 'instagram': null},
          'createdAt': now,
          'updatedAt': now,
        }, SetOptions(merge: true));
      }

      return _mapUser(user)!;
    } on fb.FirebaseAuthException catch (e) {
      throw AuthFailure(
        code: e.code,
        message: friendlyFirebaseAuthMessage(e.code, fallback: e.message),
      );
    }
  }

  @override
  Future<void> sendPasswordReset(String email) async {
    try {
      await _auth.sendPasswordResetEmail(email: email.trim().toLowerCase());
    } on fb.FirebaseAuthException catch (e) {
      throw AuthFailure(
        code: e.code,
        message: friendlyFirebaseAuthMessage(e.code, fallback: e.message),
      );
    }
  }

  @override
  Future<void> resendVerificationEmail() async {
    final user = _auth.currentUser;
    if (user == null) return;
    try {
      await user.sendEmailVerification();
    } on fb.FirebaseAuthException catch (e) {
      throw AuthFailure(
        code: e.code,
        message: friendlyFirebaseAuthMessage(e.code, fallback: e.message),
      );
    }
  }

  @override
  Future<AuthUser?> reloadUser() async {
    final user = _auth.currentUser;
    if (user == null) return null;
    try {
      await user.reload();
      return _mapUser(_auth.currentUser);
    } on fb.FirebaseAuthException catch (e) {
      throw AuthFailure(
        code: e.code,
        message: friendlyFirebaseAuthMessage(e.code, fallback: e.message),
      );
    }
  }

  @override
  Future<void> signOut() async {
    await _auth.signOut();
  }
}

/// Safe no-op repository used when Firebase native config hasn't been added yet.
class UnconfiguredAuthRepository implements AuthRepository {
  const UnconfiguredAuthRepository();

  Never _notConfigured() {
    throw AuthFailure(
      code: 'not-configured',
      message: friendlyFirebaseAuthMessage('not-configured'),
    );
  }

  @override
  Stream<AuthUser?> authStateChanges() => Stream<AuthUser?>.value(null);

  @override
  AuthUser? get currentUser => null;

  @override
  Future<AuthUser> logIn({required String email, required String password}) =>
      _notConfigured();

  @override
  Future<AuthUser?> reloadUser() async => null;

  @override
  Future<void> resendVerificationEmail() => _notConfigured();

  @override
  Future<void> sendPasswordReset(String email) => _notConfigured();

  @override
  Future<void> signOut() async {}

  @override
  Future<AuthUser> signUp({
    required String email,
    required String password,
    required String displayName,
  }) =>
      _notConfigured();
}
