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
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../reports/report_options_model.dart';
import '../reports/report_sheet.dart';
import '../saved/saved_repository.dart';
import '../suggestions/dismissed_suggestions_repository.dart';
import '../suggestions/suggestion_card.dart';
import 'need_model.dart';
import 'need_repository.dart';

/// Live detail screen for a single Need (`needs/{id}`) with coral Hero art,
/// `SelectableText`, bookmarking, and full owner CRUD (Edit, Close/Reopen, Delete).
class NeedDetailScreen extends ConsumerWidget {
  const NeedDetailScreen({super.key, required this.needId});

  final String needId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final needAsync = ref.watch(needDetailProvider(needId));
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;
    final authUser = ref.watch(currentAuthUserProvider);
    final savedList = ref.watch(mySavedPostsProvider).valueOrNull ?? const [];
    final isSaved = savedList.any((s) => s.postId == needId);

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(
        title: const Text('Need'),
        actions: [
          if (authUser != null && needAsync.valueOrNull != null)
            IconButton(
              tooltip: isSaved ? 'Remove from saved' : 'Save need',
              onPressed: () => _toggleSave(
                context,
                ref,
                authUser.uid,
                needAsync.valueOrNull!,
                isSaved,
              ),
              icon: Icon(
                isSaved ? LucideIcons.bookmarkCheck : LucideIcons.bookmark,
                size: 20,
                color: isSaved ? c.primary : c.text,
              ),
            ),
          if (authUser != null &&
              needAsync.valueOrNull != null &&
              needAsync.valueOrNull!.ownerId != authUser.uid)
            IconButton(
              tooltip: 'Report need',
              onPressed: () => showReportSheet(
                context,
                targetType: ReportTargetType.need,
                targetId: needAsync.valueOrNull!.id,
                targetLabel: needAsync.valueOrNull!.title,
              ),
              icon: Icon(LucideIcons.flag, size: 19, color: c.textMuted),
            ),
        ],
      ),
      body: needAsync.when(
        loading: () => Center(child: CircularProgressIndicator(color: c.primary)),
        error: (_, _) => const Padding(
          padding: EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.wifiOff,
            title: 'Could not load need',
            message: 'Check your connection and try again.',
            isError: true,
          ),
        ),
        data: (need) {
          if (need == null) {
            return Padding(
              padding: const EdgeInsets.all(20),
              child: SwapEmptyState(
                icon: LucideIcons.searchX,
                title: 'Need not found',
                message: 'This need may have been deleted.',
                actionLabel: 'Back to Browse',
                onAction: () => context.goNamed(AppRoutes.browse),
              ),
            );
          }

          final isOwn = authUser?.uid == need.ownerId;
          final availabilityLines = meta.describeAvailability(need.availability);
          final suggestions = isOwn && need.isOpen
              ? ref.watch(suggestionsForNeedProvider(need.id))
              : const [];

          return Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 680),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  CategoryArtTile(
                    postId: need.id,
                    categorySlug: need.categorySlug,
                    isNeed: true,
                    width: double.infinity,
                    height: 152,
                    borderRadius: 20,
                    heroTag: 'need-art-${need.id}',
                  ),
                  const SizedBox(height: 18),
                  Text(
                    need.categoryName.toUpperCase(),
                    style: SwapTypography.microLabel(c.textMuted),
                  ),
                  const SizedBox(height: 6),
                  SelectableText(need.title, style: textTheme.headlineLarge),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      const SwapBadge(
                        label: 'Need',
                        icon: LucideIcons.search,
                        tone: SwapBadgeTone.need,
                      ),
                      if (need.isClosed)
                        const SwapBadge(
                          label: 'Closed',
                          icon: LucideIcons.archive,
                          tone: SwapBadgeTone.warning,
                        ),
                      for (final type in need.desiredTypes)
                        SwapBadge(
                          label: meta.labelForType(type),
                          icon: LucideIcons.tag,
                        ),
                      for (final mode in need.acceptableModes)
                        SwapBadge(
                          label: meta.labelForMode(mode),
                          icon: LucideIcons.repeat,
                        ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          InkWell(
                            onTap: () => context.pushNamed(
                              AppRoutes.personProfile,
                              pathParameters: {'uid': need.ownerId},
                            ),
                            borderRadius: BorderRadius.circular(12),
                            child: Row(
                              children: [
                                SwapAvatar(name: need.ownerName, size: 46),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        isOwn
                                            ? '${need.ownerName} (You)'
                                            : need.ownerName,
                                        style: textTheme.titleMedium,
                                      ),
                                      Text(
                                        [
                                          if (need.ownerCampus != null)
                                            need.ownerCampus!,
                                          'Asked ${relativeDay(need.createdAt)}',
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
                                    AppRoutes.editNeed,
                                    pathParameters: {'id': need.id},
                                  ),
                                  icon: const Icon(LucideIcons.pencil, size: 16),
                                  label: const Text('Edit'),
                                ),
                                OutlinedButton.icon(
                                  onPressed: () =>
                                      _toggleClose(context, ref, need),
                                  icon: Icon(
                                    need.isClosed
                                        ? LucideIcons.rotateCcw
                                        : LucideIcons.circleCheck,
                                    size: 16,
                                  ),
                                  label: Text(
                                    need.isClosed ? 'Reopen' : 'Close need',
                                  ),
                                ),
                                OutlinedButton.icon(
                                  style: OutlinedButton.styleFrom(
                                    foregroundColor: c.dangerText,
                                    side: BorderSide(color: c.dangerSolid),
                                  ),
                                  onPressed: () =>
                                      _confirmDelete(context, ref, need),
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
                                onPressed: () =>
                                    context.pushNamed(AppRoutes.newListing),
                                icon: const Icon(LucideIcons.plus, size: 18),
                                label: const Text('Post a listing that fits'),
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
                                  'What they need',
                                  style: textTheme.titleLarge,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          SelectableText(
                            need.description,
                            style: textTheme.bodyLarge,
                          ),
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
                  if (isOwn && need.isOpen) ...[
                    const SizedBox(height: 20),
                    Row(
                      children: [
                        Icon(LucideIcons.sparkles, size: 18, color: c.primary),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Suggested offers',
                            style: textTheme.headlineMedium,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    if (suggestions.isEmpty)
                      const SwapNotice(
                        tone: SwapNoticeTone.info,
                        message:
                            'No active campus offers match this need’s category and exchange modes yet. Matches appear here automatically.',
                      )
                    else
                      for (final suggestion in suggestions) ...[
                        SuggestionCard(suggestion: suggestion),
                        const SizedBox(height: 12),
                      ],
                  ],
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
    Need need,
    bool isSaved,
  ) async {
    final repo = ref.read(savedRepositoryProvider);
    if (isSaved) {
      await repo.removeSaved(uid, need.id);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Removed from saved posts.')),
        );
      }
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
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Saved to your bookmarks.')),
        );
      }
    }
  }

  Future<void> _toggleClose(
    BuildContext context,
    WidgetRef ref,
    Need need,
  ) async {
    final nextStatus = need.isClosed ? 'open' : 'closed';
    await ref.read(needRepositoryProvider).setStatus(need.id, nextStatus);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            nextStatus == 'closed' ? 'Need closed.' : 'Need reopened.',
          ),
        ),
      );
    }
  }

  Future<void> _confirmDelete(
    BuildContext context,
    WidgetRef ref,
    Need need,
  ) async {
    final c = context.colors;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Delete this need?'),
        content: Text(
          '“${need.title}” will be permanently removed from Cloud Firestore. This cannot be undone.',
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
    await ref.read(needRepositoryProvider).deleteNeed(need.id);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Need deleted.')),
      );
      context.goNamed(AppRoutes.myPosts);
    }
  }
}
