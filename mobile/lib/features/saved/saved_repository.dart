import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import '../auth/auth_provider.dart';

/// A personal saved bookmark with an optional editable study note stored in
/// Cloud Firestore at `users/{uid}/saved/{postId}`.
final class SavedPost {
  const SavedPost({
    required this.postId,
    required this.kind,
    required this.title,
    required this.categorySlug,
    required this.categoryName,
    this.note = '',
    required this.savedAt,
  });

  factory SavedPost.fromMap(String id, Map<String, dynamic> data) {
    return SavedPost(
      postId: data['postId'] as String? ?? id,
      kind: data['kind'] as String? ?? 'listing',
      title: data['title'] as String? ?? '',
      categorySlug: data['categorySlug'] as String? ?? 'general-other',
      categoryName: data['categoryName'] as String? ?? 'General & Other',
      note: (data['note'] as String? ?? '').trim(),
      savedAt: _parseTimestamp(data['savedAt']) ?? DateTime.now().toUtc(),
    );
  }

  final String postId;
  final String kind; // 'listing' or 'need'
  final String title;
  final String categorySlug;
  final String categoryName;
  final String note;
  final DateTime savedAt;

  bool get isNeed => kind == 'need';

  SavedPost copyWith({String? note}) {
    return SavedPost(
      postId: postId,
      kind: kind,
      title: title,
      categorySlug: categorySlug,
      categoryName: categoryName,
      note: note ?? this.note,
      savedAt: savedAt,
    );
  }

  static DateTime? _parseTimestamp(Object? value) {
    if (value is Timestamp) return value.toDate();
    if (value is DateTime) return value;
    if (value is String) return DateTime.tryParse(value);
    return null;
  }
}

abstract interface class SavedRepository {
  Stream<List<SavedPost>> watchSaved(String uid);
  Future<void> savePost(String uid, SavedPost post);
  Future<void> updateNote(String uid, String postId, String note);
  Future<void> removeSaved(String uid, String postId);
}

class FirestoreSavedRepository implements SavedRepository {
  FirestoreSavedRepository({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  CollectionReference<Map<String, dynamic>> _col(String uid) =>
      _firestore.collection('users').doc(uid).collection('saved');

  @override
  Stream<List<SavedPost>> watchSaved(String uid) {
    return _col(uid)
        .orderBy('savedAt', descending: true)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((doc) => SavedPost.fromMap(doc.id, doc.data()))
              .toList(growable: false),
        );
  }

  @override
  Future<void> savePost(String uid, SavedPost post) async {
    final now = FieldValue.serverTimestamp();
    await _col(uid).doc(post.postId).set({
      'postId': post.postId,
      'kind': post.kind,
      'title': post.title,
      'categorySlug': post.categorySlug,
      'categoryName': post.categoryName,
      'note': post.note.trim(),
      'savedAt': now,
      'updatedAt': now,
    }, SetOptions(merge: true));
  }

  @override
  Future<void> updateNote(String uid, String postId, String note) async {
    await _col(uid).doc(postId).update({
      'note': note.trim(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  @override
  Future<void> removeSaved(String uid, String postId) async {
    await _col(uid).doc(postId).delete();
  }
}

class UnconfiguredSavedRepository implements SavedRepository {
  const UnconfiguredSavedRepository();

  @override
  Stream<List<SavedPost>> watchSaved(String uid) => Stream.value(const []);

  @override
  Future<void> savePost(String uid, SavedPost post) async {}

  @override
  Future<void> updateNote(String uid, String postId, String note) async {}

  @override
  Future<void> removeSaved(String uid, String postId) async {}
}

final savedRepositoryProvider = Provider<SavedRepository>((ref) {
  final bootstrap = ref.watch(firebaseBootstrapProvider);
  if (!bootstrap.isInitialized) return const UnconfiguredSavedRepository();
  return FirestoreSavedRepository();
});

final mySavedPostsProvider = StreamProvider<List<SavedPost>>((ref) {
  final uid = ref.watch(currentAuthUserProvider)?.uid;
  if (uid == null) return Stream.value(const []);
  return ref.watch(savedRepositoryProvider).watchSaved(uid);
});
