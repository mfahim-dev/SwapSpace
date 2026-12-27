import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/theme_provider.dart';
import 'swap_notice.dart';

const String _dismissedHintsKey = 'swapspace.dismissed_hints';

/// Tracks which first-time onboarding hints the student has dismissed,
/// persisted in [SharedPreferences] so each hint only appears once per device.
class DismissedHintsNotifier extends Notifier<Set<String>> {
  @override
  Set<String> build() {
    final prefs = ref.watch(sharedPreferencesProvider);
    final saved = prefs?.getStringList(_dismissedHintsKey);
    return saved == null ? <String>{} : saved.toSet();
  }

  void dismiss(String id) {
    if (state.contains(id)) return;
    final next = {...state, id};
    state = next;
    final prefs = ref.read(sharedPreferencesProvider);
    if (prefs != null) {
      unawaited(prefs.setStringList(_dismissedHintsKey, next.toList()));
    }
  }
}

final dismissedHintsProvider =
    NotifierProvider<DismissedHintsNotifier, Set<String>>(
  DismissedHintsNotifier.new,
);

/// A calm, dismissible one-time hint card matching the web app's `FirstTimeHint`.
class FirstTimeHint extends ConsumerWidget {
  const FirstTimeHint({
    super.key,
    required this.id,
    required this.title,
    required this.message,
    this.margin = EdgeInsets.zero,
  });

  final String id;
  final String title;
  final String message;
  final EdgeInsetsGeometry margin;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dismissed = ref.watch(
      dismissedHintsProvider.select((ids) => ids.contains(id)),
    );
    if (dismissed) return const SizedBox.shrink();

    return Padding(
      padding: margin,
      child: SwapNotice(
        tone: SwapNoticeTone.info,
        icon: LucideIcons.lightbulb,
        title: title,
        message: message,
        action: TextButton(
          onPressed: () => ref.read(dismissedHintsProvider.notifier).dismiss(id),
          style: TextButton.styleFrom(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            minimumSize: const Size(0, 36),
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ),
          child: const Text('Got it'),
        ),
      ),
    );
  }
}
