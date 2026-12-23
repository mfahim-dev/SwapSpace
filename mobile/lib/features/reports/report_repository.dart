import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';

final class ReportDraft {
  const ReportDraft({
    required this.reporterId,
    required this.targetType,
    required this.targetId,
    required this.targetLabel,
    required this.reasonCode,
    this.details,
  });

  final String reporterId;
  final String targetType; // 'listing' | 'need' | 'user'
  final String targetId;
  final String targetLabel;
  final String reasonCode;
  final String? details;
}

abstract interface class ReportRepository {
  Future<void> submitReport(ReportDraft draft);
}

/// Writes private safety reports to Cloud Firestore `reports/{reportId}`.
/// Matches `mobile/firestore.rules`: signed-in students may create a report
/// with `reporterId == request.auth.uid`; reports are never publicly readable.
class FirestoreReportRepository implements ReportRepository {
  FirestoreReportRepository({FirebaseFirestore? firestore})
      : _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _firestore;

  @override
  Future<void> submitReport(ReportDraft draft) async {
    final cleanDetails = draft.details?.trim();
    await _firestore.collection('reports').add({
      'reporterId': draft.reporterId,
      'targetType': draft.targetType,
      'targetId': draft.targetId,
      'targetLabel': draft.targetLabel.trim(),
      'reason': draft.reasonCode,
      'details': (cleanDetails != null && cleanDetails.isNotEmpty)
          ? cleanDetails
          : null,
      'status': 'open',
      'createdAt': FieldValue.serverTimestamp(),
    });
  }
}

class UnconfiguredReportRepository implements ReportRepository {
  const UnconfiguredReportRepository();

  @override
  Future<void> submitReport(ReportDraft draft) =>
      throw StateError('Firebase is not configured.');
}

final reportRepositoryProvider = Provider<ReportRepository>((ref) {
  final bootstrap = ref.watch(firebaseBootstrapProvider);
  if (!bootstrap.isInitialized) return const UnconfiguredReportRepository();
  return FirestoreReportRepository();
});
