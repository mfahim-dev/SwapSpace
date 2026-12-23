import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/swap_colors.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import 'report_options_model.dart';
import 'report_options_repository.dart';
import 'report_repository.dart';

/// Opens a modal bottom sheet to report a listing, need, or student.
/// Uses live reasons from `GET /api/v1/report-options` (with fallback) and
/// writes privately to Cloud Firestore `reports/{id}`.
Future<bool?> showReportSheet(
  BuildContext context, {
  required String targetType,
  required String targetId,
  required String targetLabel,
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _ReportSheet(
      targetType: targetType,
      targetId: targetId,
      targetLabel: targetLabel,
    ),
  );
}

class _ReportSheet extends ConsumerStatefulWidget {
  const _ReportSheet({
    required this.targetType,
    required this.targetId,
    required this.targetLabel,
  });

  final String targetType;
  final String targetId;
  final String targetLabel;

  @override
  ConsumerState<_ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends ConsumerState<_ReportSheet> {
  final _detailsController = TextEditingController();
  String? _selectedReasonCode;
  String? _error;
  bool _submitting = false;

  @override
  void dispose() {
    _detailsController.dispose();
    super.dispose();
  }

  String get _targetNoun => switch (widget.targetType) {
    ReportTargetType.listing => 'listing',
    ReportTargetType.need => 'need',
    ReportTargetType.user => 'student',
    _ => 'item',
  };

  Future<void> _submit(
    ReportOptionsBundle options,
    List<ReportReasonOption> reasons,
  ) async {
    setState(() => _error = null);
    final authUser = ref.read(currentAuthUserProvider);
    if (authUser == null) return;

    final chosen = reasons.cast<ReportReasonOption?>().firstWhere(
      (r) => r?.code == _selectedReasonCode,
      orElse: () => null,
    );
    if (chosen == null) {
      setState(() => _error = 'Choose a reason for your report.');
      return;
    }

    final details = _detailsController.text.trim();
    if (chosen.detailsRequired && details.length < options.limits.detailsMin) {
      setState(
        () => _error =
            'Please add at least ${options.limits.detailsMin} characters of detail so moderators know what happened.',
      );
      return;
    }
    if (details.length > options.limits.detailsMax) {
      setState(
        () => _error =
            'Keep details under ${options.limits.detailsMax} characters.',
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      await ref.read(reportRepositoryProvider).submitReport(
        ReportDraft(
          reporterId: authUser.uid,
          targetType: widget.targetType,
          targetId: widget.targetId,
          targetLabel: widget.targetLabel,
          reasonCode: chosen.code,
          details: details.isEmpty ? null : details,
        ),
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Report submitted. Thank you for keeping campus safe.'),
        ),
      );
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not send report. Check your connection and try again.',
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final options =
        ref.watch(reportOptionsProvider).valueOrNull ??
        ReportOptionsBundle.fallback;
    final reasons = options.reasonsFor(widget.targetType);
    final selectedOption = reasons.cast<ReportReasonOption?>().firstWhere(
      (r) => r?.code == _selectedReasonCode,
      orElse: () => null,
    );
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: c.borderStrong,
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Text('Report $_targetNoun', style: textTheme.headlineMedium),
            const SizedBox(height: 4),
            Text(
              widget.targetLabel,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: textTheme.bodySmall,
            ),
            const SizedBox(height: 14),
            const SwapNotice(
              tone: SwapNoticeTone.info,
              icon: LucideIcons.shieldCheck,
              message:
                  'Reports are private — the other student is never told who reported them.',
            ),
            const SizedBox(height: 14),
            Text('What’s the issue?', style: textTheme.titleSmall),
            const SizedBox(height: 6),
            for (final reason in reasons)
              ListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                leading: Icon(
                  _selectedReasonCode == reason.code
                      ? LucideIcons.circleDot
                      : LucideIcons.circle,
                  size: 18,
                  color: _selectedReasonCode == reason.code
                      ? c.primary
                      : c.textMuted,
                ),
                title: Text(reason.label),
                onTap: () => setState(() {
                  _selectedReasonCode = reason.code;
                  _error = null;
                }),
              ),
            const SizedBox(height: 12),
            Text(
              selectedOption?.detailsRequired == true
                  ? 'Details (required)'
                  : 'Extra details (optional)',
              style: textTheme.titleSmall,
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _detailsController,
              maxLines: 3,
              maxLength: options.limits.detailsMax,
              decoration: const InputDecoration(
                hintText: 'Share anything that helps moderators review this.',
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              SwapNotice(tone: SwapNoticeTone.danger, message: _error!),
            ],
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: c.dangerSolid,
                  foregroundColor: Colors.white,
                ),
                onPressed: _submitting ? null : () => _submit(options, reasons),
                icon: const Icon(LucideIcons.flag, size: 16),
                label: Text(_submitting ? 'Submitting…' : 'Submit report'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
