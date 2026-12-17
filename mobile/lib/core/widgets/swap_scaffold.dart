import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/swap_colors.dart';
import '../theme/theme_provider.dart';
import 'swap_brand_mark.dart';

/// Shared signed-in app shell matching DESIGN.md v3 §14 phone layout:
/// - Top bar: SwapSpace brand lockup · theme toggle · status/account button.
/// - Bottom tab bar: Home · Browse · Post (filled blue pill) · Exchanges · My posts.
class SwapShellScaffold extends ConsumerWidget {
  const SwapShellScaffold({
    super.key,
    required this.navigationShell,
    this.exchangesBadgeCount = 0,
  });

  final StatefulNavigationShell navigationShell;
  final int exchangesBadgeCount;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final brightness = Theme.of(context).brightness;

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: const SwapBrandMark(height: 26),
        actions: [
          _HeaderIconButton(
            tooltip: brightness == Brightness.dark
                ? 'Switch to light theme'
                : 'Switch to dark theme',
            icon: brightness == Brightness.dark
                ? LucideIcons.sun
                : LucideIcons.moon,
            onPressed: () {
              ref.read(themeModeProvider.notifier).toggle(brightness);
            },
          ),
          const SizedBox(width: 8),
          _HeaderIconButton(
            tooltip: 'System status',
            icon: LucideIcons.activity,
            onPressed: () => context.push('/status'),
          ),
          const SizedBox(width: 12),
        ],
      ),
      body: navigationShell,
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: c.navBg,
          border: Border(top: BorderSide(color: c.border)),
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 66,
            child: Row(
              children: [
                _NavTabItem(
                  label: 'Home',
                  icon: LucideIcons.house,
                  selected: navigationShell.currentIndex == 0,
                  onTap: () => _goToBranch(0),
                ),
                _NavTabItem(
                  label: 'Browse',
                  icon: LucideIcons.compass,
                  selected: navigationShell.currentIndex == 1,
                  onTap: () => _goToBranch(1),
                ),
                _PostTabItem(
                  selected: navigationShell.currentIndex == 2,
                  onTap: () => _goToBranch(2),
                ),
                _NavTabItem(
                  label: 'Exchanges',
                  icon: LucideIcons.arrowLeftRight,
                  selected: navigationShell.currentIndex == 3,
                  badgeCount: exchangesBadgeCount,
                  onTap: () => _goToBranch(3),
                ),
                _NavTabItem(
                  label: 'My posts',
                  icon: LucideIcons.layers,
                  selected: navigationShell.currentIndex == 4,
                  onTap: () => _goToBranch(4),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _goToBranch(int index) {
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }
}

class _HeaderIconButton extends StatelessWidget {
  const _HeaderIconButton({
    required this.tooltip,
    required this.icon,
    required this.onPressed,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Semantics(
      button: true,
      label: tooltip,
      child: Tooltip(
        message: tooltip,
        child: InkWell(
          onTap: onPressed,
          customBorder: const CircleBorder(),
          child: Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: c.surface,
              shape: BoxShape.circle,
              border: Border.all(color: c.border),
            ),
            child: Icon(icon, size: 20, color: c.text),
          ),
        ),
      ),
    );
  }
}

class _NavTabItem extends StatelessWidget {
  const _NavTabItem({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
    this.badgeCount = 0,
  });

  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;
  final int badgeCount;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final fg = selected ? c.text : c.textMuted;

    return Expanded(
      child: Semantics(
        selected: selected,
        button: true,
        label: badgeCount > 0 ? '$label, $badgeCount need your action' : label,
        child: InkWell(
          onTap: onTap,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Stack(
                clipBehavior: Clip.none,
                children: [
                  AnimatedContainer(
                    duration: MediaQuery.disableAnimationsOf(context)
                        ? Duration.zero
                        : const Duration(milliseconds: 180),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: selected ? c.surfaceMuted : Colors.transparent,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Icon(icon, size: 20, color: fg),
                  ),
                  if (badgeCount > 0)
                    Positioned(
                      top: -4,
                      right: 4,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: c.brand,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          badgeCount > 99 ? '99+' : '$badgeCount',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            height: 1.1,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                  color: fg,
                  height: 1.15,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PostTabItem extends StatelessWidget {
  const _PostTabItem({
    required this.selected,
    required this.onTap,
  });

  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;

    return Expanded(
      child: Semantics(
        selected: selected,
        button: true,
        label: 'Post something',
        child: InkWell(
          onTap: onTap,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: c.brand,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Icon(LucideIcons.plus, size: 20, color: c.onBrand),
              ),
              const SizedBox(height: 3),
              Text(
                'Post',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: selected ? c.primary : c.text,
                  height: 1.15,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
