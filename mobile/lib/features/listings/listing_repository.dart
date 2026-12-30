import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import '../auth/auth_provider.dart';
import 'listing_model.dart';

const int listingsPageSize = 50;

abstract interface class ListingRepository {
  Stream<List<Listing>> watchAllListings({int limit = listingsPageSize});
  Stream<List<Listing>> watchMyListings(String uid);
  Stream<Listing?> watchListing(String id);
  Future<Listing> createListing(Listing draft);
  Future<void> updateListing(Listing listing);
  Future<void> setStatus(String id, String status);
  Future<void> deleteListing(String id);
}

/// Real-time Cloud Firestore repository for `listings/{id}`.
///
/// Uses a single-field `orderBy('createdAt', descending: true)` query so it
/// runs out of the box on a fresh Firebase Spark project with zero manual
/// composite index setup; active/owner/search filtering happens cleanly in Dart.
class FirestoreListingRepository implements ListingRepository {
  FirestoreListingRepository({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  CollectionReference<Map<String, dynamic>> get _col =>
      _firestore.collection('listings');

  @override
  Stream<List<Listing>> watchAllListings({int limit = listingsPageSize}) {
    return _col
        .orderBy('createdAt', descending: true)
        .limit(limit)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((doc) => Listing.fromMap(doc.id, doc.data()))
              .toList(growable: false),
        );
  }

  @override
  Stream<List<Listing>> watchMyListings(String uid) {
    // Single-field equality filter (no composite index required); sorted in Dart.
    return _col.where('ownerId', isEqualTo: uid).snapshots().map((snap) {
      final items = snap.docs
          .map((doc) => Listing.fromMap(doc.id, doc.data()))
          .toList(growable: false);
      items.sort((a, b) => b.createdAt.compareTo(a.createdAt));
      return items;
    });
  }

  @override
  Stream<Listing?> watchListing(String id) {
    return _col.doc(id).snapshots().map((snap) {
      final data = snap.data();
      if (!snap.exists || data == null) return null;
      return Listing.fromMap(snap.id, data);
    });
  }

  @override
  Future<Listing> createListing(Listing draft) async {
    final docRef = _col.doc();
    final now = FieldValue.serverTimestamp();
    await docRef.set({
      ...draft.toCreateMap(),
      'createdAt': now,
      'updatedAt': now,
    });
    final createdNow = DateTime.now().toUtc();
    return Listing(
      id: docRef.id,
      ownerId: draft.ownerId,
      ownerName: draft.ownerName,
      ownerCampus: draft.ownerCampus,
      type: draft.type,
      categorySlug: draft.categorySlug,
      categoryName: draft.categoryName,
      title: draft.title.trim(),
      description: draft.description.trim(),
      exchangeModes: draft.exchangeModes,
      condition: draft.condition,
      availability: draft.availability,
      photosBase64: draft.photosBase64,
      rightsDeclared: draft.rightsDeclared,
      status: 'active',
      createdAt: createdNow,
      updatedAt: createdNow,
    );
  }

  @override
  Future<void> updateListing(Listing listing) async {
    await _col.doc(listing.id).update({
      ...listing.toUpdateMap(),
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
  Future<void> deleteListing(String id) async {
    await _col.doc(id).delete();
  }
}

class UnconfiguredListingRepository implements ListingRepository {
  const UnconfiguredListingRepository();

  @override
  Stream<List<Listing>> watchAllListings({int limit = listingsPageSize}) =>
      Stream.value(const []);

  @override
  Stream<List<Listing>> watchMyListings(String uid) => Stream.value(const []);

  @override
  Stream<Listing?> watchListing(String id) => Stream.value(null);

  @override
  Future<Listing> createListing(Listing draft) =>
      throw StateError('Firebase is not configured.');

  @override
  Future<void> updateListing(Listing listing) =>
      throw StateError('Firebase is not configured.');

  @override
  Future<void> setStatus(String id, String status) =>
      throw StateError('Firebase is not configured.');

  @override
  Future<void> deleteListing(String id) =>
      throw StateError('Firebase is not configured.');
}

final listingRepositoryProvider = Provider<ListingRepository>((ref) {
  final bootstrap = ref.watch(firebaseBootstrapProvider);
  if (!bootstrap.isInitialized) return const UnconfiguredListingRepository();
  return FirestoreListingRepository();
});

class ListingsLimitNotifier extends Notifier<int> {
  @override
  int build() => listingsPageSize;

  void loadMore() => state = state + listingsPageSize;

  void reset() => state = listingsPageSize;
}

final listingsLimitProvider = NotifierProvider<ListingsLimitNotifier, int>(
  ListingsLimitNotifier.new,
);

final allListingsProvider = StreamProvider<List<Listing>>((ref) {
  final limit = ref.watch(listingsLimitProvider);
  return ref.watch(listingRepositoryProvider).watchAllListings(limit: limit);
});

final activeListingsProvider = Provider<AsyncValue<List<Listing>>>((ref) {
  return ref.watch(allListingsProvider).whenData(
        (items) => items.where((l) => l.isActive).toList(growable: false),
      );
});

final myListingsProvider = StreamProvider<List<Listing>>((ref) {
  final uid = ref.watch(currentAuthUserProvider)?.uid;
  if (uid == null) return Stream.value(const []);
  return ref.watch(listingRepositoryProvider).watchMyListings(uid);
});

final listingDetailProvider = StreamProvider.family<Listing?, String>((
  ref,
  id,
) {
  return ref.watch(listingRepositoryProvider).watchListing(id);
});
