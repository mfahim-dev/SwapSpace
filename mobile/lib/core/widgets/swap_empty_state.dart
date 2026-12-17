import 'package:material_ui/material_ui.dart';

import '../theme/swap_colors.dart';
import '../theme/swap_theme.dart';

/// Calm empty or error card (DESIGN.md v3 §6.7): title, one plain sentence,
/// and at most one primary action button. Never a blank screen.
class SwapEmptyState extends StatelessWidget {
  const SwapEmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
    this.isError = false,
  });

  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final iconBg = isError ? c.dangerBg : c.surfaceMuted;
    final iconFg = isError ? c.dangerText : c.primary;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
        border: Border.all(color: isError ? c.dangerSolid : c.border),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: iconBg,
              borderRadius: BorderRadius.circular(SwapTheme.radiusSm),
            ),
            child: Icon(icon, size: 22, color: iconFg),
          ),
          const SizedBox(height: 16),
          Text(
            title,
            textAlign: TextAlign.center,
            style: textTheme.titleLarge,
          ),
          const SizedBox(height: 8),
          Text(
            message,
            textAlign: TextAlign.center,
            style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 20),
            FilledButton(
              onPressed: onAction,
              child: Text(actionLabel!),
            ),
          ],
        ],
      ),
    );
  }
}
