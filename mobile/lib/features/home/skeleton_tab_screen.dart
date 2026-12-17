import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/config/app_config.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';

/// Placeholder screen used by the 5 shell tabs during Slice F1 (`feat/flutter-skeleton`).
/// Replaced feature-by-feature in Slices F2–F6.
class SkeletonTabScreen extends ConsumerWidget {
  const SkeletonTabScreen({
    super.key,
    required this.eyebrow,
    required this.title,
    required this.description,
    required this.icon,
    required this.plannedSlice,
    this.showStatusAction = false,
  });

  final String eyebrow;
  final String title;
  final String description;
  final IconData icon;
  final String plannedSlice;
  final bool showStatusAction;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final config = ref.watch(appConfigProvider);

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
      children: [
        Text(
          eyebrow.toUpperCase(),
          style: SwapTypography.microLabel(c.textMuted),
        ),
        const SizedBox(height: 8),
        Text(title, style: textTheme.headlineLarge),
        const SizedBox(height: 16),
        SwapEmptyState(
          icon: icon,
          title: '$title is next',
          message: description,
          actionLabel: showStatusAction ? 'Check server status' : null,
          onAction: showStatusAction ? () => context.push('/status') : null,
        ),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'SwapSpace for COMSATS Abbottabad',
                        style: textTheme.titleSmall,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'No money, no ads. Campus email only.',
                        style: textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                SwapBadge(
                  label: plannedSlice,
                  icon: LucideIcons.layers,
                  tone: SwapBadgeTone.info,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Center(
          child: Text(
            config.versionLabel,
            style: SwapTypography.microLabel(c.textMuted),
          ),
        ),
      ],
    );
  }
}
