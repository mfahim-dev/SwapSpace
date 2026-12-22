import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_theme.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/campus_time.dart';
import '../../core/widgets/category_art_tile.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../auth/auth_provider.dart';
import 'saved_repository.dart';

/// Personal saved bookmarks screen (`users/{uid}/saved`) supporting live Read,
/// Update (personal study note), and Delete (remove bookmark) in Cloud Firestore.
class SavedScreen extends ConsumerWidget {
  const SavedScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(currentAuthUserProvider);
    final savedAsync = ref.watch(mySavedPostsProvider);

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(title: const Text('Saved posts')),
      body: savedAsync.when(
        loading: () => Center(child: CircularProgressIndicator(color: c.primary)),
        error: (_, _) => const Padding(
          padding: EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.wifiOff,
            title: 'Could not load saved posts',
            message: 'Check your connection and try again.',
            isError: true,
          ),
        ),
        data: (items) {
          if (items.isEmpty) {
            return Padding(
              padding: const EdgeInsets.all(20),
              child: SwapEmptyState(
                icon: LucideIcons.bookmark,
                title: 'No saved posts yet',
                message:
                    'Tap the bookmark icon on any listing or need to keep it here with your own private study note.',
                actionLabel: 'Browse campus',
                onAction: () => context.goNamed(AppRoutes.browse),
              ),
            );
          }

          return Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 680),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  Text(
                    'BOOKMARKS · PRIVATE TO YOU',
                    style: SwapTypography.microLabel(c.textMuted),
                  ),
                  const SizedBox(height: 6),
                  Text('Saved posts', style: textTheme.headlineLarge),
                  const SizedBox(height: 16),
                  for (final saved in items) ...[
                    Card(
                      child: InkWell(
                        onTap: () {
                          context.pushNamed(
                            saved.isNeed
                                ? AppRoutes.needDetail
                                : AppRoutes.listingDetail,
                            pathParameters: {'id': saved.postId},
                          );
                        },
                        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  CategoryArtTile(
                                    postId: saved.postId,
                                    categorySlug: saved.categorySlug,
                                    isNeed: saved.isNeed,
                                    size: 52,
                                    borderRadius: 12,
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            SwapBadge(
                                              label: saved.isNeed
                                                  ? 'Need'
                                                  : 'Listing',
                                              icon: saved.isNeed
                                                  ? LucideIcons.search
                                                  : LucideIcons.package,
                                              tone: saved.isNeed
                                                  ? SwapBadgeTone.need
                                                  : SwapBadgeTone.info,
                                            ),
                                            const Spacer(),
                                            Text(
                                              relativeDay(saved.savedAt),
                                              style: textTheme.bodySmall,
                                            ),
                                          ],
                                        ),
                                        const SizedBox(height: 6),
                                        Text(
                                          saved.title,
                                          style: textTheme.titleMedium,
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          saved.categoryName,
                                          style: textTheme.bodySmall,
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              if (saved.note.isNotEmpty) ...[
                                const SizedBox(height: 12),
                                Container(
                                  width: double.infinity,
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    color: c.surfaceMuted,
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: SelectableText(
                                    saved.note,
                                    style: textTheme.bodySmall?.copyWith(
                                      color: c.text,
                                    ),
                                  ),
                                ),
                              ],
                              const SizedBox(height: 10),
                              Wrap(
                                spacing: 8,
                                children: [
                                  TextButton.icon(
                                    onPressed: authUser == null
                                        ? null
                                        : () => _editNote(
                                              context,
                                              ref,
                                              authUser.uid,
                                              saved,
                                            ),
                                    icon: const Icon(
                                      LucideIcons.pencil,
                                      size: 15,
                                    ),
                                    label: Text(
                                      saved.note.isEmpty
                                          ? 'Add note'
                                          : 'Edit note',
                                    ),
                                  ),
                                  TextButton.icon(
                                    style: TextButton.styleFrom(
                                      foregroundColor: c.dangerText,
                                    ),
                                    onPressed: authUser == null
                                        ? null
                                        : () => ref
                                            .read(savedRepositoryProvider)
                                            .removeSaved(
                                              authUser.uid,
                                              saved.postId,
                                            ),
                                    icon: const Icon(
                                      LucideIcons.trash2,
                                      size: 15,
                                    ),
                                    label: const Text('Remove'),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Future<void> _editNote(
    BuildContext context,
    WidgetRef ref,
    String uid,
    SavedPost saved,
  ) async {
    final result = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _EditNoteSheet(initialNote: saved.note),
    );
    if (result == null) return;
    await ref
        .read(savedRepositoryProvider)
        .updateNote(uid, saved.postId, result);
  }
}

class _EditNoteSheet extends StatefulWidget {
  const _EditNoteSheet({required this.initialNote});

  final String initialNote;

  @override
  State<_EditNoteSheet> createState() => _EditNoteSheetState();
}

class _EditNoteSheetState extends State<_EditNoteSheet> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialNote);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          20,
          4,
          20,
          MediaQuery.of(context).viewInsets.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Private study note',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 6),
            Text(
              'Only visible to you (saved in Firestore).',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _controller,
              maxLines: 3,
              maxLength: 200,
              autofocus: true,
              decoration: const InputDecoration(
                hintText: 'e.g. Ask after midterm exam',
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () => Navigator.of(context).pop(_controller.text),
                child: const Text('Save note'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
