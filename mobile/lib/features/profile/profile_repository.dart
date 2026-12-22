import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import '../auth/auth_provider.dart';
import 'profile_model.dart';

abstract interface class ProfileRepository {
  Stream<StudentProfile?> watchProfile(String uid);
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

  @override
  Stream<StudentProfile?> watchProfile(String uid) {
    return _doc(uid).snapshots().map((snap) {
      final data = snap.data();
      if (!snap.exists || data == null) return null;
      return StudentProfile.fromMap(uid, data);
    });
  }

  @override
  Future<void> saveProfile(StudentProfile profile) async {
    await _doc(profile.uid).set(
      {
        ...profile.toUpdateMap(),
        'updatedAt': FieldValue.serverTimestamp(),
      },
      SetOptions(merge: true),
    );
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
  return ref.watch(profileRepositoryProvider).watchProfile(authUser.uid);
});

final personProfileProvider =
    StreamProvider.family<StudentProfile?, String>((ref, uid) {
  return ref.watch(profileRepositoryProvider).watchProfile(uid);
});
