import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
import 'package:swapspace_mobile/features/listings/listing_model.dart';
import 'package:swapspace_mobile/features/listings/listing_repository.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/needs/need_model.dart';
import 'package:swapspace_mobile/features/needs/need_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/reports/report_options_model.dart';
import 'package:swapspace_mobile/features/reports/report_options_repository.dart';
import 'package:swapspace_mobile/features/reports/report_repository.dart';
import 'package:swapspace_mobile/features/reports/report_sheet.dart';
import 'package:swapspace_mobile/features/suggestions/dismissed_suggestions_repository.dart';
import 'package:swapspace_mobile/features/suggestions/suggestions_screen.dart';

import '../../helpers/fake_repositories.dart';

const _viewer = AuthUser(
  uid: 'u-sara',
  email: 'sp24-bcs-001@cuiatd.edu.pk',
  emailVerified: true,
  displayName: 'Sara K.',
);

const _viewerProfile = StudentProfile(
  uid: 'u-sara',
  email: 'sp24-bcs-001@cuiatd.edu.pk',
  displayName: 'Sara K.',
  campusId: 'main',
  campusName: 'Main campus',
);

void main() {
  testWidgets(
    'SuggestionsScreen shows explainable signals, expands Why, and supports Not useful + Undo',
    (tester) async {
      final now = DateTime.now().toUtc();
      final fakeAuth = FakeAuthRepository(initialUser: _viewer);
      final fakeProfile = FakeProfileRepository(
        initial: {'u-sara': _viewerProfile},
      );
      final fakeNeeds = FakeNeedRepository(
        initial: [
          Need(
            id: 'n-1',
            ownerId: 'u-sara',
            ownerName: 'Sara K.',
            ownerCampus: 'Main campus',
            categorySlug: 'databases',
            categoryName: 'Databases',
            title: 'SQL joins tutoring',
            description: 'Need help before Thursday quiz.',
            desiredTypes: const ['skill'],
            acceptableModes: const ['skill_exchange'],
            availability: const ['tue_morning'],
            createdAt: now,
            updatedAt: now,
          ),
        ],
      );
      final fakeListings = FakeListingRepository(
        initial: [
          Listing(
            id: 'l-1',
            ownerId: 'u-ali',
            ownerName: 'Ali R.',
            ownerCampus: 'Main campus',
            type: 'skill',
            categorySlug: 'databases',
            categoryName: 'Databases',
            title: 'Database SQL Help',
            description: 'Happy to review joins and ER diagrams.',
            exchangeModes: const ['skill_exchange'],
            availability: const ['tue_morning'],
            createdAt: now,
            updatedAt: now,
          ),
        ],
      );
      final fakeExchanges = FakeExchangeRepository();
      final fakeDismissed = FakeDismissedSuggestionsRepository();
      addTearDown(() {
        fakeAuth.dispose();
        fakeProfile.dispose();
        fakeNeeds.dispose();
        fakeListings.dispose();
        fakeExchanges.dispose();
        fakeDismissed.dispose();
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            profileRepositoryProvider.overrideWithValue(fakeProfile),
            needRepositoryProvider.overrideWithValue(fakeNeeds),
            listingRepositoryProvider.overrideWithValue(fakeListings),
            exchangeRepositoryProvider.overrideWithValue(fakeExchanges),
            dismissedSuggestionsRepositoryProvider.overrideWithValue(
              fakeDismissed,
            ),
            listingMetaRepositoryProvider.overrideWithValue(
              FakeListingMetaRepository(),
            ),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const SuggestionsScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Database SQL Help'), findsOneWidget);
      expect(find.text('Same category'), findsOneWidget);
      expect(find.text('Same campus'), findsOneWidget);

      // Expand "Why this suggestion?"
      await tester.tap(find.text('Why this suggestion?'));
      await tester.pumpAndSettle();
      expect(find.text('Both are in Databases'), findsOneWidget);

      // Dismiss with "Not useful"
      await tester.drag(find.byType(ListView), const Offset(0, -300));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Not useful'));
      await tester.pumpAndSettle();

      expect(find.text('Database SQL Help'), findsNothing);
      expect(find.text('Undo'), findsOneWidget);

      // Undo restores the suggestion
      await tester.tap(find.text('Undo'));
      await tester.pumpAndSettle();

      expect(find.text('Database SQL Help'), findsOneWidget);
    },
  );

  testWidgets(
    'ReportSheet filters reasons by target, enforces details for Other, and submits',
    (tester) async {
      final fakeAuth = FakeAuthRepository(initialUser: _viewer);
      final fakeReports = FakeReportRepository();
      addTearDown(fakeAuth.dispose);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            reportOptionsRepositoryProvider.overrideWithValue(
              FakeReportOptionsRepository(),
            ),
            reportRepositoryProvider.overrideWithValue(fakeReports),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: Scaffold(
              body: Builder(
                builder: (context) => ElevatedButton(
                  onPressed: () => showReportSheet(
                    context,
                    targetType: ReportTargetType.user,
                    targetId: 'u-ali',
                    targetLabel: 'Ali R.',
                  ),
                  child: const Text('Open report'),
                ),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open report'));
      await tester.pumpAndSettle();

      // User target offers Harassment, NOT Pirated
      expect(
        find.text('Harassment or misuse of contact details'),
        findsOneWidget,
      );
      expect(find.text('Pirated or copyrighted material'), findsNothing);

      // Selecting "Other" requires details
      await tester.tap(find.text('Other'));
      await tester.pumpAndSettle();
      expect(find.text('Details (required)'), findsOneWidget);

      await tester.ensureVisible(find.text('Submit report'));
      await tester.tap(find.text('Submit report'));
      await tester.pumpAndSettle();
      expect(fakeReports.submitted, isEmpty);

      // Providing valid details submits cleanly
      await tester.enterText(
        find.byType(TextField),
        'Repeatedly asking for cash payment outside SwapSpace.',
      );
      await tester.ensureVisible(find.text('Submit report'));
      await tester.tap(find.text('Submit report'));
      await tester.pumpAndSettle();

      expect(fakeReports.submitted, hasLength(1));
      expect(fakeReports.submitted.first.targetType, ReportTargetType.user);
      expect(fakeReports.submitted.first.reasonCode, 'other');
    },
  );
}
