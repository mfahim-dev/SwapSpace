import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/post_card.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../listings/listing_repository.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../needs/need_repository.dart';

/// Manage your own Listings (Active | Archived) and Needs (Open | Closed).
class MyPostsScreen extends ConsumerStatefulWidget {
  const MyPostsScreen({super.key});

  @override
  ConsumerState<MyPostsScreen> createState() => _MyPostsScreenState();
}

class _MyPostsScreenState extends ConsumerState<MyPostsScreen> {
  bool _showNeeds = false;
  bool _showInactive = false;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;

    final listingsAsync = ref.watch(myListingsProvider);
    final needsAsync = ref.watch(myNeedsProvider);

    final listings = (listingsAsync.valueOrNull ?? const [])
        .where((l) => _showInactive ? l.isArchived : l.isActive)
        .toList(growable: false);
    final needs = (needsAsync.valueOrNull ?? const [])
        .where((n) => _showInactive ? n.isClosed : n.isOpen)
        .toList(growable: false);

    final isLoading =
        _showNeeds ? needsAsync.isLoading : listingsAsync.isLoading;

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
      children: [
        Text('YOUR ACTIVITY', style: SwapTypography.microLabel(c.textMuted)),
        const SizedBox(height: 4),
        Text('My posts', style: textTheme.headlineLarge),
        const SizedBox(height: 16),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: c.surfaceMuted,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _TabPill(
                    label: 'Listings',
                    selected: !_showNeeds,
                    onTap: () => setState(() => _showNeeds = false),
                  ),
                  _TabPill(
                    label: 'Needs',
                    selected: _showNeeds,
                    onTap: () => setState(() => _showNeeds = true),
                  ),
                ],
              ),
            ),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: Text(_showNeeds ? 'Open' : 'Active'),
                  selected: !_showInactive,
                  onSelected: (_) => setState(() => _showInactive = false),
                  selectedColor: c.brand,
                  backgroundColor: c.surface,
                  showCheckmark: false,
                  labelStyle: textTheme.labelSmall?.copyWith(
                    color: !_showInactive ? c.onBrand : c.text,
                  ),
                  shape: StadiumBorder(
                    side: BorderSide(
                      color: !_showInactive ? c.brand : c.borderStrong,
                    ),
                  ),
                ),
                ChoiceChip(
                  label: Text(_showNeeds ? 'Closed' : 'Archived'),
                  selected: _showInactive,
                  onSelected: (_) => setState(() => _showInactive = true),
                  selectedColor: c.brand,
                  backgroundColor: c.surface,
                  showCheckmark: false,
                  labelStyle: textTheme.labelSmall?.copyWith(
                    color: _showInactive ? c.onBrand : c.text,
                  ),
                  shape: StadiumBorder(
                    side: BorderSide(
                      color: _showInactive ? c.brand : c.borderStrong,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (isLoading)
          Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: CircularProgressIndicator(color: c.primary),
            ),
          )
        else if (!_showNeeds && listings.isEmpty)
          SwapEmptyState(
            icon: LucideIcons.package,
            title: _showInactive ? 'No archived listings' : 'No active listings',
            message: _showInactive
                ? 'Listings you archive stay here in case you want to restore them.'
                : 'Offer a textbook, lab kit, notes, or skill to help someone on campus.',
            actionLabel: _showInactive ? null : 'Offer something',
            onAction: _showInactive
                ? null
                : () => context.pushNamed(AppRoutes.newListing),
          )
        else if (_showNeeds && needs.isEmpty)
          SwapEmptyState(
            icon: LucideIcons.search,
            title: _showInactive ? 'No closed needs' : 'No open needs',
            message: _showInactive
                ? 'Needs you close appear here.'
                : 'Post what you need so matching offers on campus can find you.',
            actionLabel: _showInactive ? null : 'Ask for something',
            onAction: _showInactive
                ? null
                : () => context.pushNamed(AppRoutes.newNeed),
          )
        else if (!_showNeeds)
          for (final item in listings) ...[
            PostCard.listing(
              listing: item,
              meta: meta,
              isOwn: true,
              heroPrefix: 'mine-listing',
              onTap: () => context.pushNamed(
                AppRoutes.listingDetail,
                pathParameters: {'id': item.id},
              ),
            ),
            const SizedBox(height: 10),
          ]
        else
          for (final item in needs) ...[
            PostCard.need(
              need: item,
              meta: meta,
              isOwn: true,
              heroPrefix: 'mine-need',
              onTap: () => context.pushNamed(
                AppRoutes.needDetail,
                pathParameters: {'id': item.id},
              ),
            ),
            const SizedBox(height: 10),
          ],
      ],
    );
  }
}

class _TabPill extends StatelessWidget {
  const _TabPill({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
        decoration: BoxDecoration(
          color: selected ? c.surface : Colors.transparent,
          borderRadius: BorderRadius.circular(999),
          border: selected ? Border.all(color: c.border) : null,
        ),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: selected ? c.text : c.textMuted,
              ),
        ),
      ),
    );
  }
}
