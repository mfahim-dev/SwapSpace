import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import '../auth/auth_provider.dart';
import 'profile_model.dart';

abstract interface class ProfileRepository {
  /// Watches public profile fields only (`users/{uid}`). Safe for viewing any student.
  Stream<StudentProfile?> watchProfile(String uid);

  /// Watches the signed-in owner's profile merged with owner-only private contacts
  /// (`users/{uid}/private/contacts`).
  Stream<StudentProfile?> watchOwnProfile(String uid);

  Future<void> saveProfile(StudentProfile profile);
  Future<void> updatePhoto(String uid, String? photoBase64);
  Future<void> markEmailVerified(String uid);
}

class FirestoreProfileRepository implements ProfileRepository {
  FirestoreProfileRepository({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  DocumentReference<Map<String, dynamic>> _doc(String uid) =>
      _firestore.collection('users').doc(uid);

  DocumentReference<Map<String, dynamic>> _privateContactsDoc(String uid) =>
      _doc(uid).collection('private').doc('contacts');

  @override
  Stream<StudentProfile?> watchProfile(String uid) {
    return _doc(uid).snapshots().map((snap) {
      final data = snap.data();
      if (!snap.exists || data == null) return null;
      return StudentProfile.fromMap(uid, data).withoutPrivateContacts();
    });
  }

  @override
  Stream<StudentProfile?> watchOwnProfile(String uid) {
    late final StreamController<StudentProfile?> controller;
    StreamSubscription<DocumentSnapshot<Map<String, dynamic>>>? profileSub;
    StreamSubscription<DocumentSnapshot<Map<String, dynamic>>>? contactsSub;

    Map<String, dynamic>? latestProfile;
    bool profileExists = false;
    bool profileReady = false;

    Map<String, dynamic>? latestContacts;
    bool contactsReady = false;

    void emitIfReady() {
      if (!profileReady || !contactsReady || controller.isClosed) return;
      if (!profileExists || latestProfile == null) {
        controller.add(null);
        return;
      }
      controller.add(
        StudentProfile.fromMap(
          uid,
          latestProfile!,
          privateContacts: latestContacts,
        ),
      );
    }

    controller = StreamController<StudentProfile?>(
      onListen: () {
        profileSub = _doc(uid).snapshots().listen(
          (snap) {
            profileReady = true;
            profileExists = snap.exists;
            latestProfile = snap.data();
            emitIfReady();
          },
          onError: controller.addError,
        );
        contactsSub = _privateContactsDoc(uid).snapshots().listen(
          (snap) {
            contactsReady = true;
            latestContacts = snap.exists ? snap.data() : null;
            emitIfReady();
          },
          onError: (_) {
            // Never block profile loading if private contacts cannot be read.
            contactsReady = true;
            latestContacts = null;
            emitIfReady();
          },
        );
      },
      onCancel: () async {
        await profileSub?.cancel();
        await contactsSub?.cancel();
      },
    );

    return controller.stream;
  }

  @override
  Future<void> saveProfile(StudentProfile profile) async {
    final now = FieldValue.serverTimestamp();
    final batch = _firestore.batch();

    // Write only public profile fields to users/{uid} and strip any legacy savedContacts.
    batch.set(
      _doc(profile.uid),
      {
        ...profile.toUpdateMap(),
        'savedContacts': FieldValue.delete(),
        'updatedAt': now,
      },
      SetOptions(merge: true),
    );

    // Store private prefill contacts in owner-only users/{uid}/private/contacts.
    batch.set(
      _privateContactsDoc(profile.uid),
      {
        ...profile.toPrivateContactsMap(),
        'updatedAt': now,
      },
      SetOptions(merge: true),
    );

    await batch.commit();
  }

  @override
  Future<void> updatePhoto(String uid, String? photoBase64) async {
    await _doc(uid).set(
      {
        'photoBase64': photoBase64,
        'updatedAt': FieldValue.serverTimestamp(),
      },
      SetOptions(merge: true),
    );
  }

  @override
  Future<void> markEmailVerified(String uid) async {
    final now = FieldValue.serverTimestamp();
    await _doc(uid).set(
      {
        'emailVerified': true,
        'emailVerifiedAt': now,
        'updatedAt': now,
      },
      SetOptions(merge: true),
    );
  }
}

class UnconfiguredProfileRepository implements ProfileRepository {
  const UnconfiguredProfileRepository();

  @override
  Stream<StudentProfile?> watchProfile(String uid) =>
      Stream<StudentProfile?>.value(null);

  @override
  Stream<StudentProfile?> watchOwnProfile(String uid) =>
      Stream<StudentProfile?>.value(null);

  @override
  Future<void> saveProfile(StudentProfile profile) async {}

  @override
  Future<void> updatePhoto(String uid, String? photoBase64) async {}

  @override
  Future<void> markEmailVerified(String uid) async {}
}

final profileRepositoryProvider = Provider<ProfileRepository>((ref) {
  final bootstrap = ref.watch(firebaseBootstrapProvider);
  if (!bootstrap.isInitialized) {
    return const UnconfiguredProfileRepository();
  }
  return FirestoreProfileRepository();
});

final myProfileProvider = StreamProvider<StudentProfile?>((ref) {
  final authUser = ref.watch(currentAuthUserProvider);
  if (authUser == null) return Stream<StudentProfile?>.value(null);
  return ref.watch(profileRepositoryProvider).watchOwnProfile(authUser.uid);
});

final personProfileProvider =
    StreamProvider.family<StudentProfile?, String>((ref, uid) {
  return ref.watch(profileRepositoryProvider).watchProfile(uid);
});
