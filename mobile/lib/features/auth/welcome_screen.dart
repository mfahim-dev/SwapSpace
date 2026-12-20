import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/firebase/firebase_bootstrap.dart';
import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_theme.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/theme/theme_provider.dart';
import '../../core/widgets/swap_brand_mark.dart';
import '../../core/widgets/swap_notice.dart';

/// Signed-out entry screen crafted for phones in DESIGN.md v3:
/// neutral white/near-black canvas, tight Geist hero with blue + coral signal
/// words, three calm campus promises, and clear Join / Log in actions.
class WelcomeScreen extends ConsumerWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final brightness = Theme.of(context).brightness;
    final config = ref.watch(appConfigProvider);
    final bootstrap = ref.watch(firebaseBootstrapProvider);

    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        backgroundColor: c.bg,
        shape: const Border(),
        titleSpacing: 20,
        title: const SwapBrandMark(height: 26),
        actions: [
          IconButton(
            tooltip: brightness == Brightness.dark
                ? 'Switch to light theme'
                : 'Switch to dark theme',
            onPressed: () {
              ref.read(themeModeProvider.notifier).toggle(brightness);
            },
            icon: Icon(
              brightness == Brightness.dark
                  ? LucideIcons.sun
                  : LucideIcons.moon,
              size: 20,
            ),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
              children: [
                if (!bootstrap.isInitialized && bootstrap.errorMessage != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 20),
                    child: SwapNotice(
                      tone: SwapNoticeTone.warning,
                      title: 'Firebase setup needed',
                      message: bootstrap.errorMessage!,
                    ),
                  ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: c.surfaceMuted,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: c.border),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 7,
                          height: 7,
                          decoration: BoxDecoration(
                            color: c.needSolid,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 5),
                        Container(
                          width: 7,
                          height: 7,
                          decoration: BoxDecoration(
                            color: c.brand,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Flexible(
                          child: Text(
                            'Campus only · COMSATS Abbottabad',
                            style: textTheme.labelSmall?.copyWith(
                              color: c.textMuted,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Text.rich(
                  TextSpan(
                    style: textTheme.headlineLarge?.copyWith(
                      fontSize: 40,
                      height: 1.02,
                      letterSpacing: -1.8,
                    ),
                    children: [
                      const TextSpan(text: 'What you '),
                      TextSpan(
                        text: 'need',
                        style: TextStyle(color: c.needSolid),
                      ),
                      const TextSpan(text: ' is already '),
                      TextSpan(
                        text: 'on campus.',
                        style: TextStyle(color: c.primary),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  'Books, notes, lab kits and skills, exchanged between students. No money, ever.',
                  style: textTheme.bodyLarge?.copyWith(
                    fontSize: 17,
                    color: c.textMuted,
                  ),
                ),
                const SizedBox(height: 28),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () => context.pushNamed(AppRoutes.signup),
                    child: const Text('Join with campus email'),
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton(
                    onPressed: () => context.pushNamed(AppRoutes.login),
                    child: const Text('Log in'),
                  ),
                ),
                const SizedBox(height: 10),
                Center(
                  child: Text(
                    config.domainHint,
                    style: textTheme.bodySmall,
                    textAlign: TextAlign.center,
                  ),
                ),
                const SizedBox(height: 28),
                _PromiseList(colors: c),
                const SizedBox(height: 24),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 4,
                  children: [
                    TextButton(
                      onPressed: () => context.pushNamed(AppRoutes.help),
                      child: const Text('How an exchange works'),
                    ),
                    TextButton(
                      onPressed: () => context.pushNamed(AppRoutes.privacy),
                      child: const Text('Privacy'),
                    ),
                    TextButton(
                      onPressed: () => context.pushNamed(AppRoutes.status),
                      child: const Text('System status'),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Center(
                  child: Text(
                    config.versionLabel,
                    style: SwapTypography.microLabel(c.textMuted),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PromiseList extends StatelessWidget {
  const _PromiseList({required this.colors});

  final SwapColors colors;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    const items = [
      (
        LucideIcons.graduationCap,
        'Campus members only',
        'Built for COMSATS Abbottabad students.',
      ),
      (
        LucideIcons.lock,
        'Contacts stay hidden',
        'WhatsApp, Instagram or email reveal only after both sides agree.',
      ),
      (
        LucideIcons.repeat,
        'No money, ever',
        'Swap, lend, give away, or exchange skills at a campus spot.',
      ),
    ];

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: colors.surfaceMuted,
        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
      ),
      child: Column(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: colors.surface,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: colors.border),
                  ),
                  child: Icon(items[i].$1, size: 18, color: colors.primary),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(items[i].$2, style: textTheme.titleSmall),
                      const SizedBox(height: 2),
                      Text(items[i].$3, style: textTheme.bodySmall),
                    ],
                  ),
                ),
              ],
            ),
            if (i < items.length - 1) const SizedBox(height: 14),
          ],
        ],
      ),
    );
  }
}
