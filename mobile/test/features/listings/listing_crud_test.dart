import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/app.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';
import 'package:swapspace_mobile/core/widgets/listing_photo_gallery.dart';
import 'package:swapspace_mobile/core/widgets/post_card.dart';
import 'package:swapspace_mobile/features/auth/auth_provider.dart';
import 'package:swapspace_mobile/features/auth/auth_user.dart';
import 'package:swapspace_mobile/features/browse/browse_screen.dart';
import 'package:swapspace_mobile/features/listings/listing_form_screen.dart';
import 'package:swapspace_mobile/features/listings/listing_model.dart';
import 'package:swapspace_mobile/features/listings/listing_photo_picker.dart';
import 'package:swapspace_mobile/features/listings/listing_repository.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_model.dart';
import 'package:swapspace_mobile/features/meta/listing_meta_repository.dart';
import 'package:swapspace_mobile/features/needs/need_repository.dart';
import 'package:swapspace_mobile/features/profile/campus_repository.dart';
import 'package:swapspace_mobile/features/profile/profile_model.dart';
import 'package:swapspace_mobile/features/profile/profile_repository.dart';
import 'package:swapspace_mobile/features/saved/saved_repository.dart';

import '../../helpers/fake_repositories.dart';

// Valid 1x1 transparent PNG bytes for testing Image.memory rendering.
const String _tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

class _FakeItemPhotoPicker implements ItemPhotoPicker {
  _FakeItemPhotoPicker(this._responses);

  final List<Uint8List?> _responses;
  int _index = 0;

  @override
  Future<Uint8List?> pick(ImageSource source) async {
    if (_index >= _responses.length) return null;
    return _responses[_index++];
  }
}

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

  testWidgets(
    'ListingFormScreen attaches, removes, and enforces size cap on item photos',
    (tester) async {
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
      final picker = _FakeItemPhotoPicker([
        base64Decode(_tinyPngBase64),
        Uint8List(Listing.maxPhotoBytes + 10), // oversized image
      ]);
      addTearDown(() {
        fakeAuth.dispose();
        fakeProfile.dispose();
        fakeListings.dispose();
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            profileRepositoryProvider.overrideWithValue(fakeProfile),
            listingMetaRepositoryProvider.overrideWithValue(
              FakeListingMetaRepository(),
            ),
            listingRepositoryProvider.overrideWithValue(fakeListings),
            itemPhotoPickerProvider.overrideWithValue(picker),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const ListingFormScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final listScrollable = find
          .descendant(
            of: find.byType(ListView),
            matching: find.byType(Scrollable),
          )
          .first;

      final addPhotoButton = find.text('Add photo');
      await tester.scrollUntilVisible(
        addPhotoButton,
        250,
        scrollable: listScrollable,
      );
      await tester.ensureVisible(addPhotoButton);
      await tester.pumpAndSettle();

      // Add a valid photo from gallery
      await tester.tap(addPhotoButton);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Choose from gallery'));
      await tester.pumpAndSettle();

      expect(find.text('1 / 3'), findsOneWidget);
      expect(find.text('Cover'), findsOneWidget);

      // Oversized photo is rejected cleanly
      await tester.ensureVisible(addPhotoButton);
      await tester.tap(addPhotoButton);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Choose from gallery'));
      await tester.pumpAndSettle();

      expect(find.text('1 / 3'), findsOneWidget);

      // Removing photo resets count to 0 / 3
      await tester.tap(find.byTooltip('Remove photo'));
      await tester.pumpAndSettle();
      expect(find.text('0 / 3'), findsOneWidget);
    },
  );

  testWidgets(
    'ListingPhotoGallery & PostCard render attached item photos and open zoom lightbox',
    (tester) async {
      final now = DateTime.utc(2026, 12, 22);
      final listing = Listing(
        id: 'l-photo',
        ownerId: 'u2',
        ownerName: 'Sara K.',
        type: 'physical_resource',
        categorySlug: 'electronics',
        categoryName: 'Electrical & Electronics',
        title: 'Casio fx-991EX Calculator',
        description: 'Barely used, works smoothly.',
        exchangeModes: const ['lend'],
        condition: 'good',
        photosBase64: const [_tinyPngBase64, _tinyPngBase64],
        createdAt: now,
        updatedAt: now,
      );

      expect(listing.hasPhotos, isTrue);
      expect(listing.coverPhotoBase64, _tinyPngBase64);
      expect(listing.toCreateMap()['photosBase64'], hasLength(2));

      await tester.pumpWidget(
        MaterialApp(
          theme: SwapTheme.light(),
          home: Scaffold(
            body: ListView(
              children: [
                ListingPhotoGallery(
                  postId: listing.id,
                  categorySlug: listing.categorySlug,
                  listingType: listing.type,
                  photosBase64: listing.photosBase64,
                ),
                PostCard.listing(
                  listing: listing,
                  meta: ListingMetaBundle.fallback,
                  isOwn: false,
                  onTap: () {},
                ),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('1 / 2'), findsOneWidget);
      expect(find.byType(Image), findsAtLeastNWidgets(2));

      // Tapping gallery opens full-screen InteractiveViewer lightbox
      await tester.tap(find.byType(ListingPhotoGallery));
      await tester.pumpAndSettle();
      expect(find.byType(InteractiveViewer), findsOneWidget);

      await tester.tap(find.byTooltip('Close photo'));
      await tester.pumpAndSettle();
      expect(find.byType(InteractiveViewer), findsNothing);
    },
  );

  testWidgets(
    'BrowseScreen paginates listings with Load more and keeps myListingsProvider complete',
    (tester) async {
      final now = DateTime.utc(2026, 12, 22);
      final seeded = [
        for (var i = 0; i < 55; i++)
          Listing(
            id: 'l-$i',
            ownerId: i == 54 ? 'u-me' : 'u-other',
            ownerName: i == 54 ? 'Muhammad Fahim' : 'Classmate $i',
            type: 'physical_resource',
            categorySlug: 'computer-science',
            categoryName: 'Computer Science',
            title: 'Campus Item #$i',
            description: 'Helpful campus study item number $i.',
            exchangeModes: const ['lend'],
            condition: 'good',
            createdAt: now.subtract(Duration(minutes: i)),
            updatedAt: now.subtract(Duration(minutes: i)),
          ),
      ];

      const me = AuthUser(
        uid: 'u-me',
        email: 'sp24-bcs-084@cuiatd.edu.pk',
        emailVerified: true,
        displayName: 'Muhammad Fahim',
      );
      final fakeAuth = FakeAuthRepository(initialUser: me);
      final fakeListings = FakeListingRepository(initial: seeded);
      final fakeNeeds = FakeNeedRepository();
      final fakeSaved = FakeSavedRepository();
      addTearDown(() {
        fakeAuth.dispose();
        fakeListings.dispose();
        fakeNeeds.dispose();
        fakeSaved.dispose();
      });

      final container = ProviderContainer(
        overrides: [
          authRepositoryProvider.overrideWithValue(fakeAuth),
          listingRepositoryProvider.overrideWithValue(fakeListings),
        ],
      );
      addTearDown(container.dispose);

      // Owner-scoped myListingsProvider returns item #54 even though Browse page 1 only loads 50
      final myItems = await container.read(myListingsProvider.future);
      expect(myItems.map((l) => l.id), ['l-54']);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(fakeAuth),
            listingMetaRepositoryProvider.overrideWithValue(
              FakeListingMetaRepository(),
            ),
            listingRepositoryProvider.overrideWithValue(fakeListings),
            needRepositoryProvider.overrideWithValue(fakeNeeds),
            savedRepositoryProvider.overrideWithValue(fakeSaved),
          ],
          child: MaterialApp(
            theme: SwapTheme.light(),
            home: const Scaffold(body: BrowseScreen()),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(fakeListings.lastRequestedLimit, listingsPageSize);
      expect(find.text('50 listings'), findsOneWidget);

      final loadMoreButton = find.text('Load more');
      await tester.scrollUntilVisible(
        loadMoreButton,
        600,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(loadMoreButton);
      await tester.tap(loadMoreButton);
      await tester.pumpAndSettle();

      expect(fakeListings.lastRequestedLimit, listingsPageSize * 2);
      expect(find.text('Load more'), findsNothing);
    },
  );
}
