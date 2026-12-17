import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Build-time configuration passed via `--dart-define-from-file=env.local.json`
/// (or individual `--dart-define=KEY=VALUE` flags).
///
/// Only public values belong here: API origin, Supabase project URL, Supabase
/// publishable key, and Cloudflare Turnstile site key. Secrets stay server-side.
final class AppConfig {
  const AppConfig({
    required this.apiOrigin,
    required this.supabaseUrl,
    required this.supabasePublishableKey,
    required this.turnstileSiteKey,
    this.appVersion = '0.9.0',
    this.releaseStage = 'Beta',
  });

  factory AppConfig.fromEnvironment() {
    const rawOrigin = String.fromEnvironment(
      'API_ORIGIN',
      defaultValue: 'https://api.swapspace.page',
    );
    return AppConfig(
      apiOrigin: rawOrigin.endsWith('/')
          ? rawOrigin.substring(0, rawOrigin.length - 1)
          : rawOrigin,
      supabaseUrl: const String.fromEnvironment('SUPABASE_URL'),
      supabasePublishableKey: const String.fromEnvironment(
        'SUPABASE_PUBLISHABLE_KEY',
      ),
      turnstileSiteKey: const String.fromEnvironment('TURNSTILE_SITE_KEY'),
    );
  }

  final String apiOrigin;
  final String supabaseUrl;
  final String supabasePublishableKey;
  final String turnstileSiteKey;
  final String appVersion;
  final String releaseStage;

  String get apiBaseUrl => '$apiOrigin/api/v1';

  bool get isSupabaseConfigured =>
      supabaseUrl.isNotEmpty && supabasePublishableKey.isNotEmpty;

  bool get isTurnstileConfigured => turnstileSiteKey.isNotEmpty;

  String get versionLabel =>
      releaseStage.isEmpty ? 'v$appVersion' : '$releaseStage · v$appVersion';
}

final appConfigProvider = Provider<AppConfig>((ref) {
  return AppConfig.fromEnvironment();
});
