import 'package:flutter/material.dart';

import '../theme/swap_colors.dart';

enum SwapBadgeTone { neutral, info, success, warning, danger, need }

/// Soft-tinted pill badge with icon + label (DESIGN.md v3 §6.3).
/// Colour is never the only cue: every badge carries both an icon and text.
class SwapBadge extends StatelessWidget {
  const SwapBadge({
    super.key,
    required this.label,
    required this.icon,
    this.tone = SwapBadgeTone.neutral,
  });

  final String label;
  final IconData icon;
  final SwapBadgeTone tone;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final (bg, fg) = switch (tone) {
      SwapBadgeTone.neutral => (c.surfaceMuted, c.textMuted),
      SwapBadgeTone.info => (c.infoBg, c.infoText),
      SwapBadgeTone.success => (c.successBg, c.successText),
      SwapBadgeTone.warning => (c.warningBg, c.warningText),
      SwapBadgeTone.danger => (c.dangerBg, c.dangerText),
      SwapBadgeTone.need => (c.needSoft, c.need),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: fg),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(color: fg),
            ),
          ),
        ],
      ),
    );
  }
}
