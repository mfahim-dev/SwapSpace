import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import '../auth/auth_provider.dart';
import '../listings/listing_model.dart';
import 'exchange_model.dart';

class ExchangeException implements Exception {
  const ExchangeException(this.message);
  final String message;

  @override
  String toString() => message;
}

abstract interface class ExchangeRepository {
  Stream<List<ExchangeModel>> watchMyExchanges(String uid);
  Stream<ExchangeModel?> watchExchange(String id);

  Future<ExchangeModel> proposeExchange({
    required Listing listing,
    required String requesterId,
    required String requesterName,
    required String mode,
    required String note,
    String? offeredListingId,
    String? offeredListingTitle,
    String? returnDueOn,
  });

  Future<void> acceptExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  });

  Future<void> declineExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  });

  Future<void> withdrawExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  });

  Future<void> cancelExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  });

  Future<void> proposeMeeting({
    required String exchangeId,
    required String actorId,
    required String actorName,
    required String format,
    String? spotId,
    String? spotName,
    DateTime? meetingAt,
  });

  Future<void> confirmMeeting({
    required String exchangeId,
    required String actorId,
    required String actorName,
  });

  Future<void> shareContact({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? whatsappE164,
    String? instagramHandle,
    bool shareUniEmail = false,
    String? uniEmail,
  });

  Future<void> removeContact({
    required String exchangeId,
    required String actorId,
    required String actorName,
  });

  Future<void> markInProgress({
    required String exchangeId,
    required String actorId,
    required String actorName,
  });

  Future<void> confirmCompletion({
    required String exchangeId,
    required String actorId,
    required String actorName,
  });
}

/// Real-time Cloud Firestore repository for `exchanges/{exchangeId}`.
///
/// Queries `where('participants', arrayContains: uid)` and sorts by `updatedAt`
/// in Dart so it works immediately on a fresh Firebase Spark project with zero
/// manual composite index setup.
class FirestoreExchangeRepository implements ExchangeRepository {
  FirestoreExchangeRepository({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  CollectionReference<Map<String, dynamic>> get _col =>
      _firestore.collection('exchanges');

  @override
  Stream<List<ExchangeModel>> watchMyExchanges(String uid) {
    return _col
        .where('participants', arrayContains: uid)
        .snapshots()
        .map((snap) {
          final items = snap.docs
              .map((doc) => ExchangeModel.fromMap(doc.id, doc.data()))
              .toList(growable: false);
          items.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
          return items;
        });
  }

  @override
  Stream<ExchangeModel?> watchExchange(String id) {
    return _col.doc(id).snapshots().map((snap) {
      final data = snap.data();
      if (!snap.exists || data == null) return null;
      return ExchangeModel.fromMap(snap.id, data);
    });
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
    if (!listing.isActive) {
      throw const ExchangeException('This listing is no longer active.');
    }

    // Check for duplicate open request on this listing or too many pending sent.
    final existingSnap = await _col
        .where('participants', arrayContains: requesterId)
        .get();
    final existing = existingSnap.docs
        .map((d) => ExchangeModel.fromMap(d.id, d.data()))
        .toList();

    final hasOpenForListing = existing.any(
      (e) =>
          e.listingId == listing.id &&
          e.requesterId == requesterId &&
          e.isOpen,
    );
    if (hasOpenForListing) {
      throw const ExchangeException(
        'You already have an open request on this listing.',
      );
    }

    final pendingSentCount = existing
        .where(
          (e) =>
              e.requesterId == requesterId &&
              e.status == ExchangeStatus.pending,
        )
        .length;
    if (pendingSentCount >= 20) {
      throw const ExchangeException(
        'You have 20 pending requests. Wait for replies or withdraw an older one first.',
      );
    }

    final now = DateTime.now().toUtc();
    final docRef = _col.doc();
    final initialEvent = ExchangeEvent(
      type: 'requested',
      actorId: requesterId,
      actorName: requesterName,
      at: now,
    );

    final model = ExchangeModel(
      id: docRef.id,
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
      events: [initialEvent],
      createdAt: now,
      updatedAt: now,
    );

    final serverNow = FieldValue.serverTimestamp();
    await docRef.set({
      ...model.toCreateMap(),
      'createdAt': serverNow,
      'updatedAt': serverNow,
    });

    return model;
  }

  @override
  Future<void> acceptExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canAccept(actorId)) {
        throw const ExchangeException('This request can no longer be accepted.');
      }
      final now = DateTime.now().toUtc();
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'accepted',
          actorId: actorId,
          actorName: actorName,
          at: now,
        ),
      ];
      tx.update(ref, {
        'status': ExchangeStatus.accepted,
        'acceptedAt': FieldValue.serverTimestamp(),
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<void> declineExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canDecline(actorId)) {
        throw const ExchangeException('This request can no longer be declined.');
      }
      final now = DateTime.now().toUtc();
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'rejected',
          actorId: actorId,
          actorName: actorName,
          at: now,
          detail: reason,
        ),
      ];
      tx.update(ref, {
        'status': ExchangeStatus.rejected,
        'declineReason': reason,
        'endedAt': FieldValue.serverTimestamp(),
        'requesterContact': null,
        'ownerContact': null,
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<void> withdrawExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canWithdraw(actorId)) {
        throw const ExchangeException('This request can no longer be withdrawn.');
      }
      final now = DateTime.now().toUtc();
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'withdrawn',
          actorId: actorId,
          actorName: actorName,
          at: now,
        ),
      ];
      tx.update(ref, {
        'status': ExchangeStatus.cancelled,
        'endedAt': FieldValue.serverTimestamp(),
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<void> cancelExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canCancel(actorId)) {
        throw const ExchangeException(
          'Only accepted exchanges (before handover) can be cancelled.',
        );
      }
      final now = DateTime.now().toUtc();
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'cancelled',
          actorId: actorId,
          actorName: actorName,
          at: now,
          detail: reason,
        ),
      ];
      tx.update(ref, {
        'status': ExchangeStatus.cancelled,
        'cancelReason': reason,
        'endedAt': FieldValue.serverTimestamp(),
        'requesterContact': null,
        'ownerContact': null,
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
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
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canProposeMeeting(actorId)) {
        throw const ExchangeException(
          'Meetings can only be planned while the exchange is accepted.',
        );
      }
      final now = DateTime.now().toUtc();
      final plan = MeetingPlan(
        format: format,
        spotId: format == MeetingFormat.inPerson ? spotId : null,
        spotName: format == MeetingFormat.inPerson ? spotName : null,
        meetingAt: meetingAt,
        proposedById: actorId,
        proposedByName: actorName,
        proposedAt: now,
      );
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'meeting_proposed',
          actorId: actorId,
          actorName: actorName,
          at: now,
          detail: format == MeetingFormat.inPerson
              ? spotName
              : 'Online, arranged between you',
        ),
      ];
      tx.update(ref, {
        'meeting': plan.toMap(),
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<void> confirmMeeting({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canConfirmMeeting(actorId) || current.meeting == null) {
        throw const ExchangeException('No pending meeting plan to confirm.');
      }
      final now = DateTime.now().toUtc();
      final old = current.meeting!;
      final confirmed = MeetingPlan(
        format: old.format,
        spotId: old.spotId,
        spotName: old.spotName,
        meetingAt: old.meetingAt,
        proposedById: old.proposedById,
        proposedByName: old.proposedByName,
        proposedAt: old.proposedAt,
        confirmedById: actorId,
        confirmedAt: now,
      );
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'meeting_confirmed',
          actorId: actorId,
          actorName: actorName,
          at: now,
        ),
      ];
      tx.update(ref, {
        'meeting': confirmed.toMap(),
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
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
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canShareContact(actorId)) {
        throw const ExchangeException(
          'Contacts can only be shared after the request is accepted.',
        );
      }
      final now = DateTime.now().toUtc();
      final share = ContactShare(
        whatsappE164: whatsappE164,
        instagramHandle: instagramHandle,
        shareUniEmail: shareUniEmail,
        uniEmail: shareUniEmail ? uniEmail : null,
        sharedAt: now,
      );
      if (!share.hasAnyChannel) {
        throw const ExchangeException(
          'Add a WhatsApp number, Instagram handle, or turn on university email.',
        );
      }
      final field = current.isOwner(actorId)
          ? 'ownerContact'
          : 'requesterContact';
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'contact_shared',
          actorId: actorId,
          actorName: actorName,
          at: now,
        ),
      ];
      tx.update(ref, {
        field: share.toMap(),
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<void> removeContact({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      final field = current.isOwner(actorId)
          ? 'ownerContact'
          : 'requesterContact';
      final now = DateTime.now().toUtc();
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'contact_removed',
          actorId: actorId,
          actorName: actorName,
          at: now,
        ),
      ];
      tx.update(ref, {
        field: null,
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<void> markInProgress({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canMarkInProgress(actorId)) {
        throw const ExchangeException(
          'Only an accepted exchange can be marked in progress.',
        );
      }
      final now = DateTime.now().toUtc();
      final events = [
        ...current.events,
        ExchangeEvent(
          type: 'started',
          actorId: actorId,
          actorName: actorName,
          at: now,
        ),
      ];
      tx.update(ref, {
        'status': ExchangeStatus.inProgress,
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  @override
  Future<void> confirmCompletion({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) async {
    await _firestore.runTransaction((tx) async {
      final ref = _col.doc(exchangeId);
      final snap = await tx.get(ref);
      final data = snap.data();
      if (!snap.exists || data == null) {
        throw const ExchangeException('Exchange not found.');
      }
      final current = ExchangeModel.fromMap(snap.id, data);
      if (!current.canConfirmCompletion(actorId)) {
        throw const ExchangeException('Cannot confirm completion right now.');
      }

      final now = DateTime.now().toUtc();
      final isOwner = current.isOwner(actorId);
      final ownerDone = isOwner || current.ownerConfirmedAt != null;
      final requesterDone = !isOwner || current.requesterConfirmedAt != null;
      final completesNow = current.isGiveAway
          ? requesterDone
          : (ownerDone && requesterDone);

      final events = [
        ...current.events,
        ExchangeEvent(
          type: completesNow ? 'completed' : 'completion_confirmed',
          actorId: actorId,
          actorName: actorName,
          at: now,
        ),
      ];

      final updates = <String, dynamic>{
        if (isOwner) 'ownerConfirmedAt': FieldValue.serverTimestamp(),
        if (!isOwner) 'requesterConfirmedAt': FieldValue.serverTimestamp(),
        if (completesNow) ...{
          'status': ExchangeStatus.completed,
          'endedAt': FieldValue.serverTimestamp(),
        },
        'events': events.map((e) => e.toMap()).toList(growable: false),
        'updatedAt': FieldValue.serverTimestamp(),
      };
      tx.update(ref, updates);
    });
  }
}

class UnconfiguredExchangeRepository implements ExchangeRepository {
  const UnconfiguredExchangeRepository();

  @override
  Stream<List<ExchangeModel>> watchMyExchanges(String uid) =>
      Stream.value(const []);

  @override
  Stream<ExchangeModel?> watchExchange(String id) => Stream.value(null);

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
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> acceptExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> declineExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> withdrawExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> cancelExchange({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? reason,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> proposeMeeting({
    required String exchangeId,
    required String actorId,
    required String actorName,
    required String format,
    String? spotId,
    String? spotName,
    DateTime? meetingAt,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> confirmMeeting({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> shareContact({
    required String exchangeId,
    required String actorId,
    required String actorName,
    String? whatsappE164,
    String? instagramHandle,
    bool shareUniEmail = false,
    String? uniEmail,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> removeContact({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> markInProgress({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) => throw StateError('Firebase is not configured.');

  @override
  Future<void> confirmCompletion({
    required String exchangeId,
    required String actorId,
    required String actorName,
  }) => throw StateError('Firebase is not configured.');
}

final exchangeRepositoryProvider = Provider<ExchangeRepository>((ref) {
  final bootstrap = ref.watch(firebaseBootstrapProvider);
  if (!bootstrap.isInitialized) return const UnconfiguredExchangeRepository();
  return FirestoreExchangeRepository();
});

final myExchangesProvider = StreamProvider<List<ExchangeModel>>((ref) {
  final uid = ref.watch(currentAuthUserProvider)?.uid;
  if (uid == null) return Stream.value(const []);
  return ref.watch(exchangeRepositoryProvider).watchMyExchanges(uid);
});

final exchangeDetailProvider = StreamProvider.family<ExchangeModel?, String>((
  ref,
  id,
) {
  return ref.watch(exchangeRepositoryProvider).watchExchange(id);
});
