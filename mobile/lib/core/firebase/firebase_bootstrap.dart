import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Holds the result of initializing Firebase at app startup.
///
/// Using native config (`google-services.json` on Android and
/// `GoogleService-Info.plist` on iOS, generated via `flutterfire configure`)
/// means the repo builds cleanly even before Firebase credentials are placed
/// locally, and surfaces a clear setup notice instead of crashing.
final class FirebaseBootstrapState {
  const FirebaseBootstrapState({
    required this.isInitialized,
    this.errorMessage,
  });

  final bool isInitialized;
  final String? errorMessage;

  static const uninitialized = FirebaseBootstrapState(
    isInitialized: false,
    errorMessage:
        'Firebase is not configured on this build yet. Run `flutterfire configure` in `mobile/` (see mobile/README.md).',
  );
}

Future<FirebaseBootstrapState> initializeFirebaseSafely() async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
    return const FirebaseBootstrapState(isInitialized: true);
  } catch (err) {
    debugPrint('Firebase initialization skipped: $err');
    return const FirebaseBootstrapState(
      isInitialized: false,
      errorMessage:
          'Firebase is not configured on this build yet. Run `flutterfire configure` in `mobile/` (see mobile/README.md).',
    );
  }
}

final firebaseBootstrapProvider = Provider<FirebaseBootstrapState>(
  (ref) => FirebaseBootstrapState.uninitialized,
);
