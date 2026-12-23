import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/campus_time.dart';
import '../../core/widgets/category_art_tile.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../auth/auth_provider.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import 'exchange_model.dart';
import 'exchange_options_model.dart';
import 'exchange_options_repository.dart';
import 'exchange_repository.dart';
import 'exchange_status_badge.dart';

enum _ExchangeRoleTab { received, sent }

/// Live Exchanges tab: Received / Sent tabs + status filter chips + real-time
/// Cloud Firestore stream.
class ExchangesScreen extends ConsumerStatefulWidget {
  const ExchangesScreen({super.key});

  @override
  ConsumerState<ExchangesScreen> createState() => _ExchangesScreenState();
}

class _ExchangesScreenState extends ConsumerState<ExchangesScreen> {
  _ExchangeRoleTab _roleTab = _ExchangeRoleTab.received;
  String _statusFilter = 'all';

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(currentAuthUserProvider);
    final uid = authUser?.uid ?? '';
    final exchangesAsync = ref.watch(myExchangesProvider);
    final options =
        ref.watch(exchangeOptionsProvider).valueOrNull ??
        ExchangeOptionsBundle.fallback;
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;

    final all = exchangesAsync.valueOrNull ?? const <ExchangeModel>[];
    final received = all
        .where((e) => e.isOwner(uid))
        .toList(growable: false);
    final sent = all
        .where((e) => e.isRequester(uid))
        .toList(growable: false);

    final activeList = _roleTab == _ExchangeRoleTab.received ? received : sent;
    final filtered = activeList
        .where((e) {
          return switch (_statusFilter) {
            'open' => e.isOpen,
            'closed' => e.isTerminal,
            'all' => true,
            _ => e.status == _statusFilter,
          };
        })
        .toList(growable: false);

    return RefreshIndicator(
      onRefresh: () async {
        await Future.wait([
          ref.refresh(exchangeOptionsProvider.future),
          ref.refresh(listingMetaProvider.future),
        ]);
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
      children: [
        Text(
          'TRACKED LIFECYCLE',
          style: SwapTypography.microLabel(c.textMuted),
        ),
        const SizedBox(height: 6),
        Text('Exchanges', style: textTheme.headlineLarge),
        const SizedBox(height: 16),
        SegmentedButton<_ExchangeRoleTab>(
          segments: [
            ButtonSegment(
              value: _ExchangeRoleTab.received,
              icon: const Icon(LucideIcons.inbox, size: 16),
              label: Text('Received (${received.length})'),
            ),
            ButtonSegment(
              value: _ExchangeRoleTab.sent,
              icon: const Icon(LucideIcons.send, size: 16),
              label: Text('Sent (${sent.length})'),
            ),
          ],
          selected: {_roleTab},
          onSelectionChanged: (sel) => setState(() => _roleTab = sel.first),
        ),
        const SizedBox(height: 12),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final chip in const [
                ('all', 'All'),
                ('open', 'Open'),
                ('pending', 'Pending'),
                ('accepted', 'Accepted'),
                ('in_progress', 'In progress'),
                ('completed', 'Completed'),
                ('closed', 'Closed'),
              ]) ...[
                ChoiceChip(
                  label: Text(chip.$2),
                  selected: _statusFilter == chip.$1,
                  onSelected: (_) => setState(() => _statusFilter = chip.$1),
                ),
                const SizedBox(width: 8),
              ],
            ],
          ),
        ),
        const SizedBox(height: 16),
        exchangesAsync.when(
          loading: () => Center(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: CircularProgressIndicator(color: c.primary),
            ),
          ),
          error: (_, _) => const SwapEmptyState(
            icon: LucideIcons.wifiOff,
            title: 'Could not load exchanges',
            message: 'Check your connection and try again.',
            isError: true,
          ),
          data: (_) {
            if (filtered.isEmpty) {
              final isReceived = _roleTab == _ExchangeRoleTab.received;
              return SwapEmptyState(
                icon: LucideIcons.arrowLeftRight,
                title: _statusFilter == 'all'
                    ? (isReceived
                          ? 'No requests received yet'
                          : 'No requests sent yet')
                    : 'No matching exchanges',
                message: _statusFilter == 'all'
                    ? (isReceived
                          ? 'When a classmate requests one of your listings, it appears here.'
                          : 'Browse campus offers and tap "Request exchange" to start one.')
                    : 'Try switching the status filter above.',
                actionLabel: _statusFilter != 'all'
                    ? 'Show all'
                    : (isReceived ? 'Post a listing' : 'Browse campus'),
                onAction: () {
                  if (_statusFilter != 'all') {
                    setState(() => _statusFilter = 'all');
                  } else if (isReceived) {
                    context.pushNamed(AppRoutes.newListing);
                  } else {
                    context.goNamed(AppRoutes.browse);
                  }
                },
              );
            }

            return Column(
              children: [
                for (final ex in filtered) ...[
                  _ExchangeListCard(
                    exchange: ex,
                    viewerUid: uid,
                    options: options,
                    meta: meta,
                    onTap: () => context.pushNamed(
                      AppRoutes.exchangeDetail,
                      pathParameters: {'id': ex.id},
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
              ],
            );
          },
        ),
      ],
      ),
    );
  }
}

class _ExchangeListCard extends StatelessWidget {
  const _ExchangeListCard({
    required this.exchange,
    required this.viewerUid,
    required this.options,
    required this.meta,
    required this.onTap,
  });

  final ExchangeModel exchange;
  final String viewerUid;
  final ExchangeOptionsBundle options;
  final ListingMetaBundle meta;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final otherName = exchange.otherNameFor(viewerUid);
    final needsAction = exchange.needsViewerAction(viewerUid);

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CategoryArtTile(
                postId: exchange.listingId,
                categorySlug: exchange.listingCategorySlug,
                isNeed: false,
                listingType: exchange.listingType,
                width: 64,
                height: 64,
                borderRadius: 14,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        ExchangeStatusBadge(
                          status: exchange.status,
                          options: options,
                        ),
                        if (needsAction)
                          const SwapBadge(
                            label: 'Your turn',
                            icon: LucideIcons.sparkles,
                            tone: SwapBadgeTone.warning,
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      exchange.listingTitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${exchange.isOwner(viewerUid) ? 'From' : 'With'} $otherName · ${meta.labelForMode(exchange.mode)}',
                      style: textTheme.bodySmall,
                    ),
                    if (exchange.meeting != null) ...[
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Icon(
                            exchange.meeting!.isInPerson
                                ? LucideIcons.mapPin
                                : LucideIcons.video,
                            size: 13,
                            color: c.textMuted,
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              exchange.meeting!.isInPerson
                                  ? [
                                      exchange.meeting!.spotName ?? 'Campus spot',
                                      if (exchange.meeting!.meetingAt != null)
                                        formatCampusMoment(
                                          exchange.meeting!.meetingAt!,
                                        ),
                                    ].join(' · ')
                                  : 'Online, arranged between you',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: textTheme.bodySmall,
                            ),
                          ),
                        ],
                      ),
                    ],
                    const SizedBox(height: 6),
                    Text(
                      'Updated ${relativeDay(exchange.updatedAt)}',
                      style: SwapTypography.microLabel(c.textMuted),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 4),
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Icon(
                  LucideIcons.chevronRight,
                  size: 18,
                  color: c.textMuted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
