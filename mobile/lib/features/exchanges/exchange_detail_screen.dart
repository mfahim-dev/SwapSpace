import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/campus_time.dart';
import '../../core/utils/display_email.dart';
import '../../core/widgets/category_art_tile.dart';
import '../../core/widgets/first_time_hint.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../profile/profile_repository.dart';
import '../reports/report_options_model.dart';
import '../reports/report_sheet.dart';
import 'exchange_contact_card.dart';
import 'exchange_meeting_card.dart';
import 'exchange_model.dart';
import 'exchange_options_model.dart';
import 'exchange_options_repository.dart';
import 'exchange_repository.dart';
import 'exchange_status_badge.dart';

/// Full lifecycle detail screen for a single Exchange (`exchanges/{id}`).
class ExchangeDetailScreen extends ConsumerStatefulWidget {
  const ExchangeDetailScreen({super.key, required this.exchangeId});

  final String exchangeId;

  @override
  ConsumerState<ExchangeDetailScreen> createState() =>
      _ExchangeDetailScreenState();
}

class _ExchangeDetailScreenState extends ConsumerState<ExchangeDetailScreen> {
  bool _busy = false;

  Future<void> _runAction(
    Future<void> Function() action, {
    required String successMessage,
  }) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(successMessage)),
      );
    } on ExchangeException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Action failed. Check your connection and try again.'),
        ),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<String?> _pickReasonDialog({
    required String title,
    required String confirmLabel,
    required List<LabelledOption> reasons,
  }) async {
    var selected = reasons.isNotEmpty ? reasons.first.value : 'other';
    return showDialog<String>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: Text(title),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final r in reasons)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(
                    selected == r.value
                        ? LucideIcons.circleDot
                        : LucideIcons.circle,
                    size: 18,
                    color: selected == r.value
                        ? Theme.of(ctx).colorScheme.primary
                        : null,
                  ),
                  title: Text(r.label),
                  onTap: () => setDialogState(() => selected = r.value),
                ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Keep open'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(selected),
              child: Text(confirmLabel),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(currentAuthUserProvider);
    final profile = ref.watch(myProfileProvider).valueOrNull;
    final exchangeAsync = ref.watch(exchangeDetailProvider(widget.exchangeId));
    final options =
        ref.watch(exchangeOptionsProvider).valueOrNull ??
        ExchangeOptionsBundle.fallback;
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;

    final viewerUid = authUser?.uid ?? '';
    final viewerName = profile?.effectiveName.isNotEmpty == true
        ? profile!.effectiveName
        : (authUser?.displayName ??
            (authUser != null ? emailName(authUser.email) : 'Student'));
    final viewerEmail = authUser?.email ?? '';

    final loadedExchange = exchangeAsync.valueOrNull;

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(
        title: const Text('Exchange'),
        actions: [
          if (authUser != null && loadedExchange != null)
            IconButton(
              tooltip: 'Report ${loadedExchange.otherNameFor(viewerUid)}',
              onPressed: () => showReportSheet(
                context,
                targetType: ReportTargetType.user,
                targetId: loadedExchange.otherUidFor(viewerUid),
                targetLabel: loadedExchange.otherNameFor(viewerUid),
              ),
              icon: Icon(LucideIcons.flag, size: 19, color: c.textMuted),
            ),
        ],
      ),
      body: exchangeAsync.when(
        loading: () => Center(child: CircularProgressIndicator(color: c.primary)),
        error: (_, _) => const Padding(
          padding: EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.wifiOff,
            title: 'Could not load exchange',
            message: 'Check your connection and try again.',
            isError: true,
          ),
        ),
        data: (ex) {
          if (ex == null) {
            return Padding(
              padding: const EdgeInsets.all(20),
              child: SwapEmptyState(
                icon: LucideIcons.arrowLeftRight,
                title: 'Exchange not found',
                message: 'This exchange may not exist or you may not have access.',
                actionLabel: 'Back to Exchanges',
                onAction: () => context.goNamed(AppRoutes.exchanges),
              ),
            );
          }

          final otherName = ex.otherNameFor(viewerUid);
          final otherUid = ex.otherUidFor(viewerUid);

          return Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 680),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  // Header card
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              CategoryArtTile(
                                postId: ex.listingId,
                                categorySlug: ex.listingCategorySlug,
                                isNeed: false,
                                listingType: ex.listingType,
                                width: 60,
                                height: 60,
                                borderRadius: 14,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    ExchangeStatusBadge(
                                      status: ex.status,
                                      options: options,
                                    ),
                                    const SizedBox(height: 8),
                                    SelectableText(
                                      ex.listingTitle,
                                      style: textTheme.titleLarge,
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      '${meta.labelForMode(ex.mode)} · ${ex.isOwner(viewerUid) ? 'Requested by' : 'Offered by'} $otherName',
                                      style: textTheme.bodySmall,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              OutlinedButton.icon(
                                onPressed: () => context.pushNamed(
                                  AppRoutes.listingDetail,
                                  pathParameters: {'id': ex.listingId},
                                ),
                                icon: const Icon(LucideIcons.package, size: 15),
                                label: const Text('View listing'),
                              ),
                              OutlinedButton.icon(
                                onPressed: () => context.pushNamed(
                                  AppRoutes.personProfile,
                                  pathParameters: {'uid': otherUid},
                                ),
                                icon: const Icon(LucideIcons.user, size: 15),
                                label: Text(otherName),
                              ),
                            ],
                          ),
                          if (ex.offeredListingTitle != null) ...[
                            const SizedBox(height: 14),
                            Text(
                              'Offered in return',
                              style: SwapTypography.microLabel(c.textMuted),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              ex.offeredListingTitle!,
                              style: textTheme.titleSmall,
                            ),
                          ],
                          if (ex.returnDueOn != null) ...[
                            const SizedBox(height: 14),
                            Text(
                              'Proposed return date',
                              style: SwapTypography.microLabel(c.textMuted),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              formatCampusDateLong(ex.returnDueOn!),
                              style: textTheme.titleSmall,
                            ),
                          ],
                          const SizedBox(height: 14),
                          Text(
                            'Request note',
                            style: SwapTypography.microLabel(c.textMuted),
                          ),
                          const SizedBox(height: 4),
                          SelectableText(ex.note, style: textTheme.bodyMedium),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),

                  // Status stepper
                  _StatusStepperCard(exchange: ex, options: options),
                  const SizedBox(height: 14),

                  const FirstTimeHint(
                    id: 'exchange',
                    title: 'This page follows your exchange to the end',
                    message:
                        'The steps above show where it is. The card below always says whose move it is and shows only the buttons that make sense right now.',
                    margin: EdgeInsets.only(bottom: 14),
                  ),

                  // What's next action card
                  _WhatsNextCard(
                    exchange: ex,
                    viewerUid: viewerUid,
                    viewerName: viewerName,
                    otherName: otherName,
                    options: options,
                    busy: _busy,
                    onAccept: () => _runAction(
                      () => ref.read(exchangeRepositoryProvider).acceptExchange(
                            exchangeId: ex.id,
                            actorId: viewerUid,
                            actorName: viewerName,
                          ),
                      successMessage: 'Request accepted! You can now plan the meeting.',
                    ),
                    onDecline: () async {
                      final reason = await _pickReasonDialog(
                        title: 'Decline this request?',
                        confirmLabel: 'Decline',
                        reasons: options.declineReasons,
                      );
                      if (reason == null) return;
                      await _runAction(
                        () => ref
                            .read(exchangeRepositoryProvider)
                            .declineExchange(
                              exchangeId: ex.id,
                              actorId: viewerUid,
                              actorName: viewerName,
                              reason: reason,
                            ),
                        successMessage: 'Request declined.',
                      );
                    },
                    onWithdraw: () => _runAction(
                      () =>
                          ref.read(exchangeRepositoryProvider).withdrawExchange(
                                exchangeId: ex.id,
                                actorId: viewerUid,
                                actorName: viewerName,
                              ),
                      successMessage: 'Request withdrawn.',
                    ),
                    onMarkInProgress: () => _runAction(
                      () => ref.read(exchangeRepositoryProvider).markInProgress(
                            exchangeId: ex.id,
                            actorId: viewerUid,
                            actorName: viewerName,
                          ),
                      successMessage: 'Marked in progress.',
                    ),
                    onCancel: () async {
                      final reason = await _pickReasonDialog(
                        title: 'Cancel this exchange?',
                        confirmLabel: 'Cancel exchange',
                        reasons: options.cancelReasons,
                      );
                      if (reason == null) return;
                      await _runAction(
                        () =>
                            ref.read(exchangeRepositoryProvider).cancelExchange(
                                  exchangeId: ex.id,
                                  actorId: viewerUid,
                                  actorName: viewerName,
                                  reason: reason,
                                ),
                        successMessage: 'Exchange cancelled.',
                      );
                    },
                    onConfirmCompletion: () => _runAction(
                      () => ref
                          .read(exchangeRepositoryProvider)
                          .confirmCompletion(
                            exchangeId: ex.id,
                            actorId: viewerUid,
                            actorName: viewerName,
                          ),
                      successMessage: 'Completion confirmed.',
                    ),
                  ),

                  // Meeting & Contact cards (once accepted or later)
                  if (ex.status != ExchangeStatus.pending) ...[
                    const SizedBox(height: 14),
                    ExchangeMeetingCard(
                      exchange: ex,
                      viewerUid: viewerUid,
                      viewerName: viewerName,
                      options: options,
                    ),
                    const SizedBox(height: 14),
                    ExchangeContactCard(
                      exchange: ex,
                      viewerUid: viewerUid,
                      viewerName: viewerName,
                      viewerEmail: viewerEmail,
                      options: options,
                    ),
                  ],

                  // History card
                  const SizedBox(height: 14),
                  _HistoryCard(
                    events: ex.events,
                    viewerUid: viewerUid,
                    options: options,
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _StatusStepperCard extends StatelessWidget {
  const _StatusStepperCard({
    required this.exchange,
    required this.options,
  });

  final ExchangeModel exchange;
  final ExchangeOptionsBundle options;

  static const _steps = [
    (ExchangeStatus.pending, 'Pending'),
    (ExchangeStatus.accepted, 'Accepted'),
    (ExchangeStatus.inProgress, 'In progress'),
    (ExchangeStatus.completed, 'Completed'),
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    if (exchange.status == ExchangeStatus.rejected ||
        exchange.status == ExchangeStatus.cancelled) {
      final isRejected = exchange.status == ExchangeStatus.rejected;
      final reason = options.reasonLabel(
        isRejected ? exchange.declineReason : exchange.cancelReason,
      );
      return SwapNotice(
        tone: isRejected ? SwapNoticeTone.danger : SwapNoticeTone.info,
        title: isRejected ? 'Request declined' : 'Exchange cancelled',
        message: reason.isNotEmpty
            ? 'Reason: $reason'
            : 'This exchange is closed and shared contacts have been cleared.',
      );
    }

    final currentIdx = _steps.indexWhere((s) => s.$1 == exchange.status);

    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        child: Row(
          children: [
            for (var i = 0; i < _steps.length; i++) ...[
              Expanded(
                child: Column(
                  children: [
                    Container(
                      width: 24,
                      height: 24,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i <= currentIdx ? c.primary : c.surfaceMuted,
                      ),
                      child: Icon(
                        i < currentIdx
                            ? LucideIcons.check
                            : (i == currentIdx
                                  ? LucideIcons.circleDot
                                  : LucideIcons.circle),
                        size: 13,
                        color: i <= currentIdx ? Colors.white : c.textMuted,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _steps[i].$2,
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.labelSmall?.copyWith(
                        color: i <= currentIdx ? c.text : c.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _WhatsNextCard extends StatelessWidget {
  const _WhatsNextCard({
    required this.exchange,
    required this.viewerUid,
    required this.viewerName,
    required this.otherName,
    required this.options,
    required this.busy,
    required this.onAccept,
    required this.onDecline,
    required this.onWithdraw,
    required this.onMarkInProgress,
    required this.onCancel,
    required this.onConfirmCompletion,
  });

  final ExchangeModel exchange;
  final String viewerUid;
  final String viewerName;
  final String otherName;
  final ExchangeOptionsBundle options;
  final bool busy;
  final VoidCallback onAccept;
  final VoidCallback onDecline;
  final VoidCallback onWithdraw;
  final VoidCallback onMarkInProgress;
  final VoidCallback onCancel;
  final VoidCallback onConfirmCompletion;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    if (exchange.isTerminal) {
      if (exchange.status == ExchangeStatus.completed) {
        return const SwapNotice(
          tone: SwapNoticeTone.success,
          title: 'Exchange completed',
          message:
              'Thanks for keeping campus sharing smooth and trustworthy.',
        );
      }
      return const SizedBox.shrink();
    }

    String summary;
    if (exchange.status == ExchangeStatus.pending) {
      summary = exchange.isOwner(viewerUid)
          ? '$otherName wants to exchange. Accept to plan a campus meeting, or decline with a reason.'
          : 'Waiting for $otherName to reply. Contact details stay hidden until accepted.';
    } else if (exchange.status == ExchangeStatus.accepted) {
      summary =
          'Plan your campus meeting below and optionally share contacts. Once the handover or session starts, mark it in progress.';
    } else {
      if (exchange.isGiveAway && !exchange.isRequester(viewerUid)) {
        summary =
            'Waiting for $otherName (receiver) to confirm they received the item.';
      } else if (exchange.hasViewerConfirmedCompletion(viewerUid)) {
        summary =
            'You’ve confirmed completion. Waiting for $otherName to confirm too.';
      } else {
        summary =
            'Once everything is wrapped up (or returned for a lend), confirm completion below.';
      }
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(LucideIcons.compass, size: 18, color: c.primary),
                const SizedBox(width: 8),
                Text('What’s next', style: textTheme.titleLarge),
              ],
            ),
            const SizedBox(height: 10),
            Text(summary, style: textTheme.bodyMedium),
            const SizedBox(height: 16),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                if (exchange.canAccept(viewerUid))
                  FilledButton.icon(
                    onPressed: busy ? null : onAccept,
                    icon: const Icon(LucideIcons.check, size: 16),
                    label: const Text('Accept request'),
                  ),
                if (exchange.canDecline(viewerUid))
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: c.dangerText,
                      side: BorderSide(color: c.dangerSolid),
                    ),
                    onPressed: busy ? null : onDecline,
                    icon: Icon(LucideIcons.x, size: 16, color: c.dangerText),
                    label: const Text('Decline'),
                  ),
                if (exchange.canWithdraw(viewerUid))
                  OutlinedButton.icon(
                    onPressed: busy ? null : onWithdraw,
                    icon: const Icon(LucideIcons.undo2, size: 16),
                    label: const Text('Withdraw request'),
                  ),
                if (exchange.canMarkInProgress(viewerUid))
                  FilledButton.icon(
                    onPressed: busy ? null : onMarkInProgress,
                    icon: const Icon(LucideIcons.arrowLeftRight, size: 16),
                    label: Text(
                      exchange.isSkill ? 'Session started' : 'Handed over',
                    ),
                  ),
                if (exchange.canCancel(viewerUid))
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: c.dangerText,
                      side: BorderSide(color: c.dangerSolid),
                    ),
                    onPressed: busy ? null : onCancel,
                    icon: Icon(LucideIcons.ban, size: 16, color: c.dangerText),
                    label: const Text('Cancel exchange'),
                  ),
                if (exchange.canConfirmCompletion(viewerUid))
                  FilledButton.icon(
                    onPressed: busy ? null : onConfirmCompletion,
                    icon: const Icon(LucideIcons.circleCheck, size: 16),
                    label: const Text('Confirm completed'),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _HistoryCard extends StatelessWidget {
  const _HistoryCard({
    required this.events,
    required this.viewerUid,
    required this.options,
  });

  final List<ExchangeEvent> events;
  final String viewerUid;
  final ExchangeOptionsBundle options;

  String _describeEvent(ExchangeEvent e) {
    final who = e.actorId == viewerUid ? 'You' : e.actorName;
    final detail = e.detail != null && e.detail!.isNotEmpty
        ? ' (${options.reasonLabel(e.detail)})'
        : '';
    return switch (e.type) {
      'requested' => '$who sent the request',
      'accepted' => '$who accepted the request',
      'rejected' => '$who declined the request$detail',
      'withdrawn' => '$who withdrew the request',
      'cancelled' => '$who cancelled the exchange$detail',
      'meeting_proposed' => '$who proposed a meeting$detail',
      'meeting_confirmed' => '$who confirmed the meeting plan',
      'contact_shared' => '$who shared contact details',
      'contact_removed' => '$who stopped sharing contact details',
      'started' => '$who marked the exchange in progress',
      'completion_confirmed' => '$who confirmed completion',
      'completed' => '$who confirmed — exchange completed',
      _ => '$who updated the exchange',
    };
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(LucideIcons.history, size: 18, color: c.primary),
                const SizedBox(width: 8),
                Text('History', style: textTheme.titleLarge),
              ],
            ),
            const SizedBox(height: 12),
            if (events.isEmpty)
              Text('No events recorded yet.', style: textTheme.bodySmall)
            else
              Column(
                children: [
                  for (final ev in events.reversed) ...[
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Container(
                            width: 8,
                            height: 8,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: c.primary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _describeEvent(ev),
                                style: textTheme.bodyMedium,
                              ),
                              Text(
                                formatCampusMoment(ev.at),
                                style: textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
              ),
          ],
        ),
      ),
    );
  }
}
