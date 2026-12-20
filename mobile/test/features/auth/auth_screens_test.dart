import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/app.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_error_messages.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';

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

    // Clear error and log in successfully.
    fakeAuth.loginError = null;
    await tester.tap(find.widgetWithText(FilledButton, 'Log in'));
    await tester.pumpAndSettle();

    expect(find.text('Home is next'), findsOneWidget);
  });

  testWidgets('Sign up rejects non-campus email and creates account for campus email', (
    tester,
  ) async {
    _usePhoneViewport(tester);
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final fakeAuth = FakeAuthRepository();
    final fakeProfile = FakeProfileRepository();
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

    await tester.tap(find.text('Join with campus email'));
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'Sara K.');
    await tester.enterText(fields.at(1), 'sara@gmail.com');
    await tester.enterText(fields.at(2), 'Campus123');
    await tester.enterText(fields.at(3), 'Campus123');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Join SwapSpace'));
    await tester.tap(find.widgetWithText(FilledButton, 'Join SwapSpace'));
    await tester.pumpAndSettle();

    expect(find.textContaining('@cuiatd.edu.pk'), findsAtLeastNWidgets(1));

    await tester.enterText(fields.at(1), 'fa23-bcs-011@cuiatd.edu.pk');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Join SwapSpace'));
    await tester.tap(find.widgetWithText(FilledButton, 'Join SwapSpace'));
    await tester.pumpAndSettle();

    expect(find.text('Home is next'), findsOneWidget);
    // Unverified sign-up shows the non-blocking confirmation banner.
    expect(find.text('Confirm your campus email'), findsOneWidget);
  });
}
