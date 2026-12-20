import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/app.dart';
import 'package:swapspace_mobile/core/theme/swap_colors.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';

import 'helpers/fake_repositories.dart';

const _signedInUser = AuthUser(
  uid: 'u1',
  email: 'sp24-bcs-084@cuiatd.edu.pk',
  emailVerified: true,
  displayName: 'Muhammad Fahim',
);

const _profile = StudentProfile(
  uid: 'u1',
  email: 'sp24-bcs-084@cuiatd.edu.pk',
  displayName: 'Muhammad Fahim',
  campusId: 'main',
  campusName: 'Main campus',
);

void main() {
  testWidgets('signed-out visitors land on Welcome screen', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final fakeAuth = FakeAuthRepository();
    addTearDown(fakeAuth.dispose);

    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          authRepositoryProvider.overrideWithValue(fakeAuth),
        ],
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Join with campus email'), findsOneWidget);
    expect(find.text('Log in'), findsOneWidget);
  });

  testWidgets('switches across all 5 tabs with zero overflow at 360px width', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final fakeAuth = FakeAuthRepository(initialUser: _signedInUser);
    final fakeProfile = FakeProfileRepository(initial: {'u1': _profile});
    addTearDown(() {
      fakeAuth.dispose();
      fakeProfile.dispose();
    });

    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          authRepositoryProvider.overrideWithValue(fakeAuth),
          profileRepositoryProvider.overrideWithValue(fakeProfile),
          campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
        ],
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Home is next'), findsOneWidget);

    await tester.tap(find.text('Browse'));
    await tester.pumpAndSettle();
    expect(find.text('Browse is next'), findsOneWidget);

    await tester.tap(find.text('Post'));
    await tester.pumpAndSettle();
    expect(find.text('Post something is next'), findsOneWidget);

    await tester.tap(find.text('Exchanges'));
    await tester.pumpAndSettle();
    expect(find.text('Exchanges is next'), findsOneWidget);

    await tester.tap(find.text('My posts'));
    await tester.pumpAndSettle();
    expect(find.text('My posts is next'), findsOneWidget);
  });

  testWidgets('opens Navigation Drawer, visits Help, and logs out to Welcome', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final fakeAuth = FakeAuthRepository(initialUser: _signedInUser);
    final fakeProfile = FakeProfileRepository(initial: {'u1': _profile});
    addTearDown(() {
      fakeAuth.dispose();
      fakeProfile.dispose();
    });

    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          authRepositoryProvider.overrideWithValue(fakeAuth),
          profileRepositoryProvider.overrideWithValue(fakeProfile),
          campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
        ],
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Open menu'));
    await tester.pumpAndSettle();

    expect(find.text('Muhammad Fahim'), findsOneWidget);
    expect(find.text('SP24-BCS-084@cuiatd.edu.pk'), findsOneWidget);

    await tester.tap(find.text('How an exchange works'));
    await tester.pumpAndSettle();
    expect(find.text('Send a request'), findsOneWidget);

    // Pop back to shell and test Log out from drawer.
    await tester.pageBack();
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Open menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Log out'));
    await tester.pumpAndSettle();

    expect(fakeAuth.signOutCalls, 1);
    expect(find.text('Join with campus email'), findsOneWidget);
  });

  testWidgets('toggles light and dark theme and persists choice', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final fakeAuth = FakeAuthRepository(initialUser: _signedInUser);
    final fakeProfile = FakeProfileRepository(initial: {'u1': _profile});
    addTearDown(() {
      fakeAuth.dispose();
      fakeProfile.dispose();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          authRepositoryProvider.overrideWithValue(fakeAuth),
          profileRepositoryProvider.overrideWithValue(fakeProfile),
          campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
        ],
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      Theme.of(tester.element(find.byType(Scaffold).first))
          .extension<SwapColors>()
          ?.bgAlt,
      SwapColors.light.bgAlt,
    );

    await tester.tap(find.byTooltip('Switch to dark theme'));
    await tester.pumpAndSettle();

    expect(
      Theme.of(tester.element(find.byType(Scaffold).first))
          .extension<SwapColors>()
          ?.bgAlt,
      SwapColors.dark.bgAlt,
    );
    expect(prefs.getString('swapspace.theme_mode'), 'dark');
  });
}
