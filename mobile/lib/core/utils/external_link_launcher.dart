import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

/// Launches external URLs (WhatsApp, Instagram, email) outside SwapSpace.
///
/// Wrapped behind a provider so widget tests can verify launched URIs without
/// mocking platform channels.
abstract interface class ExternalLinkLauncher {
  Future<bool> open(Uri uri);
}

class UrlExternalLinkLauncher implements ExternalLinkLauncher {
  const UrlExternalLinkLauncher();

  @override
  Future<bool> open(Uri uri) async {
    try {
      return await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      return false;
    }
  }
}

final externalLinkLauncherProvider = Provider<ExternalLinkLauncher>(
  (ref) => const UrlExternalLinkLauncher(),
);
