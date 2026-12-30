import 'dart:async';

import 'package:swapspace_mobile/core/network/api_error.dart';
import 'package:swapspace_mobile/features/auth/auth_error_messages.dart';
import 'package:swapspace_mobile/features/auth/auth_repository.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/auth/mobile_otp_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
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
import 'package:swapspace_mobile/features/reports/report_options_model.dart';
import 'package:swapspace_mobile/features/reports/report_options_repository.dart';
import 'package:swapspace_mobile/features/reports/report_repository.dart';
import 'package:swapspace_mobile/features/saved/saved_repository.dart';
import 'package:swapspace_mobile/features/suggestions/dismissed_suggestions_repository.dart';
import 'package:swapspace_mobile/features/suggestions/match_model.dart';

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
  AuthFailure? deleteError;
  int signOutCalls = 0;
  int deleteCalls = 0;
  String? lastDeletePassword;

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

  @override
  Future<void> deleteAccount({required String password}) async {
    if (deleteError != null) throw deleteError!;
    deleteCalls += 1;
    lastDeletePassword = password;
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
    yield _store[uid]?.withoutPrivateContacts();
    yield* _controllerFor(uid).stream.map((p) => p?.withoutPrivateContacts());
  }

  @override
  Stream<StudentProfile?> watchOwnProfile(String uid) async* {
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

  int lastRequestedLimit = listingsPageSize;

  @override
  Stream<List<Listing>> watchAllListings({int limit = listingsPageSize}) async* {
    lastRequestedLimit = limit;
    yield List.unmodifiable(_items.take(limit));
    yield* _controller.stream.map((list) => List.unmodifiable(list.take(limit)));
  }

  @override
  Stream<List<Listing>> watchMyListings(String uid) async* {
    yield _items.where((l) => l.ownerId == uid).toList(growable: false);
    yield* _controller.stream.map(
      (list) => list.where((l) => l.ownerId == uid).toList(growable: false),
    );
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
      photosBase64: draft.photosBase64,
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

  int lastRequestedLimit = needsPageSize;

  @override
  Stream<List<Need>> watchAllNeeds({int limit = needsPageSize}) async* {
    lastRequestedLimit = limit;
    yield List.unmodifiable(_items.take(limit));
    yield* _controller.stream.map((list) => List.unmodifiable(list.take(limit)));
  }

  @override
  Stream<List<Need>> watchMyNeeds(String uid) async* {
    yield _items.where((n) => n.ownerId == uid).toList(growable: false);
    yield* _controller.stream.map(
      (list) => list.where((n) => n.ownerId == uid).toList(growable: false),
    );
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

class FakeExchangeOptionsRepository implements ExchangeOptionsRepository {
  FakeExchangeOptionsRepository({
    this.bundle = ExchangeOptionsBundle.fallback,
  });

  final ExchangeOptionsBundle bundle;

  @override
  Future<ExchangeOptionsBundle> fetchExchangeOptions() async => bundle;
}

class FakeExchangeRepository implements ExchangeRepository {
  FakeExchangeRepository({List<ExchangeModel> initial = const []})
      : _items = List<ExchangeModel>.from(initial);

  final List<ExchangeModel> _items;
  final StreamController<List<ExchangeModel>> _controller =
      StreamController<List<ExchangeModel>>.broadcast();
  int _nextId = 1;

  List<ExchangeModel> get items => List.unmodifiable(_items);

  void _emit() => _controller.add(List.unmodifiable(_items));

  @override
  Stream<List<ExchangeModel>> watchMyExchanges(String uid) async* {
    yield _items.where((e) => e.participants.contains(uid)).toList();
    yield* _controller.stream.map(
      (list) => list.where((e) => e.participants.contains(uid)).toList(),
    );
  }

  @override
  Stream<ExchangeModel?> watchExchange(String id) async* {
    ExchangeModel? findIn(List<ExchangeModel> list) {
      for (final e in list) {
        if (e.id == id) return e;
      }
      return null;
    }

    yield findIn(_items);
    yield* _controller.stream.map(findIn);
  }

  ExchangeModel _require(String id) {
    final idx = _items.indexWhere((e) => e.id == id);
    if (idx < 0) throw const ExchangeException('Exchange not found.');
    return _items[idx];
  }

  void _replace(ExchangeModel updated) {
    final idx = _items.indexWhere((e) => e.id == updated.id);
    if (idx >= 0) {
      _items[idx] = updated;
      _emit();
    }
  }

  @override
  Future<ExchangeModel> proposeExchange({
    required Listing listing,
    required String requesterId,
    required String requesterName,
    required String mode,
    required String note,
    String? offeredListingId,
    String? offeredListingTitle,
    String? returnDueOn,
  }) async {
    if (listing.ownerId == requesterId) {
      throw const ExchangeException('You cannot request your own listing.');
    }
    final hasOpen = _items.any(
      (e) =>
          e.listingId == listing.id &&
          e.requesterId == requesterId &&
          e.isOpen,
    );
    if (hasOpen) {
      throw const ExchangeException(
        'You already have an open request on this listing.',
      );
    }
    final now = DateTime.now().toUtc();
    final created = ExchangeModel(
      id: 'ex-${_nextId++}',
      listingId: listing.id,
      listingTitle: listing.title,
      listingType: listing.type,
      listingCategorySlug: listing.categorySlug,
      listingCategoryName: listing.categoryName,
      requesterId: requesterId,
      requesterName: requesterName,
      ownerId: listing.ownerId,
      ownerName: listing.ownerName,
      participants: [requesterId, listing.ownerId],
      mode: mode,
      note: note.trim(),
      status: ExchangeStatus.pending,
      offeredListingId: offeredListingId,
      offeredListingTitle: offeredListingTitle,
      returnDueOn: returnDueOn,
      events: [
        ExchangeEvent(
          type: 'requested',
          actorId: requesterId,
          actorName: requesterName,
          at: now,
        ),
      ],
      createdAt: now,
      updatedAt: now,
    );
    _items.insert(0, created);
    _emit();
    return created;
  }

  @override
  Future<void> acceptExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    final cur = _require(exchangeId);
    if (!cur.canAccept(actorId)) {
      throw const ExchangeException('Cannot accept.');
    }
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: ExchangeStatus.accepted,
        offeredListingId: cur.offeredListingId,
        offeredListingTitle: cur.offeredListingTitle,
        returnDueOn: cur.returnDueOn,
        acceptedAt: now,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'accepted',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> declineExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  }) async {
    final cur = _require(exchangeId);
    if (!cur.canDecline(actorId)) {
      throw const ExchangeException('Cannot decline.');
    }
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: ExchangeStatus.rejected,
        declineReason: reason,
        endedAt: now,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'rejected',
            actorId: actorId,
            actorName: actorName,
            at: now,
            detail: reason,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> withdrawExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    final cur = _require(exchangeId);
    if (!cur.canWithdraw(actorId)) {
      throw const ExchangeException('Cannot withdraw.');
    }
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: ExchangeStatus.cancelled,
        endedAt: now,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'withdrawn',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> cancelExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  }) async {
    final cur = _require(exchangeId);
    if (!cur.canCancel(actorId)) {
      throw const ExchangeException('Cannot cancel.');
    }
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: ExchangeStatus.cancelled,
        cancelReason: reason,
        endedAt: now,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'cancelled',
            actorId: actorId,
            actorName: actorName,
            at: now,
            detail: reason,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> proposeMeeting({
    required String exchangeId,
    required String actorId,
    required String actorName,
    required String format,
    String? spotId,
    String? spotName,
    DateTime? meetingAt,
  }) async {
    final cur = _require(exchangeId);
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: cur.status,
        offeredListingId: cur.offeredListingId,
        offeredListingTitle: cur.offeredListingTitle,
        returnDueOn: cur.returnDueOn,
        meeting: MeetingPlan(
          format: format,
          spotId: spotId,
          spotName: spotName,
          meetingAt: meetingAt,
          proposedById: actorId,
          proposedByName: actorName,
          proposedAt: now,
        ),
        requesterContact: cur.requesterContact,
        ownerContact: cur.ownerContact,
        acceptedAt: cur.acceptedAt,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'meeting_proposed',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> confirmMeeting({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    final cur = _require(exchangeId);
    final m = cur.meeting;
    if (m == null) throw const ExchangeException('No meeting to confirm.');
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: cur.status,
        offeredListingId: cur.offeredListingId,
        offeredListingTitle: cur.offeredListingTitle,
        returnDueOn: cur.returnDueOn,
        meeting: MeetingPlan(
          format: m.format,
          spotId: m.spotId,
          spotName: m.spotName,
          meetingAt: m.meetingAt,
          proposedById: m.proposedById,
          proposedByName: m.proposedByName,
          proposedAt: m.proposedAt,
          confirmedById: actorId,
          confirmedAt: now,
        ),
        requesterContact: cur.requesterContact,
        ownerContact: cur.ownerContact,
        acceptedAt: cur.acceptedAt,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'meeting_confirmed',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> shareContact({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? whatsappE164,
    String? instagramHandle,
    bool shareUniEmail = false,
    String? uniEmail,
  }) async {
    final cur = _require(exchangeId);
    final now = DateTime.now().toUtc();
    final share = ContactShare(
      whatsappE164: whatsappE164,
      instagramHandle: instagramHandle,
      shareUniEmail: shareUniEmail,
      uniEmail: shareUniEmail ? uniEmail : null,
      sharedAt: now,
    );
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: cur.status,
        offeredListingId: cur.offeredListingId,
        offeredListingTitle: cur.offeredListingTitle,
        returnDueOn: cur.returnDueOn,
        meeting: cur.meeting,
        requesterContact: cur.isOwner(actorId) ? cur.requesterContact : share,
        ownerContact: cur.isOwner(actorId) ? share : cur.ownerContact,
        requesterConfirmedAt: cur.requesterConfirmedAt,
        ownerConfirmedAt: cur.ownerConfirmedAt,
        acceptedAt: cur.acceptedAt,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'contact_shared',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> removeContact({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    final cur = _require(exchangeId);
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: cur.status,
        offeredListingId: cur.offeredListingId,
        offeredListingTitle: cur.offeredListingTitle,
        returnDueOn: cur.returnDueOn,
        meeting: cur.meeting,
        requesterContact: cur.isOwner(actorId) ? cur.requesterContact : null,
        ownerContact: cur.isOwner(actorId) ? null : cur.ownerContact,
        requesterConfirmedAt: cur.requesterConfirmedAt,
        ownerConfirmedAt: cur.ownerConfirmedAt,
        acceptedAt: cur.acceptedAt,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'contact_removed',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> markInProgress({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    final cur = _require(exchangeId);
    final now = DateTime.now().toUtc();
    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: ExchangeStatus.inProgress,
        offeredListingId: cur.offeredListingId,
        offeredListingTitle: cur.offeredListingTitle,
        returnDueOn: cur.returnDueOn,
        meeting: cur.meeting,
        requesterContact: cur.requesterContact,
        ownerContact: cur.ownerContact,
        acceptedAt: cur.acceptedAt,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: 'started',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  @override
  Future<void> confirmCompletion({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    final cur = _require(exchangeId);
    final now = DateTime.now().toUtc();
    final isOwner = cur.isOwner(actorId);
    final ownerDone = isOwner || cur.ownerConfirmedAt != null;
    final reqDone = !isOwner || cur.requesterConfirmedAt != null;
    final completes = cur.isGiveAway ? reqDone : (ownerDone && reqDone);

    _replace(
      ExchangeModel(
        id: cur.id,
        listingId: cur.listingId,
        listingTitle: cur.listingTitle,
        listingType: cur.listingType,
        listingCategorySlug: cur.listingCategorySlug,
        listingCategoryName: cur.listingCategoryName,
        requesterId: cur.requesterId,
        requesterName: cur.requesterName,
        ownerId: cur.ownerId,
        ownerName: cur.ownerName,
        participants: cur.participants,
        mode: cur.mode,
        note: cur.note,
        status: completes ? ExchangeStatus.completed : cur.status,
        offeredListingId: cur.offeredListingId,
        offeredListingTitle: cur.offeredListingTitle,
        returnDueOn: cur.returnDueOn,
        meeting: cur.meeting,
        requesterContact: cur.requesterContact,
        ownerContact: cur.ownerContact,
        requesterConfirmedAt: !isOwner ? now : cur.requesterConfirmedAt,
        ownerConfirmedAt: isOwner ? now : cur.ownerConfirmedAt,
        acceptedAt: cur.acceptedAt,
        endedAt: completes ? now : cur.endedAt,
        events: [
          ...cur.events,
          ExchangeEvent(
            type: completes ? 'completed' : 'completion_confirmed',
            actorId: actorId,
            actorName: actorName,
            at: now,
          ),
        ],
        createdAt: cur.createdAt,
        updatedAt: now,
      ),
    );
  }

  void dispose() {
    unawaited(_controller.close());
  }
}

class FakeDismissedSuggestionsRepository
    implements DismissedSuggestionsRepository {
  FakeDismissedSuggestionsRepository({Set<String> initial = const {}})
      : _keys = Set<String>.from(initial);

  final Set<String> _keys;
  final StreamController<Set<String>> _controller =
      StreamController<Set<String>>.broadcast();

  Set<String> get keys => Set.unmodifiable(_keys);

  void _emit() => _controller.add(Set.unmodifiable(_keys));

  @override
  Stream<Set<String>> watchDismissedKeys(String uid) async* {
    yield Set.unmodifiable(_keys);
    yield* _controller.stream;
  }

  @override
  Future<void> dismiss(String uid, String needId, String listingId) async {
    _keys.add(suggestionDismissalKey(needId, listingId));
    _emit();
  }

  @override
  Future<void> undoDismiss(String uid, String needId, String listingId) async {
    _keys.remove(suggestionDismissalKey(needId, listingId));
    _emit();
  }

  void dispose() {
    unawaited(_controller.close());
  }
}

class FakeReportOptionsRepository implements ReportOptionsRepository {
  FakeReportOptionsRepository({this.bundle = ReportOptionsBundle.fallback});

  final ReportOptionsBundle bundle;

  @override
  Future<ReportOptionsBundle> fetchReportOptions() async => bundle;
}

class FakeReportRepository implements ReportRepository {
  final List<ReportDraft> submitted = [];

  @override
  Future<void> submitReport(ReportDraft draft) async {
    submitted.add(draft);
  }
}
