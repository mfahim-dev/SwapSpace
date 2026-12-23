import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/app.dart';
import 'package:swapspace_mobile/core/theme/swap_colors.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
import 'package:swapspace_mobile/features/listings/listing_repository.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/needs/need_repository.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/saved/saved_repository.dart';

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

List<Override> _signedInOverrides({
  required SharedPreferences prefs,
  required FakeAuthRepository auth,
  required FakeProfileRepository profile,
  required FakeListingRepository listings,
  required FakeNeedRepository needs,
  required FakeSavedRepository saved,
}) {
  return [
    sharedPreferencesProvider.overrideWithValue(prefs),
    authRepositoryProvider.overrideWithValue(auth),
    profileRepositoryProvider.overrideWithValue(profile),
    campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
    listingMetaRepositoryProvider.overrideWithValue(FakeListingMetaRepository()),
    exchangeOptionsRepositoryProvider.overrideWithValue(
      FakeExchangeOptionsRepository(),
    ),
    exchangeRepositoryProvider.overrideWithValue(FakeExchangeRepository()),
    listingRepositoryProvider.overrideWithValue(listings),
    needRepositoryProvider.overrideWithValue(needs),
    savedRepositoryProvider.overrideWithValue(saved),
  ];
}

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
    final fakeListings = FakeListingRepository();
    final fakeNeeds = FakeNeedRepository();
    final fakeSaved = FakeSavedRepository();
    addTearDown(() {
      fakeAuth.dispose();
      fakeProfile.dispose();
      fakeListings.dispose();
      fakeNeeds.dispose();
      fakeSaved.dispose();
    });

    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: _signedInOverrides(
          prefs: prefs,
          auth: fakeAuth,
          profile: fakeProfile,
          listings: fakeListings,
          needs: fakeNeeds,
          saved: fakeSaved,
        ),
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('New on campus'), findsOneWidget);

    await tester.tap(find.text('Browse'));
    await tester.pumpAndSettle();
    expect(find.text('CAMPUS CATALOGUE'), findsOneWidget);

    await tester.tap(find.text('Post'));
    await tester.pumpAndSettle();
    expect(find.text('Offer something'), findsOneWidget);

    await tester.tap(find.text('Exchanges').last);
    await tester.pumpAndSettle();
    expect(find.text('TRACKED LIFECYCLE'), findsOneWidget);

    await tester.tap(find.text('My posts'));
    await tester.pumpAndSettle();
    expect(find.text('YOUR ACTIVITY'), findsOneWidget);
  });

  testWidgets('opens Navigation Drawer, visits Help, and logs out to Welcome', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final fakeAuth = FakeAuthRepository(initialUser: _signedInUser);
    final fakeProfile = FakeProfileRepository(initial: {'u1': _profile});
    final fakeListings = FakeListingRepository();
    final fakeNeeds = FakeNeedRepository();
    final fakeSaved = FakeSavedRepository();
    addTearDown(() {
      fakeAuth.dispose();
      fakeProfile.dispose();
      fakeListings.dispose();
      fakeNeeds.dispose();
      fakeSaved.dispose();
    });

    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: _signedInOverrides(
          prefs: prefs,
          auth: fakeAuth,
          profile: fakeProfile,
          listings: fakeListings,
          needs: fakeNeeds,
          saved: fakeSaved,
        ),
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Open menu'));
    await tester.pumpAndSettle();

    expect(find.text('Saved posts'), findsOneWidget);
    expect(find.text('SP24-BCS-084@cuiatd.edu.pk'), findsAtLeastNWidgets(1));

    await tester.tap(find.text('How an exchange works'));
    await tester.pumpAndSettle();
    expect(find.text('Send a request'), findsOneWidget);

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
    final fakeListings = FakeListingRepository();
    final fakeNeeds = FakeNeedRepository();
    final fakeSaved = FakeSavedRepository();
    addTearDown(() {
      fakeAuth.dispose();
      fakeProfile.dispose();
      fakeListings.dispose();
      fakeNeeds.dispose();
      fakeSaved.dispose();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: _signedInOverrides(
          prefs: prefs,
          auth: fakeAuth,
          profile: fakeProfile,
          listings: fakeListings,
          needs: fakeNeeds,
          saved: fakeSaved,
        ),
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
