import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/widgets/category_art_tile.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../exchanges/request_exchange_sheet.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import 'dismissed_suggestions_repository.dart';
import 'match_model.dart';

/// Explainable suggestion card (`docs/matching.md` §3, §4, §9).
/// Shows plain-English signal chips and an expandable "Why this suggestion?"
/// breakdown — never a percentage score.
class SuggestionCard extends ConsumerStatefulWidget {
  const SuggestionCard({
    super.key,
    required this.suggestion,
    this.showNeedContext = false,
  });

  final SuggestionItem suggestion;
  final bool showNeedContext;

  @override
  ConsumerState<SuggestionCard> createState() => _SuggestionCardState();
}

class _SuggestionCardState extends ConsumerState<SuggestionCard> {
  bool _showWhy = false;
  bool _dismissing = false;

  Future<void> _dismiss() async {
    final uid = ref.read(currentAuthUserProvider)?.uid;
    if (uid == null || _dismissing) return;

    final needId = widget.suggestion.need.id;
    final listingId = widget.suggestion.listing.id;
    final repo = ref.read(dismissedSuggestionsRepositoryProvider);

    setState(() => _dismissing = true);
    try {
      await repo.dismiss(uid, needId, listingId);
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: const Text('Hidden from this need’s suggestions.'),
            action: SnackBarAction(
              label: 'Undo',
              onPressed: () {
                repo.undoDismiss(uid, needId, listingId);
              },
            ),
          ),
        );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not dismiss suggestion. Try again.'),
        ),
      );
    } finally {
      if (mounted) setState(() => _dismissing = false);
    }
  }

  Future<void> _requestExchange() async {
    final createdId = await showRequestExchangeSheet(
      context,
      listing: widget.suggestion.listing,
    );
    if (createdId != null && mounted) {
      await context.pushNamed(
        AppRoutes.exchangeDetail,
        pathParameters: {'id': createdId},
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;
    final s = widget.suggestion;
    final listing = s.listing;

    return Card(
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (widget.showNeedContext) ...[
              Text(
                s.reasonSentence,
                style: textTheme.labelMedium?.copyWith(color: c.primary),
              ),
              const SizedBox(height: 10),
            ],
            InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => context.pushNamed(
                AppRoutes.listingDetail,
                pathParameters: {'id': listing.id},
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CategoryArtTile(
                    postId: listing.id,
                    categorySlug: listing.categorySlug,
                    isNeed: false,
                    listingType: listing.type,
                    photoBase64: listing.coverPhotoBase64,
                    width: 60,
                    height: 60,
                    borderRadius: 14,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (s.isMutual) ...[
                          const SwapBadge(
                            label: 'Mutual match',
                            icon: LucideIcons.sparkles,
                            tone: SwapBadgeTone.success,
                          ),
                          const SizedBox(height: 6),
                        ],
                        Text(
                          listing.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: textTheme.titleMedium,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          [
                            listing.ownerName,
                            if (listing.ownerCampus != null)
                              listing.ownerCampus!,
                            listing.exchangeModes
                                .map(meta.labelForMode)
                                .join(' · '),
                          ].join(' · '),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            if (s.mutual != null) ...[
              const SizedBox(height: 12),
              SwapNotice(
                tone: SwapNoticeTone.success,
                icon: LucideIcons.arrowLeftRight,
                message: s.mutual!.detail,
              ),
            ],
            const SizedBox(height: 12),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final signal in s.signals)
                  SwapBadge(
                    label: signal.label,
                    icon: _iconForSignal(signal.code),
                    tone: signal.code == 'category' || signal.code == 'mode'
                        ? SwapBadgeTone.info
                        : SwapBadgeTone.neutral,
                  ),
              ],
            ),
            const SizedBox(height: 8),
            TextButton.icon(
              style: TextButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                minimumSize: const Size(0, 36),
              ),
              onPressed: () => setState(() => _showWhy = !_showWhy),
              icon: Icon(
                _showWhy ? LucideIcons.chevronUp : LucideIcons.chevronDown,
                size: 16,
              ),
              label: const Text('Why this suggestion?'),
            ),
            if (_showWhy) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: c.surfaceMuted,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final signal in s.signals) ...[
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Padding(
                            padding: const EdgeInsets.only(top: 3),
                            child: Icon(
                              LucideIcons.check,
                              size: 14,
                              color: c.primary,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              signal.detail,
                              style: textTheme.bodySmall?.copyWith(
                                color: c.text,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 10),
            ],
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(
                  onPressed: _requestExchange,
                  icon: const Icon(LucideIcons.arrowLeftRight, size: 16),
                  label: const Text('Request exchange'),
                ),
                OutlinedButton(
                  onPressed: () => context.pushNamed(
                    AppRoutes.listingDetail,
                    pathParameters: {'id': listing.id},
                  ),
                  child: const Text('View offer'),
                ),
                TextButton(
                  onPressed: _dismissing ? null : _dismiss,
                  child: Text(
                    'Not useful',
                    style: TextStyle(color: c.textMuted),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  IconData _iconForSignal(String code) {
    return switch (code) {
      'category' => LucideIcons.tag,
      'type' => LucideIcons.layers,
      'mode' => LucideIcons.arrowLeftRight,
      'availability' => LucideIcons.clock,
      'recency' => LucideIcons.sparkles,
      'campus' => LucideIcons.mapPin,
      _ => LucideIcons.check,
    };
  }
}
