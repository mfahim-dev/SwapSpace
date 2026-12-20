import 'dart:async';

import 'package:swapspace_mobile/features/auth/auth_error_messages.dart';
import 'package:swapspace_mobile/features/auth/auth_repository.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/profile/campus_model.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';

class FakeAuthRepository implements AuthRepository {
  FakeAuthRepository({
    AuthUser? initialUser,
    this.loginError,
    this.signUpError,
  }) : _current = initialUser;

  final StreamController<AuthUser?> _controller =
      StreamController<AuthUser?>.broadcast();
  AuthUser? _current;
  AuthFailure? loginError;
  AuthFailure? signUpError;
  int signOutCalls = 0;

  @override
  AuthUser? get currentUser => _current;

  @override
  Stream<AuthUser?> authStateChanges() async* {
    yield _current;
    yield* _controller.stream;
  }

  void emitUser(AuthUser? user) {
    _current = user;
    _controller.add(user);
  }

  @override
  Future<AuthUser> logIn({
    required String email,
    required String password,
  }) async {
    if (loginError != null) throw loginError!;
    final user = AuthUser(
      uid: 'u-login',
      email: email.trim().toLowerCase(),
      emailVerified: true,
      displayName: 'Sara K.',
    );
    emitUser(user);
    return user;
  }

  @override
  Future<AuthUser> signUp({
    required String email,
    required String password,
    required String displayName,
  }) async {
    if (signUpError != null) throw signUpError!;
    final user = AuthUser(
      uid: 'u-signup',
      email: email.trim().toLowerCase(),
      emailVerified: false,
      displayName: displayName.trim(),
    );
    emitUser(user);
    return user;
  }

  @override
  Future<void> sendPasswordReset(String email) async {}

  @override
  Future<void> resendVerificationEmail() async {}

  @override
  Future<AuthUser?> reloadUser() async => _current;

  @override
  Future<void> signOut() async {
    signOutCalls += 1;
    emitUser(null);
  }

  void dispose() {
    unawaited(_controller.close());
  }
}

class FakeProfileRepository implements ProfileRepository {
  FakeProfileRepository({Map<String, StudentProfile>? initial})
      : _store = {...?initial};

  final Map<String, StudentProfile> _store;
  final Map<String, StreamController<StudentProfile?>> _controllers = {};
  final List<StudentProfile> savedProfiles = [];

  StreamController<StudentProfile?> _controllerFor(String uid) {
    return _controllers.putIfAbsent(
      uid,
      () => StreamController<StudentProfile?>.broadcast(),
    );
  }

  @override
  Stream<StudentProfile?> watchProfile(String uid) async* {
    yield _store[uid];
    yield* _controllerFor(uid).stream;
  }

  @override
  Future<void> saveProfile(StudentProfile profile) async {
    _store[profile.uid] = profile;
    savedProfiles.add(profile);
    _controllerFor(profile.uid).add(profile);
  }

  @override
  Future<void> updatePhoto(String uid, String? photoBase64) async {
    final current = _store[uid];
    if (current == null) return;
    final updated = photoBase64 == null
        ? current.copyWith(clearPhoto: true)
        : current.copyWith(photoBase64: photoBase64);
    _store[uid] = updated;
    _controllerFor(uid).add(updated);
  }

  void dispose() {
    for (final c in _controllers.values) {
      unawaited(c.close());
    }
  }
}

class FakeCampusRepository implements CampusRepository {
  FakeCampusRepository([this.bundle = ProfileMetaBundle.fallback]);

  final ProfileMetaBundle bundle;

  @override
  Future<ProfileMetaBundle> fetchProfileMeta() async => bundle;
}
