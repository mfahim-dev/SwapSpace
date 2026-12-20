import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firebase_bootstrap.dart';
import 'auth_repository.dart';
import 'auth_user.dart';

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  final bootstrap = ref.watch(firebaseBootstrapProvider);
  if (!bootstrap.isInitialized) {
    return const UnconfiguredAuthRepository();
  }
  return FirebaseAuthRepository();
});

final authStateProvider = StreamProvider<AuthUser?>((ref) {
  return ref.watch(authRepositoryProvider).authStateChanges();
});

final currentAuthUserProvider = Provider<AuthUser?>((ref) {
  final asyncUser = ref.watch(authStateProvider);
  return asyncUser.valueOrNull ?? ref.watch(authRepositoryProvider).currentUser;
});
