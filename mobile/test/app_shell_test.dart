import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:swapspace_mobile/app.dart';
import 'package:swapspace_mobile/core/theme/swap_colors.dart';
import 'package:swapspace_mobile/core/theme/theme_provider.dart';

void main() {
  testWidgets('switches across all 5 tabs with zero overflow at 360px width', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();

    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
        ],
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Home is next'), findsOneWidget);

    await tester.tap(find.text('Browse'));
    await tester.pumpAndSettle();
    expect(find.text('Browse is next'), findsOneWidget);

    await tester.tap(find.text('Post'));
    await tester.pumpAndSettle();
    expect(find.text('Post something is next'), findsOneWidget);

    await tester.tap(find.text('Exchanges'));
    await tester.pumpAndSettle();
    expect(find.text('Exchanges is next'), findsOneWidget);

    await tester.tap(find.text('My posts'));
    await tester.pumpAndSettle();
    expect(find.text('My posts is next'), findsOneWidget);
  });

  testWidgets('toggles light and dark theme and persists choice', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
        ],
        child: const SwapSpaceApp(),
      ),
    );
    await tester.pumpAndSettle();

    // Default test platform brightness is light.
    var scaffold = tester.widget<Scaffold>(find.byType(Scaffold).first);
    expect(
      Theme.of(tester.element(find.byType(Scaffold).first)).extension<SwapColors>()?.bgAlt,
      SwapColors.light.bgAlt,
    );
    expect(scaffold, isNotNull);

    await tester.tap(find.byTooltip('Switch to dark theme'));
    await tester.pumpAndSettle();

    expect(
      Theme.of(tester.element(find.byType(Scaffold).first)).extension<SwapColors>()?.bgAlt,
      SwapColors.dark.bgAlt,
    );
    expect(prefs.getString('swapspace.theme_mode'), 'dark');
  });
}
