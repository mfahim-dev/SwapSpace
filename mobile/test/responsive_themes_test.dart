import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/config/app_config.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/browse/browse_screen.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchanges_screen.dart';
import 'package:swapspace_mobile/features/home/home_screen.dart';
import 'package:swapspace_mobile/features/listings/listing_model.dart';
import 'package:swapspace_mobile/features/listings/listing_repository.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/needs/need_model.dart';
import 'package:swapspace_mobile/features/needs/need_repository.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/reports/report_options_repository.dart';
import 'package:swapspace_mobile/features/saved/saved_repository.dart';
import 'package:swapspace_mobile/features/status/health_model.dart';
import 'package:swapspace_mobile/features/status/health_repository.dart';
import 'package:swapspace_mobile/features/status/status_screen.dart';
import 'package:swapspace_mobile/features/suggestions/dismissed_suggestions_repository.dart';
import 'package:swapspace_mobile/features/suggestions/suggestions_screen.dart';

import 'helpers/fake_repositories.dart';

const _user = AuthUser(
  uid: 'u-1',
  email: 'sp24-bcs-084@cuiatd.edu.pk',
  emailVerified: true,
  displayName: 'Muhammad Fahim',
);

const _profile = StudentProfile(
  uid: 'u-1',
  email: 'sp24-bcs-084@cuiatd.edu.pk',
  displayName: 'Muhammad Fahim',
  emailVerified: true,
  campusId: 'main',
  campusName: 'Main campus',
  whatsapp: '+923123456789',
  instagram: 'fahim_dev',
);

void main() {
  test('AppConfig defaults to clean v1.0.0 release label without Beta', () {
    final config = AppConfig.fromEnvironment();
    expect(config.versionLabel, 'v1.0.0');
    expect(config.releaseStage, isEmpty);
  });

  for (final themeEntry in [
    ('light', SwapTheme.light()),
    ('dark', SwapTheme.dark()),
  ]) {
    testWidgets(
      'Core screens render cleanly at 360px phone width in ${themeEntry.$1} theme',
      (tester) async {
        tester.view.physicalSize = const Size(360, 780);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        final now = DateTime.now().toUtc();
        final fakeAuth = FakeAuthRepository(initialUser: _user);
        final fakeProfile = FakeProfileRepository(initial: {'u-1': _profile});
        final fakeListings = FakeListingRepository(
          initial: [
            Listing(
              id: 'l-1',
              ownerId: 'u-2',
              ownerName: 'Sara K.',
              ownerCampus: 'Main campus',
              type: 'skill',
              categorySlug: 'databases',
              categoryName: 'Databases',
              title: 'SQL Joins & Normalization Help',
              description: 'Can walk through queries before Thursday quiz.',
              exchangeModes: const ['skill_exchange'],
              availability: const ['tue_morning'],
              createdAt: now,
              updatedAt: now,
            ),
          ],
        );
        final fakeNeeds = FakeNeedRepository(
          initial: [
            Need(
              id: 'n-1',
              ownerId: 'u-1',
              ownerName: 'Muhammad Fahim',
              ownerCampus: 'Main campus',
              categorySlug: 'databases',
              categoryName: 'Databases',
              title: 'Need SQL Joins Tutoring',
              description: 'Looking for 30 minutes of SQL help.',
              desiredTypes: const ['skill'],
              acceptableModes: const ['skill_exchange'],
              availability: const ['tue_morning'],
              createdAt: now,
              updatedAt: now,
            ),
          ],
        );
        final fakeSaved = FakeSavedRepository();
        final fakeExchanges = FakeExchangeRepository(
          initial: [
            ExchangeModel(
              id: 'ex-1',
              listingId: 'l-2',
              listingTitle: 'Calculus Textbook',
              listingType: 'physical_resource',
              listingCategorySlug: 'textbooks',
              listingCategoryName: 'Textbooks',
              requesterId: 'u-2',
              requesterName: 'Sara K.',
              ownerId: 'u-1',
              ownerName: 'Muhammad Fahim',
              participants: const ['u-2', 'u-1'],
              mode: 'lend',
              note: 'Need it for next week midterm prep.',
              status: ExchangeStatus.pending,
              createdAt: now,
              updatedAt: now,
            ),
          ],
        );
        final fakeDismissed = FakeDismissedSuggestionsRepository();
        addTearDown(() {
          fakeAuth.dispose();
          fakeProfile.dispose();
          fakeListings.dispose();
          fakeNeeds.dispose();
          fakeSaved.dispose();
          fakeExchanges.dispose();
          fakeDismissed.dispose();
        });

        final overrides = [
          authRepositoryProvider.overrideWithValue(fakeAuth),
          profileRepositoryProvider.overrideWithValue(fakeProfile),
          campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
          listingMetaRepositoryProvider.overrideWithValue(
            FakeListingMetaRepository(),
          ),
          exchangeOptionsRepositoryProvider.overrideWithValue(
            FakeExchangeOptionsRepository(),
          ),
          reportOptionsRepositoryProvider.overrideWithValue(
            FakeReportOptionsRepository(),
          ),
          listingRepositoryProvider.overrideWithValue(fakeListings),
          needRepositoryProvider.overrideWithValue(fakeNeeds),
          savedRepositoryProvider.overrideWithValue(fakeSaved),
          exchangeRepositoryProvider.overrideWithValue(fakeExchanges),
          dismissedSuggestionsRepositoryProvider.overrideWithValue(
            fakeDismissed,
          ),
          healthStatusProvider.overrideWith(
            (_) async => HealthReport(
              status: 'ok',
              timestamp: now,
              uptimeSeconds: 3600,
              database: DatabaseStatus.connected,
            ),
          ),
        ];

        for (final entry in const <(String, Widget)>[
          ('Home', Scaffold(body: HomeScreen())),
          ('Browse', Scaffold(body: BrowseScreen())),
          ('Exchanges', Scaffold(body: ExchangesScreen())),
          ('Suggestions', SuggestionsScreen()),
          ('Status', StatusScreen()),
        ]) {
          await tester.pumpWidget(
            ProviderScope(
              overrides: overrides,
              child: MaterialApp(theme: themeEntry.$2, home: entry.$2),
            ),
          );
          await tester.pumpAndSettle();
        }

        expect(find.text('CONNECTED WEB SERVICES'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text('v1.0.0'),
          200,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('v1.0.0'), findsOneWidget);
      },
    );
  }
}
