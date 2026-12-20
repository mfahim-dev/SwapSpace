import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_notice.dart';

/// HELP-01: Plain-language guide to how SwapSpace exchanges work safely on campus.
class HelpScreen extends StatelessWidget {
  const HelpScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    const steps = [
      (
        '01',
        'Pending',
        SwapBadgeTone.warning,
        LucideIcons.clock,
        'Send a request',
        'Pick an exchange mode (swap, lend, give away, skill exchange, or free help) and add a short note. Nothing is shared until the owner agrees.',
      ),
      (
        '02',
        'Accepted',
        SwapBadgeTone.info,
        LucideIcons.check,
        'Plan a campus spot & time',
        'Propose a listed campus meeting spot and time in PKT. Both students can optionally share WhatsApp, Instagram, or campus email — revealed only when both choose to share.',
      ),
      (
        '03',
        'In progress',
        SwapBadgeTone.info,
        LucideIcons.arrowRight,
        'Meet & hand over',
        'Meet during campus hours at the agreed spot and mark the exchange as handed over.',
      ),
      (
        '04',
        'Completed',
        SwapBadgeTone.success,
        LucideIcons.circleCheck,
        'Both confirm done',
        'Both students confirm completion (or the receiver confirms on a give-away). The exchange timeline stays recorded.',
      ),
    ];

    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        backgroundColor: c.bg,
        title: const Text('How an exchange works'),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
              children: [
                Text(
                  'FOUR STEPS · EVERY ONE VISIBLE',
                  style: SwapTypography.microLabel(c.textMuted),
                ),
                const SizedBox(height: 8),
                Text('How an exchange works', style: textTheme.headlineLarge),
                const SizedBox(height: 10),
                Text(
                  'SwapSpace keeps every exchange clear from first request to completion. No money, no ratings, and no surprise contact sharing.',
                  style: textTheme.bodyLarge?.copyWith(color: c.textMuted),
                ),
                const SizedBox(height: 24),
                for (final step in steps) ...[
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(
                                step.$1,
                                style: SwapTypography.microLabel(c.textMuted),
                              ),
                              const SizedBox(width: 10),
                              SwapBadge(
                                label: step.$2,
                                icon: step.$4,
                                tone: step.$3,
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          Text(step.$5, style: textTheme.titleLarge),
                          const SizedBox(height: 6),
                          Text(
                            step.$6,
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
                const SizedBox(height: 8),
                const SwapNotice(
                  tone: SwapNoticeTone.info,
                  title: 'Meeting safely on campus',
                  message:
                      'Campus membership is a signal, not a safety guarantee. Always meet at a public listed campus spot during campus hours, and use Report if something feels wrong.',
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
