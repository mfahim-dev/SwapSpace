import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/app.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/listings/listing_model.dart';
import 'package:swapspace_mobile/features/listings/listing_repository.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/needs/need_repository.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/saved/saved_repository.dart';

import '../../helpers/fake_repositories.dart';

void main() {
  testWidgets('Full Listing CRUD: Create, Read (Hero + SelectableText), Update, Archive, Delete', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();

    const user = AuthUser(
      uid: 'u1',
      email: 'sp24-bcs-084@cuiatd.edu.pk',
      emailVerified: true,
      displayName: 'Muhammad Fahim',
    );
    const profile = StudentProfile(
      uid: 'u1',
      email: 'sp24-bcs-084@cuiatd.edu.pk',
      displayName: 'Muhammad Fahim',
      campusId: 'main',
      campusName: 'Main campus',
    );

    final fakeAuth = FakeAuthRepository(initialUser: user);
    final fakeProfile = FakeProfileRepository(initial: {'u1': profile});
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

    // 1. Navigate to Post -> Offer something
    await tester.tap(find.text('Post'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Offer something'));
    await tester.pumpAndSettle();

    // Pick "Skill or help" so no condition is required, pick category, enter title/desc, pick mode
    await tester.tap(find.text('Skill or help'));
    await tester.pumpAndSettle();

    final listScrollable = find
        .descendant(
          of: find.byType(ListView),
          matching: find.byType(Scrollable),
        )
        .first;

    final categoryDropdown = find.byType(DropdownButtonFormField<String>);
    await tester.scrollUntilVisible(
      categoryDropdown,
      250,
      scrollable: listScrollable,
    );
    await tester.tap(categoryDropdown);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Computer Science & Programming').last);
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'Flutter & Firebase tutoring');
    await tester.enterText(
      fields.at(1),
      'Happy to walk through state management and Firestore queries on campus.',
    );

    final freeHelpChip = find.text('Free help');
    await tester.scrollUntilVisible(
      freeHelpChip,
      250,
      scrollable: listScrollable,
    );
    await tester.ensureVisible(freeHelpChip);
    await tester.tap(freeHelpChip);
    await tester.pumpAndSettle();

    final publishButton = find.widgetWithText(FilledButton, 'Publish listing');
    await tester.scrollUntilVisible(
      publishButton,
      300,
      scrollable: listScrollable,
    );
    await tester.ensureVisible(publishButton);
    await tester.tap(publishButton);
    await tester.pumpAndSettle();

    // 2. Verify Create + Read on ListingDetailScreen (Hero + SelectableText)
    expect(fakeListings.items, hasLength(1));
    expect(find.byType(Hero), findsAtLeastNWidgets(1));
    expect(find.byType(SelectableText), findsAtLeastNWidgets(1));
    expect(find.text('Flutter & Firebase tutoring'), findsOneWidget);

    // 3. Update via Edit screen
    final editButton = find.text('Edit');
    await tester.ensureVisible(editButton);
    await tester.pumpAndSettle();
    await tester.tap(editButton);
    await tester.pumpAndSettle();

    final editFields = find.descendant(
      of: find.byType(Form),
      matching: find.byType(TextFormField),
    );
    await tester.enterText(editFields.at(0), 'Flutter & Firestore help');
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pumpAndSettle();

    final saveButton = find.widgetWithText(FilledButton, 'Save changes');
    for (var i = 0; i < 6 && saveButton.evaluate().isEmpty; i++) {
      await tester.dragFrom(const Offset(12, 600), const Offset(0, -350));
      await tester.pumpAndSettle();
    }
    await tester.ensureVisible(saveButton);
    await tester.pumpAndSettle();
    await tester.tap(saveButton);
    await tester.pumpAndSettle();

    expect(fakeListings.items.single.title, 'Flutter & Firestore help');
    expect(find.text('Flutter & Firestore help'), findsOneWidget);

    // 4. Archive then Delete with confirm dialog
    await tester.tap(find.text('Archive'));
    await tester.pumpAndSettle();
    expect(fakeListings.items.single.status, 'archived');

    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Delete'));
    await tester.pumpAndSettle();

    expect(fakeListings.items, isEmpty);
  });

  testWidgets('Browse search, bookmark save, and SavedScreen private note CRUD', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(430, 932);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();

    const user = AuthUser(
      uid: 'u1',
      email: 'sp24-bcs-084@cuiatd.edu.pk',
      emailVerified: true,
      displayName: 'Muhammad Fahim',
    );
    final seedListing = Listing(
      id: 'seed-1',
      ownerId: 'u2',
      ownerName: 'Sara K.',
      type: 'physical_resource',
      categorySlug: 'engineering',
      categoryName: 'Electrical & Electronics',
      title: 'Arduino Uno lab kit',
      description: 'Includes breadboard and sensor pack.',
      exchangeModes: const ['lend'],
      condition: 'good',
      createdAt: DateTime.utc(2026, 12, 20),
      updatedAt: DateTime.utc(2026, 12, 20),
    );

    final fakeAuth = FakeAuthRepository(initialUser: user);
    final fakeProfile = FakeProfileRepository();
    final fakeListings = FakeListingRepository(initial: [seedListing]);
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

    // Open Browse and bookmark the seeded listing
    await tester.tap(find.text('Browse'));
    await tester.pumpAndSettle();
    expect(find.text('Arduino Uno lab kit'), findsOneWidget);

    await tester.tap(find.byTooltip('Save post'));
    await tester.pumpAndSettle();
    expect(fakeSaved.items, hasLength(1));

    // Open Saved posts from Drawer, add a private note, then remove
    await tester.tap(find.byTooltip('Open menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Saved posts'));
    await tester.pumpAndSettle();

    expect(find.text('Arduino Uno lab kit'), findsOneWidget);
    await tester.tap(find.text('Add note'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), 'Ask before DLD lab');
    await tester.tap(find.widgetWithText(FilledButton, 'Save note'));
    await tester.pumpAndSettle();

    expect(fakeSaved.items.single.note, 'Ask before DLD lab');
    expect(find.text('Ask before DLD lab'), findsOneWidget);

    await tester.tap(find.text('Remove'));
    await tester.pumpAndSettle();
    expect(fakeSaved.items, isEmpty);
  });
}
