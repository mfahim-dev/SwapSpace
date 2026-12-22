import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/router/app_router.dart';
import 'core/theme/swap_theme.dart';
import 'core/theme/theme_provider.dart';

class SwapSpaceApp extends ConsumerWidget {
  const SwapSpaceApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final themeMode = ref.watch(themeModeProvider);
    final router = ref.watch(appRouterProvider);

    return MaterialApp.router(
      title: 'SwapSpace',
      debugShowCheckedModeBanner: false,
      theme: SwapTheme.light(),
      darkTheme: SwapTheme.dark(),
      themeMode: themeMode,
      themeAnimationDuration: Duration.zero,
      routerConfig: router,
    );
  }
}
