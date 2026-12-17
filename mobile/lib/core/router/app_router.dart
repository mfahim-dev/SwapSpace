import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../features/home/skeleton_tab_screen.dart';
import '../../features/status/status_screen.dart';
import '../widgets/swap_scaffold.dart';

final GlobalKey<NavigatorState> _rootNavigatorKey = GlobalKey<NavigatorState>();

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/home',
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return SwapShellScaffold(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/home',
                builder: (context, state) => const SkeletonTabScreen(
                  eyebrow: 'Campus exchange',
                  title: 'Home',
                  description:
                      'Your move counts, pending exchanges, suggestions for your open needs, and new posts on campus will appear here.',
                  icon: LucideIcons.house,
                  plannedSlice: 'Slice F3',
                  showStatusAction: true,
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/browse',
                builder: (context, state) => const SkeletonTabScreen(
                  eyebrow: 'Listings & needs',
                  title: 'Browse',
                  description:
                      'Search and filter books, lab kits, original notes, and skills offered or requested across campus.',
                  icon: LucideIcons.compass,
                  plannedSlice: 'Slice F3',
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/post',
                builder: (context, state) => const SkeletonTabScreen(
                  eyebrow: 'Share or ask',
                  title: 'Post something',
                  description:
                      'Offer an item, notes, or a skill—or post a need so matching offers can find you.',
                  icon: LucideIcons.plus,
                  plannedSlice: 'Slice F3',
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/exchanges',
                builder: (context, state) => const SkeletonTabScreen(
                  eyebrow: 'Tracked lifecycle',
                  title: 'Exchanges',
                  description:
                      'Follow requests from pending to completed, agree on a campus spot and time, and share contacts by choice.',
                  icon: LucideIcons.arrowLeftRight,
                  plannedSlice: 'Slice F4',
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/my-posts',
                builder: (context, state) => const SkeletonTabScreen(
                  eyebrow: 'Your activity',
                  title: 'My posts',
                  description:
                      'Manage your active and archived listings and open or closed needs in one place.',
                  icon: LucideIcons.layers,
                  plannedSlice: 'Slice F3',
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/status',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const StatusScreen(),
      ),
    ],
  );
});
