import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/availability_picker.dart';
import '../../core/widgets/post_card.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../listings/listing_model.dart';
import '../listings/listing_repository.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../needs/need_model.dart';
import '../needs/need_repository.dart';
import '../saved/saved_repository.dart';
import 'browse_filters.dart';

enum _BrowseKind { listings, needs }

/// BRW-01: Live search, filter, and sort across campus Listings and Needs
/// streamed from Cloud Firestore with filter options from Express API.
class BrowseScreen extends ConsumerStatefulWidget {
  const BrowseScreen({super.key});

  @override
  ConsumerState<BrowseScreen> createState() => _BrowseScreenState();
}

class _BrowseScreenState extends ConsumerState<BrowseScreen> {
  final _searchController = TextEditingController();
  _BrowseKind _kind = _BrowseKind.listings;
  BrowseFilters _filters = BrowseFilters.empty;

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _clearAll() {
    _searchController.clear();
    setState(() => _filters = BrowseFilters.empty);
  }

  Future<void> _openFiltersSheet(ListingMetaBundle meta) async {
    final updated = await showModalBottomSheet<BrowseFilters>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _FiltersSheet(initial: _filters, meta: meta),
    );
    if (updated != null && mounted) {
      setState(() => _filters = updated);
    }
  }

  Future<void> _toggleSaveListing(
    String uid,
    Listing listing,
    bool isSaved,
  ) async {
    final repo = ref.read(savedRepositoryProvider);
    if (isSaved) {
      await repo.removeSaved(uid, listing.id);
    } else {
      await repo.savePost(
        uid,
        SavedPost(
          postId: listing.id,
          kind: 'listing',
          title: listing.title,
          categorySlug: listing.categorySlug,
          categoryName: listing.categoryName,
          savedAt: DateTime.now().toUtc(),
        ),
      );
    }
  }

  Future<void> _toggleSaveNeed(String uid, Need need, bool isSaved) async {
    final repo = ref.read(savedRepositoryProvider);
    if (isSaved) {
      await repo.removeSaved(uid, need.id);
    } else {
      await repo.savePost(
        uid,
        SavedPost(
          postId: need.id,
          kind: 'need',
          title: need.title,
          categorySlug: need.categorySlug,
          categoryName: need.categoryName,
          savedAt: DateTime.now().toUtc(),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(currentAuthUserProvider);
    final metaAsync = ref.watch(listingMetaProvider);
    final meta = metaAsync.valueOrNull ?? ListingMetaBundle.fallback;
    final savedIds = (ref.watch(mySavedPostsProvider).valueOrNull ?? const [])
        .map((s) => s.postId)
        .toSet();

    final listingsLimit = ref.watch(listingsLimitProvider);
    final needsLimit = ref.watch(needsLimitProvider);
    final rawListingsCount =
        ref.watch(allListingsProvider).valueOrNull?.length ?? 0;
    final rawNeedsCount = ref.watch(allNeedsProvider).valueOrNull?.length ?? 0;

    final listingsAsync = ref.watch(activeListingsProvider);
    final needsAsync = ref.watch(openNeedsProvider);

    final filteredListings = filterAndSortListings(
      listingsAsync.valueOrNull ?? const [],
      _filters,
    );
    final filteredNeeds = filterAndSortNeeds(
      needsAsync.valueOrNull ?? const [],
      _filters,
    );

    final isLoading = _kind == _BrowseKind.listings
        ? listingsAsync.isLoading
        : needsAsync.isLoading;
    final hasError = _kind == _BrowseKind.listings
        ? listingsAsync.hasError
        : needsAsync.hasError;
    final resultCount = _kind == _BrowseKind.listings
        ? filteredListings.length
        : filteredNeeds.length;
    final canLoadMore = _kind == _BrowseKind.listings
        ? rawListingsCount >= listingsLimit
        : rawNeedsCount >= needsLimit;
    final showOfflineMetaBanner = !metaAsync.isLoading && !meta.fromLiveApi;

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 680;
        return RefreshIndicator(
          onRefresh: () => ref.refresh(listingMetaProvider.future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
          children: [
            Text(
              'CAMPUS CATALOGUE',
              style: SwapTypography.microLabel(c.textMuted),
            ),
            const SizedBox(height: 4),
            Text('Browse', style: textTheme.headlineLarge),
            if (showOfflineMetaBanner) ...[
              const SizedBox(height: 12),
              SwapNotice(
                tone: SwapNoticeTone.info,
                icon: LucideIcons.wifiOff,
                message:
                    'Using cached campus categories while the server wakes up.',
                action: TextButton(
                  onPressed: () => ref.invalidate(listingMetaProvider),
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    minimumSize: const Size(0, 36),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: const Text('Retry'),
                ),
              ),
            ],
            const SizedBox(height: 14),
            // Pill search bar (DESIGN.md v3 §6.5)
            TextField(
              controller: _searchController,
              onChanged: (v) {
                setState(() => _filters = _filters.copyWith(query: v));
              },
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: _kind == _BrowseKind.listings
                    ? 'Search books, lab kits, notes, skills…'
                    : 'Search campus needs…',
                prefixIcon: Icon(LucideIcons.search, size: 18, color: c.textMuted),
                suffixIcon: _filters.query.isNotEmpty
                    ? IconButton(
                        tooltip: 'Clear search',
                        onPressed: () {
                          _searchController.clear();
                          setState(
                            () => _filters = _filters.copyWith(query: ''),
                          );
                        },
                        icon: Icon(LucideIcons.x, size: 18, color: c.textMuted),
                      )
                    : null,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(999),
                  borderSide: BorderSide(color: c.borderStrong),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(999),
                  borderSide: BorderSide(color: c.borderStrong),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(999),
                  borderSide: BorderSide(color: c.primary, width: 2),
                ),
              ),
            ),
            const SizedBox(height: 14),
            // Toolbar: Listings | Needs segmented switch + Filters sheet button
            Wrap(
              spacing: 10,
              runSpacing: 10,
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                _SegmentedToggle(
                  leftLabel: 'Listings',
                  rightLabel: 'Needs',
                  isRightSelected: _kind == _BrowseKind.needs,
                  onChanged: (isNeeds) {
                    setState(
                      () => _kind =
                          isNeeds ? _BrowseKind.needs : _BrowseKind.listings,
                    );
                  },
                ),
                Wrap(
                  spacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => _openFiltersSheet(meta),
                      icon: const Icon(LucideIcons.slidersHorizontal, size: 16),
                      label: Text(
                        _filters.activeFilterCount > 0
                            ? 'Filters (${_filters.activeFilterCount})'
                            : 'Filters',
                      ),
                    ),
                    if (_filters.hasAny)
                      TextButton(
                        onPressed: _clearAll,
                        child: const Text('Clear all'),
                      ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 14),
            // Count + Sort row
            Wrap(
              spacing: 8,
              runSpacing: 8,
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  '$resultCount ${_kind == _BrowseKind.listings ? (resultCount == 1 ? 'listing' : 'listings') : (resultCount == 1 ? 'need' : 'needs')}',
                  style: textTheme.bodySmall?.copyWith(
                    fontWeight: FontWeight.w600,
                    color: c.textMuted,
                  ),
                ),
                if (resultCount > 0)
                  Wrap(
                    spacing: 6,
                    children: [
                      for (final sortOpt in meta.sorts)
                        ChoiceChip(
                          label: Text(sortOpt.label),
                          selected: _filters.sort == sortOpt.value,
                          onSelected: (_) {
                            setState(
                              () => _filters = _filters.copyWith(
                                sort: sortOpt.value,
                              ),
                            );
                          },
                          selectedColor: c.brand,
                          backgroundColor: c.surface,
                          showCheckmark: false,
                          labelStyle: textTheme.labelSmall?.copyWith(
                            color: _filters.sort == sortOpt.value
                                ? c.onBrand
                                : c.text,
                          ),
                          shape: StadiumBorder(
                            side: BorderSide(
                              color: _filters.sort == sortOpt.value
                                  ? c.brand
                                  : c.borderStrong,
                            ),
                          ),
                        ),
                    ],
                  ),
              ],
            ),
            const SizedBox(height: 14),
            if (isLoading)
              Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: CircularProgressIndicator(color: c.primary),
                ),
              )
            else if (hasError)
              const SwapEmptyState(
                icon: LucideIcons.wifiOff,
                title: 'Could not load posts',
                message: 'Check your connection and try again.',
                isError: true,
              )
            else if (resultCount == 0)
              SwapEmptyState(
                icon: _filters.hasAny
                    ? LucideIcons.searchX
                    : LucideIcons.packageOpen,
                title: _filters.hasAny
                    ? 'No matching posts'
                    : _kind == _BrowseKind.listings
                        ? 'No listings yet'
                        : 'No needs yet',
                message: _filters.hasAny
                    ? 'Try clearing a filter or searching with fewer words.'
                    : 'Be the first to share an item, notes, skill, or need on campus.',
                actionLabel: _filters.hasAny ? 'Clear filters' : 'Post something',
                onAction: _filters.hasAny
                    ? _clearAll
                    : () => context.goNamed(AppRoutes.post),
              )
            else if (_kind == _BrowseKind.listings)
              _ResponsivePostGrid(
                isWide: isWide,
                itemCount: filteredListings.length,
                itemBuilder: (context, i) {
                  final item = filteredListings[i];
                  final saved = savedIds.contains(item.id);
                  return PostCard.listing(
                    listing: item,
                    meta: meta,
                    isOwn: authUser?.uid == item.ownerId,
                    isSaved: saved,
                    onToggleSave: authUser == null
                        ? null
                        : () => _toggleSaveListing(authUser.uid, item, saved),
                    onTap: () => context.pushNamed(
                      AppRoutes.listingDetail,
                      pathParameters: {'id': item.id},
                    ),
                  );
                },
              )
            else
              _ResponsivePostGrid(
                isWide: isWide,
                itemCount: filteredNeeds.length,
                itemBuilder: (context, i) {
                  final item = filteredNeeds[i];
                  final saved = savedIds.contains(item.id);
                  return PostCard.need(
                    need: item,
                    meta: meta,
                    isOwn: authUser?.uid == item.ownerId,
                    isSaved: saved,
                    onToggleSave: authUser == null
                        ? null
                        : () => _toggleSaveNeed(authUser.uid, item, saved),
                    onTap: () => context.pushNamed(
                      AppRoutes.needDetail,
                      pathParameters: {'id': item.id},
                    ),
                  );
                },
              ),
            if (!isLoading && !hasError && canLoadMore) ...[
              const SizedBox(height: 16),
              Center(
                child: OutlinedButton.icon(
                  onPressed: () {
                    if (_kind == _BrowseKind.listings) {
                      ref.read(listingsLimitProvider.notifier).loadMore();
                    } else {
                      ref.read(needsLimitProvider.notifier).loadMore();
                    }
                  },
                  icon: const Icon(LucideIcons.chevronDown, size: 18),
                  label: const Text('Load more'),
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

class _ResponsivePostGrid extends StatelessWidget {
  const _ResponsivePostGrid({
    required this.isWide,
    required this.itemCount,
    required this.itemBuilder,
  });

  final bool isWide;
  final int itemCount;
  final IndexedWidgetBuilder itemBuilder;

  @override
  Widget build(BuildContext context) {
    if (isWide) {
      return GridView.builder(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          crossAxisSpacing: 12,
          mainAxisSpacing: 12,
          mainAxisExtent: 162,
        ),
        itemCount: itemCount,
        itemBuilder: itemBuilder,
      );
    }
    return Column(
      children: [
        for (var i = 0; i < itemCount; i++) ...[
          itemBuilder(context, i),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _SegmentedToggle extends StatelessWidget {
  const _SegmentedToggle({
    required this.leftLabel,
    required this.rightLabel,
    required this.isRightSelected,
    required this.onChanged,
  });

  final String leftLabel;
  final String rightLabel;
  final bool isRightSelected;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: c.surfaceMuted,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _SegmentPill(
            label: leftLabel,
            selected: !isRightSelected,
            onTap: () => onChanged(false),
          ),
          _SegmentPill(
            label: rightLabel,
            selected: isRightSelected,
            onTap: () => onChanged(true),
          ),
        ],
      ),
    );
  }
}

class _SegmentPill extends StatelessWidget {
  const _SegmentPill({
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

class _FiltersSheet extends StatefulWidget {
  const _FiltersSheet({
    required this.initial,
    required this.meta,
  });

  final BrowseFilters initial;
  final ListingMetaBundle meta;

  @override
  State<_FiltersSheet> createState() => _FiltersSheetState();
}

class _FiltersSheetState extends State<_FiltersSheet> {
  late BrowseFilters _draft;

  @override
  void initState() {
    super.initState();
    _draft = widget.initial;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final meta = widget.meta;
    final allowedModes = meta.allowedModesForTypes(_draft.types);

    return SafeArea(
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.78,
        maxChildSize: 0.92,
        minChildSize: 0.5,
        builder: (context, scrollController) {
          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 12, 8),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Filters', style: textTheme.headlineSmall),
                    TextButton(
                      onPressed: () {
                        setState(
                          () => _draft = BrowseFilters(
                            query: _draft.query,
                            sort: _draft.sort,
                          ),
                        );
                      },
                      child: const Text('Clear all'),
                    ),
                  ],
                ),
              ),
              const Divider(),
              Expanded(
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.all(20),
                  children: [
                    Text('Category', style: textTheme.titleSmall),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String?>(
                      initialValue: meta.categories.any(
                        (cat) => cat.slug == _draft.categorySlug,
                      )
                          ? _draft.categorySlug
                          : null,
                      isExpanded: true,
                      items: [
                        const DropdownMenuItem<String?>(
                          value: null,
                          child: Text('All categories'),
                        ),
                        for (final cat in meta.categories)
                          DropdownMenuItem<String?>(
                            value: cat.slug,
                            child: Text(
                              cat.name,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                      ],
                      onChanged: (slug) {
                        setState(
                          () => _draft = slug == null
                              ? _draft.copyWith(clearCategory: true)
                              : _draft.copyWith(categorySlug: slug),
                        );
                      },
                    ),
                    const SizedBox(height: 20),
                    Text('Type', style: textTheme.titleSmall),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final t in meta.types)
                          FilterChip(
                            label: Text(t.label),
                            selected: _draft.types.contains(t.value),
                            onSelected: (on) {
                              final nextTypes = {..._draft.types};
                              if (on) {
                                nextTypes.add(t.value);
                              } else {
                                nextTypes.remove(t.value);
                              }
                              final validModes = meta
                                  .allowedModesForTypes(nextTypes)
                                  .map((m) => m.value)
                                  .toSet();
                              setState(() {
                                _draft = _draft.copyWith(
                                  types: nextTypes,
                                  modes: _draft.modes
                                      .where(validModes.contains)
                                      .toSet(),
                                );
                              });
                            },
                            selectedColor: c.brand,
                            backgroundColor: c.surface,
                            checkmarkColor: c.onBrand,
                            labelStyle: textTheme.labelMedium?.copyWith(
                              color: _draft.types.contains(t.value)
                                  ? c.onBrand
                                  : c.text,
                            ),
                            shape: StadiumBorder(
                              side: BorderSide(
                                color: _draft.types.contains(t.value)
                                    ? c.brand
                                    : c.borderStrong,
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 20),
                    Text('Exchange mode', style: textTheme.titleSmall),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final m in allowedModes)
                          FilterChip(
                            label: Text(m.label),
                            selected: _draft.modes.contains(m.value),
                            onSelected: (on) {
                              final next = {..._draft.modes};
                              if (on) {
                                next.add(m.value);
                              } else {
                                next.remove(m.value);
                              }
                              setState(() => _draft = _draft.copyWith(modes: next));
                            },
                            selectedColor: c.brand,
                            backgroundColor: c.surface,
                            checkmarkColor: c.onBrand,
                            labelStyle: textTheme.labelMedium?.copyWith(
                              color: _draft.modes.contains(m.value)
                                  ? c.onBrand
                                  : c.text,
                            ),
                            shape: StadiumBorder(
                              side: BorderSide(
                                color: _draft.modes.contains(m.value)
                                    ? c.brand
                                    : c.borderStrong,
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 20),
                    Text('Availability', style: textTheme.titleSmall),
                    const SizedBox(height: 10),
                    AvailabilityPicker(
                      meta: meta,
                      selected: _draft.availability.toList(growable: false),
                      onChanged: (slots) {
                        setState(
                          () => _draft = _draft.copyWith(
                            availability: slots.toSet(),
                          ),
                        );
                      },
                    ),
                  ],
                ),
              ),
              const Divider(),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () => Navigator.of(context).pop(_draft),
                    child: const Text('Apply filters'),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
