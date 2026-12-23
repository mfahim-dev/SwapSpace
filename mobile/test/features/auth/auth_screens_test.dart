import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/app.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_error_messages.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/auth/mobile_otp_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_options_repository.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_repository.dart';
import 'package:swapspace_mobile/features/listings/listing_repository.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/needs/need_repository.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/saved/saved_repository.dart';

import '../../helpers/fake_repositories.dart';

void _usePhoneViewport(WidgetTester tester) {
  tester.view.physicalSize = const Size(430, 932);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(() {
    tester.view.resetPhysicalSize();
    tester.view.resetDevicePixelRatio();
  });
}

void main() {
  testWidgets('Login shows friendly error on invalid credentials and succeeds otherwise', (
    tester,
  ) async {
    _usePhoneViewport(tester);
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final fakeAuth = FakeAuthRepository(
      loginError: const AuthFailure(
        code: 'invalid-credential',
        message: "That email and password don't match. Check them and try again.",
      ),
    );
    final fakeProfile = FakeProfileRepository();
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
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          authRepositoryProvider.overrideWithValue(fakeAuth),
          mobileOtpRepositoryProvider.overrideWithValue(
            FakeMobileOtpRepository(),
          ),
          profileRepositoryProvider.overrideWithValue(fakeProfile),
          campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
          listingMetaRepositoryProvider.overrideWithValue(
            FakeListingMetaRepository(),
          ),
          listingRepositoryProvider.overrideWithValue(fakeListings),
          needRepositoryProvider.overrideWithValue(fakeNeeds),
          savedRepositoryProvider.overrideWithValue(fakeSaved),
        ],
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Log in'));
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'sp24-bcs-084@cuiatd.edu.pk');
    await tester.enterText(fields.at(1), 'wrongpass1');
    await tester.tap(find.widgetWithText(FilledButton, 'Log in'));
    await tester.pumpAndSettle();

    expect(
      find.text("That email and password don't match. Check them and try again."),
      findsOneWidget,
    );

    fakeAuth.loginError = null;
    await tester.tap(find.widgetWithText(FilledButton, 'Log in'));
    await tester.pumpAndSettle();

    expect(find.text('New on campus'), findsOneWidget);
  });

  testWidgets(
    'Sign up rejects non-campus email, gates on 6-digit OTP verification, and unlocks Home',
    (tester) async {
      _usePhoneViewport(tester);
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final fakeAuth = FakeAuthRepository();
      final fakeOtp = FakeMobileOtpRepository(expectedCode: '482910');
      final fakeProfile = FakeProfileRepository();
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
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            authRepositoryProvider.overrideWithValue(fakeAuth),
            mobileOtpRepositoryProvider.overrideWithValue(fakeOtp),
            profileRepositoryProvider.overrideWithValue(fakeProfile),
            campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
            listingMetaRepositoryProvider.overrideWithValue(
              FakeListingMetaRepository(),
            ),
            listingRepositoryProvider.overrideWithValue(fakeListings),
            needRepositoryProvider.overrideWithValue(fakeNeeds),
            savedRepositoryProvider.overrideWithValue(fakeSaved),
          ],
          child: const SwapSpaceApp(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Join with campus email'));
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'Sara K.');
      await tester.enterText(fields.at(1), 'sara@gmail.com');
      await tester.enterText(fields.at(2), 'Campus123');
      await tester.enterText(fields.at(3), 'Campus123');
      await tester.ensureVisible(
        find.widgetWithText(FilledButton, 'Join SwapSpace'),
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Join SwapSpace'));
      await tester.pumpAndSettle();

      expect(find.textContaining('@cuiatd.edu.pk'), findsAtLeastNWidgets(1));

      await tester.enterText(fields.at(1), 'fa23-bcs-011@cuiatd.edu.pk');
      await tester.ensureVisible(
        find.widgetWithText(FilledButton, 'Join SwapSpace'),
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Join SwapSpace'));
      await tester.pumpAndSettle();

      // Strictly blocked on VerifyEmailScreen until the 6-digit code is entered.
      expect(find.text('Verify your campus email'), findsOneWidget);
      expect(find.text('New on campus'), findsNothing);
      expect(fakeOtp.sendCount, 1);

      // Wrong 6-digit code shows inline error and keeps Home locked.
      await tester.enterText(find.byType(TextFormField), '111111');
      await tester.tap(find.widgetWithText(FilledButton, 'Verify email'));
      await tester.pumpAndSettle();
      expect(
        find.text('That 6-digit code is incorrect (4 tries left).'),
        findsOneWidget,
      );
      expect(find.text('New on campus'), findsNothing);

      // Correct 6-digit code marks profile verified and unlocks Home.
      await tester.enterText(find.byType(TextFormField), '482910');
      await tester.tap(find.widgetWithText(FilledButton, 'Verify email'));
      await tester.pumpAndSettle();

      expect(find.text('New on campus'), findsOneWidget);
    },
  );

  testWidgets(
    'Already-verified returning student lands on Home without sending a duplicate OTP email',
    (tester) async {
      _usePhoneViewport(tester);
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final fakeAuth = FakeAuthRepository(
        initialUser: const AuthUser(
          uid: 'u-verified',
          email: 'fa23-bcs-099@cuiatd.edu.pk',
          emailVerified: false, // Verified via SwapSpace OTP in Firestore, not Firebase link
          displayName: 'Ali R.',
        ),
      );
      final fakeOtp = FakeMobileOtpRepository();
      final fakeProfile = FakeProfileRepository(
        initial: {
          'u-verified': const StudentProfile(
            uid: 'u-verified',
            email: 'fa23-bcs-099@cuiatd.edu.pk',
            displayName: 'Ali R.',
            emailVerified: true,
            campusId: 'main',
            campusName: 'Main campus',
          ),
        },
      );
      final fakeListings = FakeListingRepository();
      final fakeNeeds = FakeNeedRepository();
      final fakeSaved = FakeSavedRepository();
      final fakeExchanges = FakeExchangeRepository();
      addTearDown(() {
        fakeAuth.dispose();
        fakeProfile.dispose();
        fakeListings.dispose();
        fakeNeeds.dispose();
        fakeSaved.dispose();
        fakeExchanges.dispose();
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            authRepositoryProvider.overrideWithValue(fakeAuth),
            mobileOtpRepositoryProvider.overrideWithValue(fakeOtp),
            profileRepositoryProvider.overrideWithValue(fakeProfile),
            campusRepositoryProvider.overrideWithValue(FakeCampusRepository()),
            listingMetaRepositoryProvider.overrideWithValue(
              FakeListingMetaRepository(),
            ),
            exchangeOptionsRepositoryProvider.overrideWithValue(
              FakeExchangeOptionsRepository(),
            ),
            exchangeRepositoryProvider.overrideWithValue(fakeExchanges),
            listingRepositoryProvider.overrideWithValue(fakeListings),
            needRepositoryProvider.overrideWithValue(fakeNeeds),
            savedRepositoryProvider.overrideWithValue(fakeSaved),
          ],
          child: const SwapSpaceApp(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('New on campus'), findsOneWidget);
      expect(fakeOtp.sendCount, 0);
    },
  );
}
