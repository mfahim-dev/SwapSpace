import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/swap_colors.dart';

enum SwapNoticeTone { info, success, warning, danger }

/// Inline notice banner matching DESIGN.md v3 §6.7 (radius 16, icon + text,
/// semantic bg/text pair, optional action widget).
class SwapNotice extends StatelessWidget {
  const SwapNotice({
    super.key,
    required this.message,
    this.tone = SwapNoticeTone.info,
    this.title,
    this.icon,
    this.action,
  });

  final String message;
  final SwapNoticeTone tone;
  final String? title;
  final IconData? icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final (bg, fg, defaultIcon) = switch (tone) {
      SwapNoticeTone.info => (c.infoBg, c.infoText, LucideIcons.info),
      SwapNoticeTone.success => (
        c.successBg,
        c.successText,
        LucideIcons.circleCheck,
      ),
      SwapNoticeTone.warning => (
        c.warningBg,
        c.warningText,
        LucideIcons.triangleAlert,
      ),
      SwapNoticeTone.danger => (
        c.dangerBg,
        c.dangerText,
        LucideIcons.circleAlert,
      ),
    };

    final textTheme = Theme.of(context).textTheme;

    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Icon(icon ?? defaultIcon, size: 18, color: fg),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (title != null) ...[
                    Text(
                      title!,
                      style: textTheme.titleSmall?.copyWith(color: fg),
                    ),
                    const SizedBox(height: 2),
                  ],
                  Text(
                    message,
                    style: textTheme.bodySmall?.copyWith(color: fg),
                  ),
                  if (action != null) ...[
                    const SizedBox(height: 8),
                    action!,
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
