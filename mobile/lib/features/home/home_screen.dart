import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_theme.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/display_email.dart';
import '../../core/widgets/post_card.dart';
import '../../core/widgets/swap_avatar.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../exchanges/exchange_model.dart';
import '../exchanges/exchange_options_model.dart';
import '../exchanges/exchange_options_repository.dart';
import '../exchanges/exchange_repository.dart';
import '../exchanges/exchange_status_badge.dart';
import '../listings/listing_repository.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../needs/need_repository.dart';
import '../profile/profile_repository.dart';
import '../saved/saved_repository.dart';
import '../suggestions/dismissed_suggestions_repository.dart';
import '../suggestions/suggestion_card.dart';

/// HOME-01: Live campus dashboard powered by Cloud Firestore streams +
/// SwapSpace Express API metadata.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(currentAuthUserProvider);
    final profile = ref.watch(myProfileProvider).valueOrNull;
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;

    final listingsAsync = ref.watch(activeListingsProvider);
    final myListings = ref.watch(myListingsProvider).valueOrNull ?? const [];
    final myNeeds = ref.watch(myNeedsProvider).valueOrNull ?? const [];
    final savedPosts = ref.watch(mySavedPostsProvider).valueOrNull ?? const [];
    final myExchanges =
        ref.watch(myExchangesProvider).valueOrNull ?? const <ExchangeModel>[];
    final exchangeOptions =
        ref.watch(exchangeOptionsProvider).valueOrNull ??
        ExchangeOptionsBundle.fallback;
    final uid = authUser?.uid ?? '';
    final openExchangesCount = myExchanges.where((e) => e.isOpen).length;
    final actionNeededExchanges = myExchanges
        .where((e) => e.needsViewerAction(uid))
        .toList(growable: false);
    final suggestions = ref.watch(mySuggestionsProvider);

    final myActiveCount = myListings.where((l) => l.isActive).length +
        myNeeds.where((n) => n.isOpen).length;
    final savedIds = savedPosts.map((s) => s.postId).toSet();

    final displayName = profile?.effectiveName ??
        authUser?.displayName ??
        (authUser != null ? emailName(authUser.email) : 'Student');
    final formattedEmail =
        authUser != null ? displayEmail(authUser.email) : '';

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 680;
        return RefreshIndicator(
          onRefresh: () async {
            await Future.wait([
              ref.refresh(listingMetaProvider.future),
              ref.refresh(exchangeOptionsProvider.future),
            ]);
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
          children: [
            Row(
              children: [
                SwapAvatar(
                  name: displayName,
                  photoBase64: profile?.photoBase64,
                  size: 56,
                  onEditTap: () => context.pushNamed(AppRoutes.profile),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        displayName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: textTheme.headlineMedium,
                      ),
                      if (formattedEmail.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        SelectableText(
                          formattedEmail,
                          style: textTheme.bodySmall,
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
            if (profile != null && !profile.isComplete) ...[
              const SizedBox(height: 16),
              SwapNotice(
                tone: SwapNoticeTone.info,
                title: 'Finish your profile to post',
                message:
                    'Add your campus so classmates know where on campus you can meet.',
                action: TextButton(
                  onPressed: () => context.pushNamed(AppRoutes.profile),
                  child: const Text('Set up my profile'),
                ),
              ),
            ],
            const SizedBox(height: 20),
            // Three equal separate cards in one row (DESIGN.md v3 §14, 2026-11-20)
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: _OverviewTile(
                      count: myActiveCount,
                      label: 'Your posts',
                      highlighted: myActiveCount > 0,
                      onTap: () => context.goNamed(AppRoutes.myPosts),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _OverviewTile(
                      count: openExchangesCount,
                      label: 'Exchanges',
                      highlighted: actionNeededExchanges.isNotEmpty,
                      onTap: () => context.goNamed(AppRoutes.exchanges),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _OverviewTile(
                      count: savedPosts.length,
                      label: 'Saved',
                      onTap: () => context.pushNamed(AppRoutes.saved),
                    ),
                  ),
                ],
              ),
            ),
            if (actionNeededExchanges.isNotEmpty) ...[
              const SizedBox(height: 24),
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                runSpacing: 4,
                children: [
                  Text('Needs your action', style: textTheme.headlineMedium),
                  TextButton(
                    onPressed: () => context.goNamed(AppRoutes.exchanges),
                    child: const Text('All exchanges →'),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              for (final ex in actionNeededExchanges.take(3)) ...[
                Card(
                  clipBehavior: Clip.antiAlias,
                  child: ListTile(
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 8,
                    ),
                    title: Text(
                      ex.listingTitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleSmall,
                    ),
                    subtitle: Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          ExchangeStatusBadge(
                            status: ex.status,
                            options: exchangeOptions,
                          ),
                          Text(
                            ex.otherNameFor(uid),
                            style: textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    trailing: Icon(
                      LucideIcons.chevronRight,
                      size: 18,
                      color: c.textMuted,
                    ),
                    onTap: () => context.pushNamed(
                      AppRoutes.exchangeDetail,
                      pathParameters: {'id': ex.id},
                    ),
                  ),
                ),
                const SizedBox(height: 8),
              ],
            ],
            if (suggestions.isNotEmpty) ...[
              const SizedBox(height: 24),
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                runSpacing: 4,
                children: [
                  Text('Suggested for you', style: textTheme.headlineMedium),
                  TextButton(
                    onPressed: () => context.pushNamed(AppRoutes.suggestions),
                    child: const Text('All suggestions →'),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              for (final suggestion in suggestions.take(2)) ...[
                SuggestionCard(
                  suggestion: suggestion,
                  showNeedContext: true,
                ),
                const SizedBox(height: 10),
              ],
            ],
            const SizedBox(height: 28),
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 4,
              children: [
                Text('New on campus', style: textTheme.headlineMedium),
                TextButton(
                  onPressed: () => context.goNamed(AppRoutes.browse),
                  child: const Text('Browse all →'),
                ),
              ],
            ),
            const SizedBox(height: 12),
            listingsAsync.when(
              loading: () => Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: CircularProgressIndicator(color: c.primary),
                ),
              ),
              error: (_, _) => const SwapEmptyState(
                icon: LucideIcons.wifiOff,
                title: 'Could not load listings',
                message:
                    'Check your internet connection or Firebase configuration.',
                isError: true,
              ),
              data: (items) {
                if (items.isEmpty) {
                  return SwapEmptyState(
                    icon: LucideIcons.packagePlus,
                    title: 'Nothing posted yet',
                    message:
                        'Be the first to offer a book, lab kit, original notes, or skill on campus.',
                    actionLabel: 'Post something',
                    onAction: () => context.goNamed(AppRoutes.post),
                  );
                }

                final recent = items.take(6).toList(growable: false);
                if (isWide) {
                  return GridView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      crossAxisSpacing: 12,
                      mainAxisSpacing: 12,
                      mainAxisExtent: 158,
                    ),
                    itemCount: recent.length,
                    itemBuilder: (context, index) {
                      final listing = recent[index];
                      return PostCard.listing(
                        listing: listing,
                        meta: meta,
                        isOwn: authUser?.uid == listing.ownerId,
                        isSaved: savedIds.contains(listing.id),
                        heroPrefix: 'home-listing',
                        onTap: () => context.pushNamed(
                          AppRoutes.listingDetail,
                          pathParameters: {'id': listing.id},
                        ),
                      );
                    },
                  );
                }

                return Column(
                  children: [
                    for (final listing in recent) ...[
                      PostCard.listing(
                        listing: listing,
                        meta: meta,
                        isOwn: authUser?.uid == listing.ownerId,
                        isSaved: savedIds.contains(listing.id),
                        heroPrefix: 'home-listing',
                        onTap: () => context.pushNamed(
                          AppRoutes.listingDetail,
                          pathParameters: {'id': listing.id},
                        ),
                      ),
                      const SizedBox(height: 10),
                    ],
                  ],
                );
              },
            ),
            if (meta.fromLiveApi) ...[
              const SizedBox(height: 12),
              const Align(
                alignment: Alignment.centerLeft,
                child: SwapBadge(
                  label: 'Categories & rules synced from SwapSpace API',
                  icon: LucideIcons.globe,
                  tone: SwapBadgeTone.info,
                ),
              ),
            ],
          ],
          ),
        );
      },
    );
  }
}

class _OverviewTile extends StatelessWidget {
  const _OverviewTile({
    required this.count,
    required this.label,
    required this.onTap,
    this.highlighted = false,
  });

  final int count;
  final String label;
  final VoidCallback onTap;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: highlighted ? c.primarySoft : c.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
        side: BorderSide(color: highlighted ? c.brand : c.border),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 14),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(
                '$count',
                style: SwapTypography.tabularNumber(
                  highlighted ? c.primary : c.text,
                  size: 26,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: highlighted ? c.primary : c.textMuted,
                    ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
