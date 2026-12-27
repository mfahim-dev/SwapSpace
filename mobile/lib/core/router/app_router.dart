import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/auth_provider.dart';
import '../../features/auth/forgot_password_screen.dart';
import '../../features/auth/login_screen.dart';
import '../../features/auth/signup_screen.dart';
import '../../features/auth/verify_email_screen.dart';
import '../../features/auth/welcome_screen.dart';
import '../../features/browse/browse_screen.dart';
import '../../features/exchanges/exchange_detail_screen.dart';
import '../../features/exchanges/exchanges_screen.dart';
import '../../features/help/help_screen.dart';
import '../../features/help/privacy_screen.dart';
import '../../features/home/home_screen.dart';
import '../../features/listings/listing_detail_screen.dart';
import '../../features/listings/listing_form_screen.dart';
import '../../features/my_posts/my_posts_screen.dart';
import '../../features/my_posts/post_chooser_screen.dart';
import '../../features/needs/need_detail_screen.dart';
import '../../features/needs/need_form_screen.dart';
import '../../features/profile/delete_account_screen.dart';
import '../../features/profile/person_profile_screen.dart';
import '../../features/profile/profile_repository.dart';
import '../../features/profile/profile_screen.dart';
import '../../features/saved/saved_screen.dart';
import '../../features/status/status_screen.dart';
import '../../features/suggestions/suggestions_screen.dart';
import '../widgets/swap_scaffold.dart';
import 'app_routes.dart';

final GlobalKey<NavigatorState> _rootNavigatorKey = GlobalKey<NavigatorState>();

const Set<String> _publicPaths = {
  '/welcome',
  '/login',
  '/signup',
  '/forgot-password',
  '/help',
  '/privacy',
  '/status',
};

const Set<String> _authOnlyPaths = {
  '/welcome',
  '/login',
  '/signup',
  '/forgot-password',
};

const Set<String> _unverifiedAllowedPaths = {
  '/verify-email',
  '/help',
  '/privacy',
  '/status',
};

class _RouterRefreshNotifier extends ChangeNotifier {
  _RouterRefreshNotifier(Stream<dynamic> authStream) {
    _sub = authStream.listen((_) => notifyListeners());
  }

  late final StreamSubscription<dynamic> _sub;

  void ping() => notifyListeners();

  @override
  void dispose() {
    unawaited(_sub.cancel());
    super.dispose();
  }
}

final appRouterProvider = Provider<GoRouter>((ref) {
  final authRepo = ref.watch(authRepositoryProvider);
  final refreshListenable = _RouterRefreshNotifier(authRepo.authStateChanges());
  ref.listen(myProfileProvider, (_, _) => refreshListenable.ping());
  ref.listen(sessionVerifiedUidsProvider, (_, _) => refreshListenable.ping());
  ref.onDispose(refreshListenable.dispose);

  bool isUserVerified() {
    final user = authRepo.currentUser;
    if (user == null) return false;
    if (user.emailVerified) return true;
    if (ref.read(sessionVerifiedUidsProvider).contains(user.uid)) return true;
    final profile = ref.read(myProfileProvider).valueOrNull;
    return profile?.emailVerified == true;
  }

  final initialUser = authRepo.currentUser;
  final initialLocation = initialUser == null
      ? '/welcome'
      : (isUserVerified() ? '/home' : '/verify-email');

  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: initialLocation,
    refreshListenable: refreshListenable,
    redirect: (context, state) {
      final signedIn = authRepo.currentUser != null;
      final path = state.uri.path;

      if (!signedIn && !_publicPaths.contains(path)) {
        return '/welcome';
      }
      if (!signedIn) {
        return null;
      }

      final verified = isUserVerified();
      if (!verified) {
        if (_unverifiedAllowedPaths.contains(path)) return null;
        return '/verify-email';
      }

      if (_authOnlyPaths.contains(path) || path == '/verify-email') {
        return '/home';
      }
      return null;
    },
    routes: [
      GoRoute(
        name: AppRoutes.welcome,
        path: '/welcome',
        builder: (context, state) => const WelcomeScreen(),
      ),
      GoRoute(
        name: AppRoutes.login,
        path: '/login',
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        name: AppRoutes.signup,
        path: '/signup',
        builder: (context, state) => const SignUpScreen(),
      ),
      GoRoute(
        name: AppRoutes.forgotPassword,
        path: '/forgot-password',
        builder: (context, state) => const ForgotPasswordScreen(),
      ),
      GoRoute(
        name: AppRoutes.verifyEmail,
        path: '/verify-email',
        builder: (context, state) => const VerifyEmailScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return SwapShellScaffold(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                name: AppRoutes.home,
                path: '/home',
                builder: (context, state) => const HomeScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                name: AppRoutes.browse,
                path: '/browse',
                builder: (context, state) => const BrowseScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                name: AppRoutes.post,
                path: '/post',
                builder: (context, state) => const PostChooserScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                name: AppRoutes.exchanges,
                path: '/exchanges',
                builder: (context, state) => const ExchangesScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                name: AppRoutes.myPosts,
                path: '/my-posts',
                builder: (context, state) => const MyPostsScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        name: AppRoutes.newListing,
        path: '/listings/new',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const ListingFormScreen(),
      ),
      GoRoute(
        name: AppRoutes.listingDetail,
        path: '/listings/:id',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => ListingDetailScreen(
          listingId: state.pathParameters['id'] ?? '',
        ),
      ),
      GoRoute(
        name: AppRoutes.editListing,
        path: '/listings/:id/edit',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => ListingFormScreen(
          listingId: state.pathParameters['id'],
        ),
      ),
      GoRoute(
        name: AppRoutes.newNeed,
        path: '/needs/new',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const NeedFormScreen(),
      ),
      GoRoute(
        name: AppRoutes.needDetail,
        path: '/needs/:id',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => NeedDetailScreen(
          needId: state.pathParameters['id'] ?? '',
        ),
      ),
      GoRoute(
        name: AppRoutes.editNeed,
        path: '/needs/:id/edit',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => NeedFormScreen(
          needId: state.pathParameters['id'],
        ),
      ),
      GoRoute(
        name: AppRoutes.exchangeDetail,
        path: '/exchanges/:id',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => ExchangeDetailScreen(
          exchangeId: state.pathParameters['id'] ?? '',
        ),
      ),
      GoRoute(
        name: AppRoutes.saved,
        path: '/saved',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const SavedScreen(),
      ),
      GoRoute(
        name: AppRoutes.suggestions,
        path: '/suggestions',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const SuggestionsScreen(),
      ),
      GoRoute(
        name: AppRoutes.profile,
        path: '/profile',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const ProfileScreen(),
      ),
      GoRoute(
        name: AppRoutes.deleteAccount,
        path: '/profile/delete',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const DeleteAccountScreen(),
      ),
      GoRoute(
        name: AppRoutes.personProfile,
        path: '/people/:uid',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => PersonProfileScreen(
          uid: state.pathParameters['uid'] ?? '',
        ),
      ),
      GoRoute(
        name: AppRoutes.help,
        path: '/help',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const HelpScreen(),
      ),
      GoRoute(
        name: AppRoutes.privacy,
        path: '/privacy',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const PrivacyScreen(),
      ),
      GoRoute(
        name: AppRoutes.status,
        path: '/status',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (context, state) => const StatusScreen(),
      ),
    ],
  );
});
