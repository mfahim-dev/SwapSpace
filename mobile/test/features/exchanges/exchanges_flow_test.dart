import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/core/notifications/meeting_reminder_service.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';
import 'package:swapspace_mobile/core/utils/external_link_launcher.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_contact_card.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_detail_screen.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_meeting_card.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchanges_screen.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';

import '../../helpers/fake_repositories.dart';

class _RecordingLinkLauncher implements ExternalLinkLauncher {
  _RecordingLinkLauncher({this.result = true});

  final bool result;
  final List<Uri> launched = [];

  @override
  Future<bool> open(Uri uri) async {
    launched.add(uri);
    return result;
  }
}

class _FakeReminderService implements MeetingReminderService {
  _FakeReminderService({this.nextResult = ReminderScheduleResult.scheduled});

  ReminderScheduleResult nextResult;
  final List<String> scheduledIds = [];
  final List<String> cancelledIds = [];

  @override
  Future<ReminderScheduleResult> scheduleMeetingReminder({
    required String exchangeId,
    required String listingTitle,
    required String otherName,
    required DateTime meetingAtUtc,
    String? spotName,
  }) async {
    if (nextResult == ReminderScheduleResult.scheduled) {
      scheduledIds.add(exchangeId);
    }
    return nextResult;
  }

  @override
  Future<void> cancelMeetingReminder(String exchangeId) async {
    cancelledIds.add(exchangeId);
  }
}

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
      await tester.scrollUntilVisible(
        acceptButton,
        200,
        scrollable: find.byType(Scrollable).first,
      );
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

  testWidgets(
    'ExchangeDetailScreen shows first-time hint and persists dismissal',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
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
            sharedPreferencesProvider.overrideWithValue(prefs),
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

      const hintTitle = 'This page follows your exchange to the end';
      final gotItButton = find.widgetWithText(TextButton, 'Got it');
      await tester.scrollUntilVisible(
        gotItButton,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(gotItButton);
      await tester.pumpAndSettle();
      expect(find.text(hintTitle), findsOneWidget);

      await tester.tap(gotItButton);
      await tester.pumpAndSettle();

      expect(find.text(hintTitle), findsNothing);
      expect(prefs.getStringList('swapspace.dismissed_hints'), contains('exchange'));
    },
  );

  testWidgets(
    'ExchangeContactCard launches WhatsApp, Instagram, and email links on tap',
    (tester) async {
      final now = DateTime.utc(2026, 12, 22, 12, 0);
      final exchange = ExchangeModel(
        id: 'ex-20',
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
        note: 'Need it for DLD lab.',
        status: ExchangeStatus.accepted,
        requesterContact: ContactShare(
          whatsappE164: '+923001234567',
          instagramHandle: 'ali.cs',
          shareUniEmail: true,
          uniEmail: 'sp24-bcs-010@cuiatd.edu.pk',
          sharedAt: now,
        ),
        ownerContact: ContactShare(
          whatsappE164: '+923009998887',
          sharedAt: now,
        ),
        events: const [],
        createdAt: now,
        updatedAt: now,
      );

      final launcher = _RecordingLinkLauncher();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            externalLinkLauncherProvider.overrideWithValue(launcher),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: Scaffold(
              body: SingleChildScrollView(
                child: ExchangeContactCard(
                  exchange: exchange,
                  viewerUid: 'u-owner',
                  viewerName: 'Sara K.',
                  viewerEmail: 'sp24-bcs-001@cuiatd.edu.pk',
                  options: ExchangeOptionsBundle.fallback,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byTooltip('Open WhatsApp'));
      await tester.tap(find.byTooltip('Open Instagram'));
      await tester.tap(find.byTooltip('Send email'));
      await tester.pumpAndSettle();

      expect(
        launcher.launched.map((u) => u.toString()).toList(),
        [
          'https://wa.me/923001234567',
          'https://instagram.com/ali.cs',
          'mailto:sp24-bcs-010@cuiatd.edu.pk',
        ],
      );
    },
  );

  testWidgets(
    'ExchangeContactCard shows copy fallback snackbar when launch fails',
    (tester) async {
      final now = DateTime.utc(2026, 12, 22, 12, 0);
      final exchange = ExchangeModel(
        id: 'ex-21',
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
        note: 'Need it for DLD lab.',
        status: ExchangeStatus.accepted,
        requesterContact: ContactShare(
          whatsappE164: '+923001234567',
          sharedAt: now,
        ),
        ownerContact: ContactShare(
          whatsappE164: '+923009998887',
          sharedAt: now,
        ),
        events: const [],
        createdAt: now,
        updatedAt: now,
      );

      final launcher = _RecordingLinkLauncher(result: false);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            externalLinkLauncherProvider.overrideWithValue(launcher),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: Scaffold(
              body: SingleChildScrollView(
                child: ExchangeContactCard(
                  exchange: exchange,
                  viewerUid: 'u-owner',
                  viewerName: 'Sara K.',
                  viewerEmail: 'sp24-bcs-001@cuiatd.edu.pk',
                  options: ExchangeOptionsBundle.fallback,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byTooltip('Open WhatsApp'));
      await tester.pumpAndSettle();

      expect(
        find.text('Could not open WhatsApp. You can copy it instead.'),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'ExchangeMeetingCard schedules and cancels 30-min reminder on confirmed meetings',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final now = DateTime.now().toUtc();
      final meetingAt = now.add(const Duration(hours: 3));

      final exchange = ExchangeModel(
        id: 'ex-rem-1',
        listingId: 'l-1',
        listingTitle: 'Digital Logic Lab Kit',
        listingType: 'physical_resource',
        listingCategorySlug: 'lab-equipment',
        listingCategoryName: 'Lab equipment',
        requesterId: 'u-req',
        requesterName: 'Ali R.',
        ownerId: 'u-owner',
        ownerName: 'Sara K.',
        participants: const ['u-req', 'u-owner'],
        mode: 'lend',
        note: 'Need it for DLD lab.',
        status: ExchangeStatus.accepted,
        meeting: MeetingPlan(
          format: MeetingFormat.inPerson,
          spotId: 'spot-lib',
          spotName: 'Central Library Gate (Main)',
          meetingAt: meetingAt,
          proposedById: 'u-req',
          proposedByName: 'Ali R.',
          proposedAt: now,
          confirmedById: 'u-owner',
          confirmedAt: now,
        ),
        events: const [],
        createdAt: now,
        updatedAt: now,
      );

      final fakeReminders = _FakeReminderService();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            meetingReminderServiceProvider.overrideWithValue(fakeReminders),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: Scaffold(
              body: SingleChildScrollView(
                child: ExchangeMeetingCard(
                  exchange: exchange,
                  viewerUid: 'u-owner',
                  viewerName: 'Sara K.',
                  options: ExchangeOptionsBundle.fallback,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Enable reminder
      await tester.tap(find.text('Remind me 30 min before'));
      await tester.pumpAndSettle();

      expect(fakeReminders.scheduledIds, ['ex-rem-1']);
      expect(find.text('Reminder set (30 min before)'), findsOneWidget);
      expect(prefs.getString('swapspace.meeting_reminders'), contains('ex-rem-1'));

      // Tap again to cancel reminder
      await tester.tap(find.text('Reminder set (30 min before)'));
      await tester.pumpAndSettle();

      expect(fakeReminders.cancelledIds, ['ex-rem-1']);
      expect(find.text('Remind me 30 min before'), findsOneWidget);

      // Verify tooSoon feedback snackbar
      final tooSoonReminders = _FakeReminderService(
        nextResult: ReminderScheduleResult.tooSoon,
      );
      await tester.pumpWidget(
        ProviderScope(
          key: const ValueKey('too-soon'),
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            meetingReminderServiceProvider.overrideWithValue(tooSoonReminders),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: Scaffold(
              body: SingleChildScrollView(
                child: ExchangeMeetingCard(
                  exchange: exchange,
                  viewerUid: 'u-owner',
                  viewerName: 'Sara K.',
                  options: ExchangeOptionsBundle.fallback,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Remind me 30 min before'));
      await tester.pumpAndSettle();
      expect(
        find.text('This meeting starts in less than 30 minutes.'),
        findsOneWidget,
      );
    },
  );
}
