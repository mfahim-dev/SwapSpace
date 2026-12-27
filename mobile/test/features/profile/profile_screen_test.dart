import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/delete_account_screen.dart';
import 'package:swapspace_mobile/features/profile/person_profile_screen.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_screen.dart';

import '../../helpers/fake_repositories.dart';

void main() {
  testWidgets('renders SelectableText email, picks campus, and saves profile', (
    tester,
  ) async {
    const user = AuthUser(
      uid: 'u1',
      email: 'sp24-bcs-084@cuiatd.edu.pk',
      emailVerified: true,
      displayName: 'Muhammad Fahim',
    );
    const initial = StudentProfile(
      uid: 'u1',
      email: 'sp24-bcs-084@cuiatd.edu.pk',
      displayName: 'Muhammad Fahim',
    );
    final fakeAuth = FakeAuthRepository(initialUser: user);
    final fakeProfile = FakeProfileRepository(initial: {'u1': initial});
    addTearDown(() {
      fakeAuth.dispose();
      fakeProfile.dispose();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(fakeAuth),
          profileRepositoryProvider.overrideWithValue(fakeProfile),
          campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
        ],
        child: MaterialApp(
          theme: SwapTheme.light(),
          home: const ProfileScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(SelectableText), findsAtLeastNWidgets(1));
    expect(find.text('SP24-BCS-084@cuiatd.edu.pk'), findsOneWidget);
    expect(find.text('Finish your profile'), findsOneWidget);

    final listScrollable = find
        .descendant(
          of: find.byType(ListView),
          matching: find.byType(Scrollable),
        )
        .first;

    final mainCampus = find.text('Main campus');
    await tester.ensureVisible(mainCampus);
    await tester.pumpAndSettle();
    await tester.tap(mainCampus);
    await tester.pumpAndSettle();

    final saveButton = find.widgetWithText(FilledButton, 'Save profile');
    await tester.scrollUntilVisible(saveButton, 300, scrollable: listScrollable);
    await tester.ensureVisible(saveButton);
    await tester.pumpAndSettle();
    await tester.tap(saveButton);
    await tester.pumpAndSettle();

    expect(fakeProfile.savedProfiles, hasLength(1));
    expect(fakeProfile.savedProfiles.single.campusId, 'main');
    expect(fakeProfile.savedProfiles.single.isComplete, isTrue);
  });

  testWidgets(
    'PersonProfileScreen enforces partners-only and only-me visibility',
    (tester) async {
      const viewer = AuthUser(
        uid: 'u-viewer',
        email: 'sp24-bcs-002@cuiatd.edu.pk',
        emailVerified: true,
        displayName: 'Ali R.',
      );
      const targetProfile = StudentProfile(
        uid: 'u-sara',
        email: 'sp24-bcs-001@cuiatd.edu.pk',
        displayName: 'Sara K.',
        campusId: 'main',
        campusName: 'Main campus',
        bio: 'Visible to partners only',
        programme: 'BS Software Engineering',
        semester: '6',
        visibility: ProfileVisibilitySettings(
          bio: ProfileVisibility.partners,
          programme: ProfileVisibility.everyone,
          semester: ProfileVisibility.onlyMe,
        ),
      );

      final fakeAuth = FakeAuthRepository(initialUser: viewer);
      final fakeProfile = FakeProfileRepository(
        initial: {'u-sara': targetProfile},
      );
      final noPartnerExchanges = FakeExchangeRepository();
      addTearDown(() {
        fakeAuth.dispose();
        fakeProfile.dispose();
        noPartnerExchanges.dispose();
      });

      // 1. Non-partner: sees programme (everyone), NOT bio (partners) or semester (only_me)
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            profileRepositoryProvider.overrideWithValue(fakeProfile),
            campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
            exchangeRepositoryProvider.overrideWithValue(noPartnerExchanges),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const PersonProfileScreen(uid: 'u-sara'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('BS Software Engineering'), findsOneWidget);
      expect(find.text('Visible to partners only'), findsNothing);
      expect(find.text('Semester 6'), findsNothing);

      // 2. Accepted exchange partner: sees bio + programme, still NOT only_me semester
      final now = DateTime.utc(2026, 12, 22);
      final partnerExchanges = FakeExchangeRepository(
        initial: [
          ExchangeModel(
            id: 'ex-p1',
            listingId: 'l-1',
            listingTitle: 'DB Notes',
            listingType: 'physical_resource',
            listingCategorySlug: 'cs',
            listingCategoryName: 'CS',
            requesterId: 'u-viewer',
            requesterName: 'Ali R.',
            ownerId: 'u-sara',
            ownerName: 'Sara K.',
            participants: const ['u-viewer', 'u-sara'],
            mode: 'lend',
            note: 'Borrowing notes',
            status: ExchangeStatus.accepted,
            events: const [],
            createdAt: now,
            updatedAt: now,
          ),
        ],
      );
      addTearDown(partnerExchanges.dispose);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            profileRepositoryProvider.overrideWithValue(fakeProfile),
            campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
            exchangeRepositoryProvider.overrideWithValue(partnerExchanges),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const PersonProfileScreen(uid: 'u-sara'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('BS Software Engineering'), findsOneWidget);
      expect(find.text('Visible to partners only'), findsOneWidget);
      expect(find.text('Semester 6'), findsNothing);
    },
  );

  testWidgets(
    'DeleteAccountScreen blocks deletion when an active exchange exists',
    (tester) async {
      const user = AuthUser(
        uid: 'u1',
        email: 'sp24-bcs-084@cuiatd.edu.pk',
        emailVerified: true,
        displayName: 'Muhammad Fahim',
      );
      final now = DateTime.utc(2026, 12, 22);
      final activeExchange = ExchangeModel(
        id: 'ex-active',
        listingId: 'l-1',
        listingTitle: 'Calculus Textbook',
        listingType: 'physical_resource',
        listingCategorySlug: 'math',
        listingCategoryName: 'Math',
        requesterId: 'u1',
        requesterName: 'Muhammad Fahim',
        ownerId: 'u2',
        ownerName: 'Sara K.',
        participants: const ['u1', 'u2'],
        mode: 'lend',
        note: 'Borrowing for finals',
        status: ExchangeStatus.accepted,
        events: const [],
        createdAt: now,
        updatedAt: now,
      );

      final fakeAuth = FakeAuthRepository(initialUser: user);
      final blockedExchanges = FakeExchangeRepository(initial: [activeExchange]);
      addTearDown(() {
        fakeAuth.dispose();
        blockedExchanges.dispose();
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            exchangeRepositoryProvider.overrideWithValue(blockedExchanges),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const DeleteAccountScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('Finish or cancel active exchanges first'),
        findsOneWidget,
      );
      await tester.scrollUntilVisible(
        find.text('Calculus Textbook'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Calculus Textbook'), findsOneWidget);
      expect(find.text('Delete my account'), findsNothing);
    },
  );

  testWidgets(
    'DeleteAccountScreen confirms password and deletes account when clear',
    (tester) async {
      const user = AuthUser(
        uid: 'u1',
        email: 'sp24-bcs-084@cuiatd.edu.pk',
        emailVerified: true,
        displayName: 'Muhammad Fahim',
      );
      final fakeAuth = FakeAuthRepository(initialUser: user);
      final clearExchanges = FakeExchangeRepository();
      addTearDown(() {
        fakeAuth.dispose();
        clearExchanges.dispose();
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            exchangeRepositoryProvider.overrideWithValue(clearExchanges),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const DeleteAccountScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final listScrollable = find.byType(Scrollable).first;
      final deleteButton = find.text('Delete my account');
      await tester.scrollUntilVisible(
        deleteButton,
        250,
        scrollable: listScrollable,
      );
      await tester.enterText(find.byType(TextFormField), 'MySecret123!');
      await tester.tap(find.byType(CheckboxListTile));
      await tester.pumpAndSettle();

      await tester.ensureVisible(deleteButton);
      await tester.tap(deleteButton);
      await tester.pumpAndSettle();

      expect(fakeAuth.deleteCalls, 1);
      expect(fakeAuth.lastDeletePassword, 'MySecret123!');
    },
  );
}
