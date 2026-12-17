import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

const String _themeStorageKey = 'swapspace.theme_mode';

/// Provided in `main.dart` (or overridden in tests) so theme & preference
/// notifiers can read synchronously without a white flash on startup.
final sharedPreferencesProvider = Provider<SharedPreferences?>((ref) => null);

class ThemeModeNotifier extends Notifier<ThemeMode> {
  @override
  ThemeMode build() {
    final prefs = ref.watch(sharedPreferencesProvider);
    final saved = prefs?.getString(_themeStorageKey);
    return switch (saved) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
  }

  /// Flips between light and dark based on the currently rendered brightness,
  /// matching the web header's one-tap theme button.
  void toggle(Brightness currentBrightness) {
    final next = currentBrightness == Brightness.dark
        ? ThemeMode.light
        : ThemeMode.dark;
    setMode(next);
  }

  void setMode(ThemeMode mode) {
    state = mode;
    final prefs = ref.read(sharedPreferencesProvider);
    if (prefs == null) return;
    if (mode == ThemeMode.system) {
      unawaited(prefs.remove(_themeStorageKey));
    } else {
      unawaited(prefs.setString(_themeStorageKey, mode.name));
    }
  }
}

final themeModeProvider = NotifierProvider<ThemeModeNotifier, ThemeMode>(
  ThemeModeNotifier.new,
);
