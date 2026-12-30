import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import '../auth/auth_provider.dart';
import 'need_model.dart';

const int needsPageSize = 50;

abstract interface class NeedRepository {
  Stream<List<Need>> watchAllNeeds({int limit = needsPageSize});
  Stream<List<Need>> watchMyNeeds(String uid);
  Stream<Need?> watchNeed(String id);
  Future<Need> createNeed(Need draft);
  Future<void> updateNeed(Need need);
  Future<void> setStatus(String id, String status);
  Future<void> deleteNeed(String id);
}

class FirestoreNeedRepository implements NeedRepository {
  FirestoreNeedRepository({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  CollectionReference<Map<String, dynamic>> get _col =>
      _firestore.collection('needs');

  @override
  Stream<List<Need>> watchAllNeeds({int limit = needsPageSize}) {
    return _col
        .orderBy('createdAt', descending: true)
        .limit(limit)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((doc) => Need.fromMap(doc.id, doc.data()))
              .toList(growable: false),
        );
  }

  @override
  Stream<List<Need>> watchMyNeeds(String uid) {
    // Single-field equality filter (no composite index required); sorted in Dart.
    return _col.where('ownerId', isEqualTo: uid).snapshots().map((snap) {
      final items = snap.docs
          .map((doc) => Need.fromMap(doc.id, doc.data()))
          .toList(growable: false);
      items.sort((a, b) => b.createdAt.compareTo(a.createdAt));
      return items;
    });
  }

  @override
  Stream<Need?> watchNeed(String id) {
    return _col.doc(id).snapshots().map((snap) {
      final data = snap.data();
      if (!snap.exists || data == null) return null;
      return Need.fromMap(snap.id, data);
    });
  }

  @override
  Future<Need> createNeed(Need draft) async {
    final docRef = _col.doc();
    final now = FieldValue.serverTimestamp();
    await docRef.set({
      ...draft.toCreateMap(),
      'createdAt': now,
      'updatedAt': now,
    });
    final createdNow = DateTime.now().toUtc();
    return Need(
      id: docRef.id,
      ownerId: draft.ownerId,
      ownerName: draft.ownerName,
      ownerCampus: draft.ownerCampus,
      categorySlug: draft.categorySlug,
      categoryName: draft.categoryName,
      title: draft.title.trim(),
      description: draft.description.trim(),
      desiredTypes: draft.desiredTypes,
      acceptableModes: draft.acceptableModes,
      availability: draft.availability,
      status: 'open',
      createdAt: createdNow,
      updatedAt: createdNow,
    );
  }

  @override
  Future<void> updateNeed(Need need) async {
    await _col.doc(need.id).update({
      ...need.toUpdateMap(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  @override
  Future<void> setStatus(String id, String status) async {
    await _col.doc(id).update({
      'status': status,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  @override
  Future<void> deleteNeed(String id) async {
    await _col.doc(id).delete();
  }
}

class UnconfiguredNeedRepository implements NeedRepository {
  const UnconfiguredNeedRepository();

  @override
  Stream<List<Need>> watchAllNeeds({int limit = needsPageSize}) =>
      Stream.value(const []);

  @override
  Stream<List<Need>> watchMyNeeds(String uid) => Stream.value(const []);

  @override
  Stream<Need?> watchNeed(String id) => Stream.value(null);

  @override
  Future<Need> createNeed(Need draft) =>
      throw StateError('Firebase is not configured.');

  @override
  Future<void> updateNeed(Need need) =>
      throw StateError('Firebase is not configured.');

  @override
  Future<void> setStatus(String id, String status) =>
      throw StateError('Firebase is not configured.');

  @override
  Future<void> deleteNeed(String id) =>
      throw StateError('Firebase is not configured.');
}

final needRepositoryProvider = Provider<NeedRepository>((ref) {
  final bootstrap = ref.watch(firebaseBootstrapProvider);
  if (!bootstrap.isInitialized) return const UnconfiguredNeedRepository();
  return FirestoreNeedRepository();
});

class NeedsLimitNotifier extends Notifier<int> {
  @override
  int build() => needsPageSize;

  void loadMore() => state = state + needsPageSize;

  void reset() => state = needsPageSize;
}

final needsLimitProvider = NotifierProvider<NeedsLimitNotifier, int>(
  NeedsLimitNotifier.new,
);

final allNeedsProvider = StreamProvider<List<Need>>((ref) {
  final limit = ref.watch(needsLimitProvider);
  return ref.watch(needRepositoryProvider).watchAllNeeds(limit: limit);
});

final openNeedsProvider = Provider<AsyncValue<List<Need>>>((ref) {
  return ref.watch(allNeedsProvider).whenData(
        (items) => items.where((n) => n.isOpen).toList(growable: false),
      );
});

final myNeedsProvider = StreamProvider<List<Need>>((ref) {
  final uid = ref.watch(currentAuthUserProvider)?.uid;
  if (uid == null) return Stream.value(const []);
  return ref.watch(needRepositoryProvider).watchMyNeeds(uid);
});

final needDetailProvider = StreamProvider.family<Need?, String>((ref, id) {
  return ref.watch(needRepositoryProvider).watchNeed(id);
});
