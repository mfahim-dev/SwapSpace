import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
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
}
