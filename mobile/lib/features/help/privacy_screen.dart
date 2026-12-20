import 'package:material_ui/material_ui.dart';

import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/swap_notice.dart';

/// PRIV-01: Plain-language privacy notice honestly describing Firebase Auth,
/// Cloud Firestore, and the SwapSpace Express API metadata service.
class PrivacyScreen extends StatelessWidget {
  const PrivacyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    const sections = [
      (
        'What we keep',
        'Your campus email, display name, campus, optional study details (programme, semester, languages, bio, profile photo), the listings and needs you post, your saved bookmarks, and your exchange history.',
      ),
      (
        'Who can see what',
        'Signed-in campus students can see your display name, campus, public profile details, and active posts. Your saved WhatsApp or Instagram prefill stays private until you explicitly choose to share it inside an accepted exchange — and contacts reveal only when both students share.',
      ),
      (
        'Services that run this app',
        'This mobile app uses Firebase Authentication for sign-in, Cloud Firestore for live real-time storage of profiles, listings, needs, exchanges, and saved items, and the SwapSpace REST API (api.swapspace.page) for campus categories, campuses, and exchange rules.',
      ),
      (
        'Your choices',
        'You can edit your profile, remove your profile photo, edit or delete your own listings and needs, withdraw pending requests, or log out at any time. For account support, write to support@swapspace.page.',
      ),
    ];

    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        backgroundColor: c.bg,
        title: const Text('Privacy'),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
              children: [
                Text(
                  'PRIVACY NOTICE · UPDATED DEC 2026',
                  style: SwapTypography.microLabel(c.textMuted),
                ),
                const SizedBox(height: 8),
                Text('How we handle your data', style: textTheme.headlineLarge),
                const SizedBox(height: 16),
                const SwapNotice(
                  tone: SwapNoticeTone.info,
                  title: 'The short version',
                  message:
                      'SwapSpace is for COMSATS Abbottabad students. No ads, no selling student data, and contact details stay hidden until both sides agree to share.',
                ),
                const SizedBox(height: 20),
                for (final section in sections) ...[
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(section.$1, style: textTheme.titleLarge),
                          const SizedBox(height: 8),
                          SelectableText(
                            section.$2,
                            style: textTheme.bodyMedium?.copyWith(
                              color: c.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
