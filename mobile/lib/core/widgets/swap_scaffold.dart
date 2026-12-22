import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../features/auth/auth_error_messages.dart';
import '../../features/auth/auth_provider.dart';
import '../../features/profile/profile_repository.dart';
import '../config/app_config.dart';
import '../router/app_routes.dart';
import '../theme/swap_colors.dart';
import '../theme/swap_typography.dart';
import '../theme/theme_provider.dart';
import '../utils/display_email.dart';
import 'swap_avatar.dart';
import 'swap_brand_mark.dart';
import 'swap_notice.dart';

/// Shared signed-in app shell matching DESIGN.md v3 §14 phone layout +
/// MAD Navigation Drawer requirement:
/// - Top bar: Menu (opens Drawer) · SwapSpace brand · theme toggle · profile avatar.
/// - Navigation Drawer: student header, Profile, System Status, Help, Privacy, Theme, Log out.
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
    final authUser = ref.watch(currentAuthUserProvider);
    final profile = ref.watch(myProfileProvider).valueOrNull;
    final avatarName = profile?.effectiveName ??
        authUser?.displayName ??
        (authUser != null ? emailName(authUser.email) : 'Student');

    return Scaffold(
      drawer: const _SwapNavigationDrawer(),
      appBar: AppBar(
        leading: Builder(
          builder: (leadingContext) => IconButton(
            tooltip: 'Open menu',
            icon: Icon(LucideIcons.menu, size: 22, color: c.text),
            onPressed: () => Scaffold.of(leadingContext).openDrawer(),
          ),
        ),
        titleSpacing: 4,
        title: const SwapBrandMark(height: 24),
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
          Semantics(
            button: true,
            label: 'Your profile',
            child: InkWell(
              onTap: () => context.pushNamed(AppRoutes.profile),
              customBorder: const CircleBorder(),
              child: Padding(
                padding: const EdgeInsets.all(2),
                child: SwapAvatar(
                  name: avatarName,
                  photoBase64: profile?.photoBase64,
                  size: 38,
                ),
              ),
            ),
          ),
          const SizedBox(width: 12),
        ],
      ),
      body: Column(
        children: [
          if (authUser != null && !authUser.emailVerified)
            const _VerifyEmailBanner(),
          Expanded(child: navigationShell),
        ],
      ),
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

class _VerifyEmailBanner extends ConsumerStatefulWidget {
  const _VerifyEmailBanner();

  @override
  ConsumerState<_VerifyEmailBanner> createState() => _VerifyEmailBannerState();
}

class _VerifyEmailBannerState extends ConsumerState<_VerifyEmailBanner> {
  bool _busy = false;
  String? _feedback;

  Future<void> _resend() async {
    setState(() {
      _busy = true;
      _feedback = null;
    });
    try {
      await ref.read(authRepositoryProvider).resendVerificationEmail();
      if (mounted) {
        setState(() => _feedback = 'Verification email sent.');
      }
    } on AuthFailure catch (e) {
      if (mounted) {
        setState(() => _feedback = e.message);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _checkAgain() async {
    setState(() {
      _busy = true;
      _feedback = null;
    });
    try {
      final user = await ref.read(authRepositoryProvider).reloadUser();
      if (mounted && user != null && !user.emailVerified) {
        setState(() => _feedback = 'Not verified yet — check your inbox.');
      }
    } on AuthFailure catch (e) {
      if (mounted) {
        setState(() => _feedback = e.message);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
      child: SwapNotice(
        tone: SwapNoticeTone.warning,
        title: 'Confirm your campus email',
        message: _feedback ??
            'We emailed a verification link to confirm your account. You can keep exploring while you verify.',
        action: Wrap(
          spacing: 8,
          children: [
            TextButton(
              onPressed: _busy ? null : _checkAgain,
              child: const Text("I've verified"),
            ),
            TextButton(
              onPressed: _busy ? null : _resend,
              child: const Text('Resend email'),
            ),
          ],
        ),
      ),
    );
  }
}

class _SwapNavigationDrawer extends ConsumerWidget {
  const _SwapNavigationDrawer();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final brightness = Theme.of(context).brightness;
    final config = ref.watch(appConfigProvider);
    final authUser = ref.watch(currentAuthUserProvider);
    final profile = ref.watch(myProfileProvider).valueOrNull;

    final displayName = profile?.effectiveName ??
        authUser?.displayName ??
        (authUser != null ? emailName(authUser.email) : 'SwapSpace student');
    final formattedEmail =
        authUser != null ? displayEmail(authUser.email) : '';

    void goNamed(String routeName) {
      Navigator.of(context).pop();
      context.pushNamed(routeName);
    }

    return Drawer(
      backgroundColor: c.surface,
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
              child: Row(
                children: [
                  SwapAvatar(
                    name: displayName,
                    photoBase64: profile?.photoBase64,
                    size: 52,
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
                          style: textTheme.titleMedium,
                        ),
                        if (formattedEmail.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(
                            formattedEmail,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: textTheme.bodySmall,
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const Divider(),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(vertical: 8),
                children: [
                  ListTile(
                    leading: Icon(LucideIcons.user, size: 20, color: c.text),
                    title: const Text('Your profile'),
                    subtitle: profile != null && !profile.isComplete
                        ? Text(
                            'Add your campus to start posting',
                            style: textTheme.bodySmall?.copyWith(
                              color: c.primary,
                            ),
                          )
                        : null,
                    onTap: () => goNamed(AppRoutes.profile),
                  ),
                  ListTile(
                    leading: Icon(
                      LucideIcons.bookmark,
                      size: 20,
                      color: c.text,
                    ),
                    title: const Text('Saved posts'),
                    subtitle: const Text('Bookmarks & private notes'),
                    onTap: () => goNamed(AppRoutes.saved),
                  ),
                  ListTile(
                    leading: Icon(
                      LucideIcons.activity,
                      size: 20,
                      color: c.text,
                    ),
                    title: const Text('System status'),
                    subtitle: const Text('Live Express API health'),
                    onTap: () => goNamed(AppRoutes.status),
                  ),
                  ListTile(
                    leading: Icon(
                      LucideIcons.bookOpen,
                      size: 20,
                      color: c.text,
                    ),
                    title: const Text('How an exchange works'),
                    onTap: () => goNamed(AppRoutes.help),
                  ),
                  ListTile(
                    leading: Icon(
                      LucideIcons.shieldCheck,
                      size: 20,
                      color: c.text,
                    ),
                    title: const Text('Privacy'),
                    onTap: () => goNamed(AppRoutes.privacy),
                  ),
                  const Divider(height: 24),
                  SwitchListTile(
                    secondary: Icon(
                      brightness == Brightness.dark
                          ? LucideIcons.moon
                          : LucideIcons.sun,
                      size: 20,
                      color: c.text,
                    ),
                    title: const Text('Dark theme'),
                    value: brightness == Brightness.dark,
                    onChanged: (_) {
                      ref.read(themeModeProvider.notifier).toggle(brightness);
                    },
                  ),
                ],
              ),
            ),
            const Divider(),
            ListTile(
              leading: Icon(
                LucideIcons.logOut,
                size: 20,
                color: c.dangerText,
              ),
              title: Text(
                'Log out',
                style: textTheme.titleSmall?.copyWith(color: c.dangerText),
              ),
              onTap: () async {
                Navigator.of(context).pop();
                await ref.read(authRepositoryProvider).signOut();
                if (context.mounted) {
                  context.goNamed(AppRoutes.welcome);
                }
              },
            ),
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                config.versionLabel,
                style: SwapTypography.microLabel(c.textMuted),
              ),
            ),
          ],
        ),
      ),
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
