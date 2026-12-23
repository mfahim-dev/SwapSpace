import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/campus_time.dart';
import '../../core/widgets/category_art_tile.dart';
import '../../core/widgets/swap_avatar.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../exchanges/exchange_model.dart';
import '../exchanges/exchange_repository.dart';
import '../exchanges/request_exchange_sheet.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../reports/report_options_model.dart';
import '../reports/report_sheet.dart';
import '../saved/saved_repository.dart';
import 'listing_model.dart';
import 'listing_repository.dart';

/// Live detail screen for a single Listing (`listings/{id}`) with Hero art
/// transition, `SelectableText`, bookmarking, and full owner CRUD (Edit,
/// Archive/Restore, and permanent Delete).
class ListingDetailScreen extends ConsumerWidget {
  const ListingDetailScreen({super.key, required this.listingId});

  final String listingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final listingAsync = ref.watch(listingDetailProvider(listingId));
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;
    final authUser = ref.watch(currentAuthUserProvider);
    final savedList = ref.watch(mySavedPostsProvider).valueOrNull ?? const [];
    final isSaved = savedList.any((s) => s.postId == listingId);
    final myExchanges =
        ref.watch(myExchangesProvider).valueOrNull ?? const <ExchangeModel>[];
    final openExchange = myExchanges.cast<ExchangeModel?>().firstWhere(
      (e) =>
          e != null &&
          e.listingId == listingId &&
          e.requesterId == authUser?.uid &&
          e.isOpen,
      orElse: () => null,
    );

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(
        title: const Text('Listing'),
        actions: [
          if (authUser != null && listingAsync.valueOrNull != null)
            IconButton(
              tooltip: isSaved ? 'Remove from saved' : 'Save listing',
              onPressed: () => _toggleSave(
                context,
                ref,
                authUser.uid,
                listingAsync.valueOrNull!,
                isSaved,
              ),
              icon: Icon(
                isSaved ? LucideIcons.bookmarkCheck : LucideIcons.bookmark,
                size: 20,
                color: isSaved ? c.primary : c.text,
              ),
            ),
          if (authUser != null &&
              listingAsync.valueOrNull != null &&
              listingAsync.valueOrNull!.ownerId != authUser.uid)
            IconButton(
              tooltip: 'Report listing',
              onPressed: () => showReportSheet(
                context,
                targetType: ReportTargetType.listing,
                targetId: listingAsync.valueOrNull!.id,
                targetLabel: listingAsync.valueOrNull!.title,
              ),
              icon: Icon(LucideIcons.flag, size: 19, color: c.textMuted),
            ),
        ],
      ),
      body: listingAsync.when(
        loading: () => Center(child: CircularProgressIndicator(color: c.primary)),
        error: (_, _) => const Padding(
          padding: EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.wifiOff,
            title: 'Could not load listing',
            message: 'Check your connection and try again.',
            isError: true,
          ),
        ),
        data: (listing) {
          if (listing == null) {
            return Padding(
              padding: const EdgeInsets.all(20),
              child: SwapEmptyState(
                icon: LucideIcons.packageX,
                title: 'Listing not found',
                message: 'This listing may have been deleted.',
                actionLabel: 'Back to Browse',
                onAction: () => context.goNamed(AppRoutes.browse),
              ),
            );
          }

          final isOwn = authUser?.uid == listing.ownerId;
          final availabilityLines = meta.describeAvailability(
            listing.availability,
          );

          return Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 680),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  CategoryArtTile(
                    postId: listing.id,
                    categorySlug: listing.categorySlug,
                    isNeed: false,
                    listingType: listing.type,
                    width: double.infinity,
                    height: 152,
                    borderRadius: 20,
                    heroTag: 'listing-art-${listing.id}',
                  ),
                  const SizedBox(height: 18),
                  Text(
                    listing.categoryName.toUpperCase(),
                    style: SwapTypography.microLabel(c.textMuted),
                  ),
                  const SizedBox(height: 6),
                  SelectableText(
                    listing.title,
                    style: textTheme.headlineLarge,
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      SwapBadge(
                        label: meta.labelForType(listing.type),
                        icon: LucideIcons.package,
                        tone: SwapBadgeTone.info,
                      ),
                      if (listing.isArchived)
                        const SwapBadge(
                          label: 'Archived',
                          icon: LucideIcons.archive,
                          tone: SwapBadgeTone.warning,
                        ),
                      if (listing.condition != null)
                        SwapBadge(
                          label: meta.labelForCondition(listing.condition),
                          icon: LucideIcons.sparkles,
                        ),
                      for (final mode in listing.exchangeModes)
                        SwapBadge(
                          label: meta.labelForMode(mode),
                          icon: LucideIcons.repeat,
                        ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  // Action / Owner card first on phones (DESIGN.md v3 §11.2)
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          InkWell(
                            onTap: () => context.pushNamed(
                              AppRoutes.personProfile,
                              pathParameters: {'uid': listing.ownerId},
                            ),
                            borderRadius: BorderRadius.circular(12),
                            child: Row(
                              children: [
                                SwapAvatar(
                                  name: listing.ownerName,
                                  size: 46,
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        isOwn
                                            ? '${listing.ownerName} (You)'
                                            : listing.ownerName,
                                        style: textTheme.titleMedium,
                                      ),
                                      Text(
                                        [
                                          if (listing.ownerCampus != null)
                                            listing.ownerCampus!,
                                          'Posted ${relativeDay(listing.createdAt)}',
                                        ].join(' · '),
                                        style: textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
                                ),
                                Icon(
                                  LucideIcons.chevronRight,
                                  size: 18,
                                  color: c.textMuted,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 16),
                          if (isOwn) ...[
                            Wrap(
                              spacing: 10,
                              runSpacing: 10,
                              children: [
                                FilledButton.icon(
                                  onPressed: () => context.pushNamed(
                                    AppRoutes.editListing,
                                    pathParameters: {'id': listing.id},
                                  ),
                                  icon: const Icon(LucideIcons.pencil, size: 16),
                                  label: const Text('Edit'),
                                ),
                                OutlinedButton.icon(
                                  onPressed: () => _toggleArchive(
                                    context,
                                    ref,
                                    listing,
                                  ),
                                  icon: Icon(
                                    listing.isArchived
                                        ? LucideIcons.rotateCcw
                                        : LucideIcons.archive,
                                    size: 16,
                                  ),
                                  label: Text(
                                    listing.isArchived ? 'Restore' : 'Archive',
                                  ),
                                ),
                                OutlinedButton.icon(
                                  style: OutlinedButton.styleFrom(
                                    foregroundColor: c.dangerText,
                                    side: BorderSide(color: c.dangerSolid),
                                  ),
                                  onPressed: () => _confirmDelete(
                                    context,
                                    ref,
                                    listing,
                                  ),
                                  icon: Icon(
                                    LucideIcons.trash2,
                                    size: 16,
                                    color: c.dangerText,
                                  ),
                                  label: const Text('Delete'),
                                ),
                              ],
                            ),
                          ] else ...[
                            SizedBox(
                              width: double.infinity,
                              child: FilledButton.icon(
                                onPressed: openExchange != null
                                    ? () => context.pushNamed(
                                        AppRoutes.exchangeDetail,
                                        pathParameters: {'id': openExchange.id},
                                      )
                                    : (listing.isActive
                                        ? () async {
                                            final createdId =
                                                await showRequestExchangeSheet(
                                              context,
                                              listing: listing,
                                            );
                                            if (createdId != null &&
                                                context.mounted) {
                                              await context.pushNamed(
                                                AppRoutes.exchangeDetail,
                                                pathParameters: {
                                                  'id': createdId,
                                                },
                                              );
                                            }
                                          }
                                        : null),
                                icon: const Icon(
                                  LucideIcons.arrowLeftRight,
                                  size: 18,
                                ),
                                label: Text(
                                  openExchange != null
                                      ? 'View open exchange'
                                      : (listing.isActive
                                          ? 'Request exchange'
                                          : 'Listing archived'),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Icon(
                                LucideIcons.fileText,
                                size: 18,
                                color: c.primary,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'About this offer',
                                  style: textTheme.titleLarge,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          SelectableText(
                            listing.description,
                            style: textTheme.bodyLarge,
                          ),
                          if (listing.rightsDeclared) ...[
                            const SizedBox(height: 14),
                            const SwapNotice(
                              tone: SwapNoticeTone.success,
                              message:
                                  'Owner confirmed these are original study notes or shared with permission.',
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Icon(
                                LucideIcons.calendar,
                                size: 18,
                                color: c.primary,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'Usually free on campus',
                                  style: textTheme.titleLarge,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          for (final line in availabilityLines) ...[
                            Text(line, style: textTheme.bodyMedium),
                            const SizedBox(height: 4),
                          ],
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const SwapNotice(
                    tone: SwapNoticeTone.info,
                    title: 'Meeting safely',
                    message:
                        'Campus membership is a signal, not a safety guarantee. Agree on a listed campus spot during campus hours.',
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Future<void> _toggleSave(
    BuildContext context,
    WidgetRef ref,
    String uid,
    Listing listing,
    bool isSaved,
  ) async {
    final repo = ref.read(savedRepositoryProvider);
    if (isSaved) {
      await repo.removeSaved(uid, listing.id);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Removed from saved posts.')),
        );
      }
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
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Saved to your bookmarks.')),
        );
      }
    }
  }

  Future<void> _toggleArchive(
    BuildContext context,
    WidgetRef ref,
    Listing listing,
  ) async {
    final nextStatus = listing.isArchived ? 'active' : 'archived';
    await ref.read(listingRepositoryProvider).setStatus(listing.id, nextStatus);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            nextStatus == 'archived'
                ? 'Listing archived.'
                : 'Listing restored to active.',
          ),
        ),
      );
    }
  }

  Future<void> _confirmDelete(
    BuildContext context,
    WidgetRef ref,
    Listing listing,
  ) async {
    final c = context.colors;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Delete this listing?'),
        content: Text(
          '“${listing.title}” will be permanently removed from Cloud Firestore. This cannot be undone.',
        ),
        actions: [
          OutlinedButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: c.dangerSolid,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    await ref.read(listingRepositoryProvider).deleteListing(listing.id);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Listing deleted.')),
      );
      context.goNamed(AppRoutes.myPosts);
    }
  }
}
