import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../meta/listing_meta_repository.dart';
import '../needs/need_model.dart';
import '../needs/need_repository.dart';
import 'dismissed_suggestions_repository.dart';
import 'match_model.dart';
import 'suggestion_card.dart';

/// `/suggestions`: Explainable campus matches grouped by each of the viewer's
/// open needs (`docs/matching.md` §8).
class SuggestionsScreen extends ConsumerWidget {
  const SuggestionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final myNeedsAsync = ref.watch(myNeedsProvider);
    final myOpenNeeds = (myNeedsAsync.valueOrNull ?? const <Need>[])
        .where((n) => n.isOpen)
        .toList(growable: false);
    final allSuggestions = ref.watch(mySuggestionsProvider);

    final grouped = <String, List<SuggestionItem>>{};
    for (final s in allSuggestions) {
      grouped.putIfAbsent(s.need.id, () => []).add(s);
    }

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(title: const Text('Suggestions')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 680),
          child: myNeedsAsync.when(
            loading: () => Center(
              child: CircularProgressIndicator(color: c.primary),
            ),
            error: (_, _) => const Padding(
              padding: EdgeInsets.all(20),
              child: SwapEmptyState(
                icon: LucideIcons.wifiOff,
                title: 'Could not load suggestions',
                message: 'Check your connection and try again.',
                isError: true,
              ),
            ),
            data: (_) {
              if (myOpenNeeds.isEmpty) {
                return Padding(
                  padding: const EdgeInsets.all(20),
                  child: SwapEmptyState(
                    icon: LucideIcons.sparkles,
                    title: 'Post a need to get suggestions',
                    message:
                        'When you post what book, lab kit, notes, or tutoring help you need, matching offers on campus appear here automatically.',
                    actionLabel: 'Post a need',
                    onAction: () => context.pushNamed(AppRoutes.newNeed),
                  ),
                );
              }

              if (allSuggestions.isEmpty) {
                return Padding(
                  padding: const EdgeInsets.all(20),
                  child: SwapEmptyState(
                    icon: LucideIcons.compass,
                    title: 'No matching offers yet',
                    message:
                        'None of the active campus listings match your open needs’ category and exchange mode yet. You can still browse everything on campus.',
                    actionLabel: 'Browse campus',
                    onAction: () => context.goNamed(AppRoutes.browse),
                  ),
                );
              }

              return RefreshIndicator(
                onRefresh: () => ref.refresh(listingMetaProvider.future),
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  Text(
                    'EXPLAINABLE MATCHES',
                    style: SwapTypography.microLabel(c.textMuted),
                  ),
                  const SizedBox(height: 6),
                  Text('Suggested for you', style: textTheme.headlineLarge),
                  const SizedBox(height: 6),
                  Text(
                    'Offers from classmates that match your open needs. Nothing is sent until you tap Request exchange.',
                    style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
                  ),
                  const SizedBox(height: 20),
                  for (final need in myOpenNeeds)
                    if ((grouped[need.id] ?? const []).isNotEmpty) ...[
                      Row(
                        children: [
                          Expanded(
                            child: InkWell(
                              borderRadius: BorderRadius.circular(8),
                              onTap: () => context.pushNamed(
                                AppRoutes.needDetail,
                                pathParameters: {'id': need.id},
                              ),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(vertical: 4),
                                child: Text(
                                  'For “${need.title}”',
                                  style: textTheme.titleLarge,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          SwapBadge(
                            label: '${grouped[need.id]!.length}',
                            icon: LucideIcons.sparkles,
                            tone: SwapBadgeTone.need,
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      for (final suggestion in grouped[need.id]!) ...[
                        SuggestionCard(suggestion: suggestion),
                        const SizedBox(height: 12),
                      ],
                      const SizedBox(height: 10),
                    ],
                ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
