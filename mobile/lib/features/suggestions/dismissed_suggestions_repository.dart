import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import '../auth/auth_provider.dart';
import '../exchanges/exchange_model.dart';
import '../exchanges/exchange_repository.dart';
import '../listings/listing_model.dart';
import '../listings/listing_repository.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../needs/need_model.dart';
import '../needs/need_repository.dart';
import '../profile/profile_repository.dart';
import 'match_model.dart';
import 'match_rules.dart';

abstract interface class DismissedSuggestionsRepository {
  Stream<Set<String>> watchDismissedKeys(String uid);
  Future<void> dismiss(String uid, String needId, String listingId);
  Future<void> undoDismiss(String uid, String needId, String listingId);
}

/// Real-time Cloud Firestore repository for
/// `users/{uid}/dismissedSuggestions/{key}` ("Not useful" / Undo).
class FirestoreDismissedSuggestionsRepository
    implements DismissedSuggestionsRepository {
  FirestoreDismissedSuggestionsRepository({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  CollectionReference<Map<String, dynamic>> _col(String uid) =>
      _firestore.collection('users').doc(uid).collection('dismissedSuggestions');

  @override
  Stream<Set<String>> watchDismissedKeys(String uid) {
    return _col(uid).snapshots().map(
      (snap) => snap.docs.map((d) => d.id).toSet(),
    );
  }

  @override
  Future<void> dismiss(String uid, String needId, String listingId) async {
    final key = suggestionDismissalKey(needId, listingId);
    await _col(uid).doc(key).set({
      'needId': needId,
      'listingId': listingId,
      'dismissedAt': FieldValue.serverTimestamp(),
    });
  }

  @override
  Future<void> undoDismiss(String uid, String needId, String listingId) async {
    final key = suggestionDismissalKey(needId, listingId);
    await _col(uid).doc(key).delete();
  }
}

class UnconfiguredDismissedSuggestionsRepository
    implements DismissedSuggestionsRepository {
  const UnconfiguredDismissedSuggestionsRepository();

  @override
  Stream<Set<String>> watchDismissedKeys(String uid) =>
      Stream.value(const <String>{});

  @override
  Future<void> dismiss(String uid, String needId, String listingId) async {}

  @override
  Future<void> undoDismiss(String uid, String needId, String listingId) async {}
}

final dismissedSuggestionsRepositoryProvider =
    Provider<DismissedSuggestionsRepository>((ref) {
      final bootstrap = ref.watch(firebaseBootstrapProvider);
      if (!bootstrap.isInitialized) {
        return const UnconfiguredDismissedSuggestionsRepository();
      }
      return FirestoreDismissedSuggestionsRepository();
    });

final dismissedSuggestionKeysProvider = StreamProvider<Set<String>>((ref) {
  final uid = ref.watch(currentAuthUserProvider)?.uid;
  if (uid == null) return Stream.value(const <String>{});
  return ref
      .watch(dismissedSuggestionsRepositoryProvider)
      .watchDismissedKeys(uid);
});

/// Live list of all explainable suggestions across the viewer's open needs.
final mySuggestionsProvider = Provider<List<SuggestionItem>>((ref) {
  final authUser = ref.watch(currentAuthUserProvider);
  if (authUser == null) return const [];

  final myNeeds = ref.watch(myNeedsProvider).valueOrNull ?? const <Need>[];
  final myOpenNeeds = myNeeds.where((n) => n.isOpen).toList(growable: false);
  if (myOpenNeeds.isEmpty) return const [];

  final activeListings =
      ref.watch(activeListingsProvider).valueOrNull ?? const <Listing>[];
  final myListings =
      ref.watch(myListingsProvider).valueOrNull ?? const <Listing>[];
  final myActiveListings =
      myListings.where((l) => l.isActive).toList(growable: false);
  final allOpenNeeds =
      ref.watch(openNeedsProvider).valueOrNull ?? const <Need>[];
  final myExchanges =
      ref.watch(myExchangesProvider).valueOrNull ?? const <ExchangeModel>[];
  final dismissedKeys =
      ref.watch(dismissedSuggestionKeysProvider).valueOrNull ??
      const <String>{};
  final profile = ref.watch(myProfileProvider).valueOrNull;
  final meta =
      ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;

  final openRequestedListingIds = myExchanges
      .where((e) => e.requesterId == authUser.uid && e.isOpen)
      .map((e) => e.listingId)
      .toSet();

  return buildSuggestions(
    myOpenNeeds: myOpenNeeds,
    activeListings: activeListings,
    meta: meta,
    viewerCampusName: profile?.campusName,
    openRequestedListingIds: openRequestedListingIds,
    dismissedKeys: dismissedKeys,
    myActiveListings: myActiveListings,
    allOpenNeeds: allOpenNeeds,
  );
});

/// Live suggestions filtered to a single open need owned by the viewer.
final suggestionsForNeedProvider =
    Provider.family<List<SuggestionItem>, String>((ref, needId) {
      return ref
          .watch(mySuggestionsProvider)
          .where((s) => s.need.id == needId)
          .toList(growable: false);
    });
