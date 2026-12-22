import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_theme.dart';
import '../../core/theme/swap_typography.dart';

/// Chooser screen behind the filled blue "Post" tab:
/// Offer something (electric blue -> Listing) vs Ask for something (coral -> Need).
class PostChooserScreen extends StatelessWidget {
  const PostChooserScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
          children: [
            Text(
              'SHARE OR ASK',
              style: SwapTypography.microLabel(c.textMuted),
            ),
            const SizedBox(height: 6),
            Text('Post something', style: textTheme.headlineLarge),
            const SizedBox(height: 8),
            Text(
              'Everything on SwapSpace is free of money — swap, lend, give away, or exchange skills on campus.',
              style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
            ),
            const SizedBox(height: 24),
            _ChoiceCard(
              icon: LucideIcons.packagePlus,
              iconBg: c.primarySoft,
              iconFg: c.primary,
              badgeLabel: 'Offer',
              title: 'Offer something',
              description:
                  'Share a book, lab kit, your own study notes, or a skill like Python or database tutoring.',
              onTap: () => context.pushNamed(AppRoutes.newListing),
            ),
            const SizedBox(height: 14),
            _ChoiceCard(
              icon: LucideIcons.search,
              iconBg: c.needSoft,
              iconFg: c.need,
              badgeLabel: 'Need',
              title: 'Ask for something',
              description:
                  'Post what you need for a course or project so matching offers on campus can find you.',
              onTap: () => context.pushNamed(AppRoutes.newNeed),
            ),
          ],
        ),
      ),
    );
  }
}

class _ChoiceCard extends StatelessWidget {
  const _ChoiceCard({
    required this.icon,
    required this.iconBg,
    required this.iconFg,
    required this.badgeLabel,
    required this.title,
    required this.description,
    required this.onTap,
  });

  final IconData icon;
  final Color iconBg;
  final Color iconFg;
  final String badgeLabel;
  final String title;
  final String description;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    return Card(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: iconBg,
                  borderRadius: BorderRadius.circular(SwapTheme.radiusSm),
                ),
                child: Icon(icon, size: 22, color: iconFg),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      badgeLabel.toUpperCase(),
                      style: SwapTypography.microLabel(iconFg),
                    ),
                    const SizedBox(height: 4),
                    Text(title, style: textTheme.titleLarge),
                    const SizedBox(height: 6),
                    Text(
                      description,
                      style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Icon(
                  LucideIcons.chevronRight,
                  size: 20,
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
