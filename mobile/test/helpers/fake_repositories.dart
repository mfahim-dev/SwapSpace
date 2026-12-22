import 'dart:async';

import 'package:swapspace_mobile/core/network/api_error.dart';
import 'package:swapspace_mobile/features/auth/auth_error_messages.dart';
import 'package:swapspace_mobile/features/auth/auth_repository.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/auth/mobile_otp_repository.dart';
import 'package:swapspace_mobile/features/listings/listing_model.dart';
import 'package:swapspace_mobile/features/listings/listing_repository.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_model.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/needs/need_model.dart';
import 'package:swapspace_mobile/features/needs/need_repository.dart';
import 'package:swapspace_mobile/features/profile/campus_model.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/saved/saved_repository.dart';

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

class FakeMobileOtpRepository implements MobileOtpRepository {
  FakeMobileOtpRepository({this.expectedCode = '482910'});

  final String expectedCode;
  int sendCount = 0;

  @override
  Future<MobileOtpChallenge> sendCode({
    required String email,
    String? displayName,
  }) async {
    sendCount += 1;
    return const MobileOtpChallenge(
      challengeToken: 'fake-challenge-token',
      expiresInSeconds: 600,
      retryAfterSeconds: 45,
    );
  }

  @override
  Future<void> verifyCode({
    required String email,
    required String code,
    required String challengeToken,
  }) async {
    if (code.trim() != expectedCode ||
        challengeToken != 'fake-challenge-token') {
      throw const ApiError(
        status: 400,
        code: 'INVALID_OTP',
        message: 'That 6-digit code is incorrect (4 tries left).',
      );
    }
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

  @override
  Future<void> markEmailVerified(String uid) async {
    final current = _store[uid];
    final updated = current != null
        ? current.copyWith(emailVerified: true)
        : StudentProfile(
            uid: uid,
            email: '',
            displayName: '',
            emailVerified: true,
          );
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

class FakeListingMetaRepository implements ListingMetaRepository {
  FakeListingMetaRepository([ListingMetaBundle? bundle])
      : bundle = bundle ?? ListingMetaBundle.fallback;

  final ListingMetaBundle bundle;

  @override
  Future<ListingMetaBundle> fetchListingMeta() async => bundle;
}

class FakeListingRepository implements ListingRepository {
  FakeListingRepository({List<Listing> initial = const []})
      : _items = List<Listing>.from(initial);

  final List<Listing> _items;
  final StreamController<List<Listing>> _controller =
      StreamController<List<Listing>>.broadcast();
  int _seq = 1;

  List<Listing> get items => List.unmodifiable(_items);

  void _emit() => _controller.add(List.unmodifiable(_items));

  @override
  Stream<List<Listing>> watchAllListings() async* {
    yield List.unmodifiable(_items);
    yield* _controller.stream;
  }

  @override
  Stream<Listing?> watchListing(String id) async* {
    yield _findById(id);
    yield* _controller.stream.map((_) => _findById(id));
  }

  Listing? _findById(String id) {
    for (final item in _items) {
      if (item.id == id) return item;
    }
    return null;
  }

  @override
  Future<Listing> createListing(Listing draft) async {
    final now = DateTime.now().toUtc();
    final created = Listing(
      id: 'listing-${_seq++}',
      ownerId: draft.ownerId,
      ownerName: draft.ownerName,
      ownerCampus: draft.ownerCampus,
      type: draft.type,
      categorySlug: draft.categorySlug,
      categoryName: draft.categoryName,
      title: draft.title,
      description: draft.description,
      exchangeModes: draft.exchangeModes,
      condition: draft.condition,
      availability: draft.availability,
      rightsDeclared: draft.rightsDeclared,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    );
    _items.insert(0, created);
    _emit();
    return created;
  }

  @override
  Future<void> updateListing(Listing listing) async {
    final idx = _items.indexWhere((e) => e.id == listing.id);
    if (idx >= 0) {
      _items[idx] = listing.copyWith(updatedAt: DateTime.now().toUtc());
      _emit();
    }
  }

  @override
  Future<void> setStatus(String id, String status) async {
    final idx = _items.indexWhere((e) => e.id == id);
    if (idx >= 0) {
      _items[idx] = _items[idx].copyWith(status: status);
      _emit();
    }
  }

  @override
  Future<void> deleteListing(String id) async {
    _items.removeWhere((e) => e.id == id);
    _emit();
  }

  void dispose() {
    unawaited(_controller.close());
  }
}

class FakeNeedRepository implements NeedRepository {
  FakeNeedRepository({List<Need> initial = const []})
      : _items = List<Need>.from(initial);

  final List<Need> _items;
  final StreamController<List<Need>> _controller =
      StreamController<List<Need>>.broadcast();
  int _seq = 1;

  List<Need> get items => List.unmodifiable(_items);

  void _emit() => _controller.add(List.unmodifiable(_items));

  @override
  Stream<List<Need>> watchAllNeeds() async* {
    yield List.unmodifiable(_items);
    yield* _controller.stream;
  }

  @override
  Stream<Need?> watchNeed(String id) async* {
    yield _findById(id);
    yield* _controller.stream.map((_) => _findById(id));
  }

  Need? _findById(String id) {
    for (final item in _items) {
      if (item.id == id) return item;
    }
    return null;
  }

  @override
  Future<Need> createNeed(Need draft) async {
    final now = DateTime.now().toUtc();
    final created = Need(
      id: 'need-${_seq++}',
      ownerId: draft.ownerId,
      ownerName: draft.ownerName,
      ownerCampus: draft.ownerCampus,
      categorySlug: draft.categorySlug,
      categoryName: draft.categoryName,
      title: draft.title,
      description: draft.description,
      desiredTypes: draft.desiredTypes,
      acceptableModes: draft.acceptableModes,
      availability: draft.availability,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    );
    _items.insert(0, created);
    _emit();
    return created;
  }

  @override
  Future<void> updateNeed(Need need) async {
    final idx = _items.indexWhere((e) => e.id == need.id);
    if (idx >= 0) {
      _items[idx] = need.copyWith(updatedAt: DateTime.now().toUtc());
      _emit();
    }
  }

  @override
  Future<void> setStatus(String id, String status) async {
    final idx = _items.indexWhere((e) => e.id == id);
    if (idx >= 0) {
      _items[idx] = _items[idx].copyWith(status: status);
      _emit();
    }
  }

  @override
  Future<void> deleteNeed(String id) async {
    _items.removeWhere((e) => e.id == id);
    _emit();
  }

  void dispose() {
    unawaited(_controller.close());
  }
}

class FakeSavedRepository implements SavedRepository {
  FakeSavedRepository({List<SavedPost> initial = const []})
      : _items = List<SavedPost>.from(initial);

  final List<SavedPost> _items;
  final StreamController<List<SavedPost>> _controller =
      StreamController<List<SavedPost>>.broadcast();

  List<SavedPost> get items => List.unmodifiable(_items);

  void _emit() => _controller.add(List.unmodifiable(_items));

  @override
  Stream<List<SavedPost>> watchSaved(String uid) async* {
    yield List.unmodifiable(_items);
    yield* _controller.stream;
  }

  @override
  Future<void> savePost(String uid, SavedPost post) async {
    _items.removeWhere((s) => s.postId == post.postId);
    _items.insert(0, post);
    _emit();
  }

  @override
  Future<void> updateNote(String uid, String postId, String note) async {
    final idx = _items.indexWhere((s) => s.postId == postId);
    if (idx >= 0) {
      _items[idx] = _items[idx].copyWith(note: note.trim());
      _emit();
    }
  }

  @override
  Future<void> removeSaved(String uid, String postId) async {
    _items.removeWhere((s) => s.postId == postId);
    _emit();
  }

  void dispose() {
    unawaited(_controller.close());
  }
}
