import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_detail_screen.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchanges_screen.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';

import '../../helpers/fake_repositories.dart';

const _ownerUser = AuthUser(
  uid: 'u-owner',
  email: 'sp24-bcs-001@cuiatd.edu.pk',
  emailVerified: true,
  displayName: 'Sara K.',
);

const _ownerProfile = StudentProfile(
  uid: 'u-owner',
  email: 'sp24-bcs-001@cuiatd.edu.pk',
  displayName: 'Sara K.',
  campusId: 'main',
  campusName: 'Main campus',
);

ExchangeModel _pendingExchange() {
  final now = DateTime.utc(2026, 12, 22, 10, 0);
  return ExchangeModel(
    id: 'ex-10',
    listingId: 'l-1',
    listingTitle: 'Digital Logic Lab Kit',
    listingType: 'item',
    listingCategorySlug: 'lab-equipment',
    listingCategoryName: 'Lab equipment',
    requesterId: 'u-req',
    requesterName: 'Ali R.',
    ownerId: 'u-owner',
    ownerName: 'Sara K.',
    participants: const ['u-req', 'u-owner'],
    mode: 'lend',
    note: 'Need the breadboard kit for Thursday DLD lab.',
    status: ExchangeStatus.pending,
    returnDueOn: '2026-12-30',
    events: [
      ExchangeEvent(
        type: 'requested',
        actorId: 'u-req',
        actorName: 'Ali R.',
        at: now,
      ),
    ],
    createdAt: now,
    updatedAt: now,
  );
}

void main() {
  testWidgets('ExchangesScreen lists received requests and switches to Sent', (
    tester,
  ) async {
    final fakeAuth = FakeAuthRepository(initialUser: _ownerUser);
    final fakeExchanges = FakeExchangeRepository(initial: [_pendingExchange()]);
    addTearDown(() {
      fakeAuth.dispose();
      fakeExchanges.dispose();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(fakeAuth),
          exchangeRepositoryProvider.overrideWithValue(fakeExchanges),
          exchangeOptionsRepositoryProvider.overrideWithValue(
            FakeExchangeOptionsRepository(),
          ),
          listingMetaRepositoryProvider.overrideWithValue(
            FakeListingMetaRepository(),
          ),
        ],
        child: MaterialApp(
          theme: SwapTheme.light(),
          home: const Scaffold(body: ExchangesScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Digital Logic Lab Kit'), findsOneWidget);
    expect(find.text('Your turn'), findsOneWidget);
    expect(find.text('Received (1)'), findsOneWidget);
    expect(find.text('Sent (0)'), findsOneWidget);

    await tester.tap(find.text('Sent (0)'));
    await tester.pumpAndSettle();
    expect(find.text('No requests sent yet'), findsOneWidget);
  });

  testWidgets(
    'ExchangeDetailScreen lets owner accept and reveals meeting + contact cards',
    (tester) async {
      final fakeAuth = FakeAuthRepository(initialUser: _ownerUser);
      final fakeProfile = FakeProfileRepository(
        initial: {'u-owner': _ownerProfile},
      );
      final fakeExchanges = FakeExchangeRepository(
        initial: [_pendingExchange()],
      );
      addTearDown(() {
        fakeAuth.dispose();
        fakeProfile.dispose();
        fakeExchanges.dispose();
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            profileRepositoryProvider.overrideWithValue(fakeProfile),
            exchangeRepositoryProvider.overrideWithValue(fakeExchanges),
            exchangeOptionsRepositoryProvider.overrideWithValue(
              FakeExchangeOptionsRepository(),
            ),
            listingMetaRepositoryProvider.overrideWithValue(
              FakeListingMetaRepository(),
            ),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const ExchangeDetailScreen(exchangeId: 'ex-10'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Digital Logic Lab Kit'), findsOneWidget);
      expect(find.text('Meeting plan'), findsNothing);

      final acceptButton = find.text('Accept request');
      await tester.ensureVisible(acceptButton);
      await tester.pumpAndSettle();
      await tester.tap(acceptButton);
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
        find.text('Meeting plan'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Meeting plan'), findsOneWidget);

      await tester.scrollUntilVisible(
        find.text('Contact sharing'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Contact sharing'), findsOneWidget);
    },
  );
}
