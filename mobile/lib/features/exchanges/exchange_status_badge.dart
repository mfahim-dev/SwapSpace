import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/widgets/swap_badge.dart';
import 'exchange_model.dart';
import 'exchange_options_model.dart';

/// Consistent status badge for every exchange screen (DESIGN.md v3 §6.3:
/// icon + label, semantic tone).
class ExchangeStatusBadge extends StatelessWidget {
  const ExchangeStatusBadge({
    super.key,
    required this.status,
    required this.options,
  });

  final String status;
  final ExchangeOptionsBundle options;

  @override
  Widget build(BuildContext context) {
    final (tone, icon) = switch (status) {
      ExchangeStatus.pending => (SwapBadgeTone.warning, LucideIcons.clock),
      ExchangeStatus.accepted => (SwapBadgeTone.info, LucideIcons.handshake),
      ExchangeStatus.inProgress => (
        SwapBadgeTone.info,
        LucideIcons.arrowLeftRight,
      ),
      ExchangeStatus.completed => (
        SwapBadgeTone.success,
        LucideIcons.circleCheck,
      ),
      ExchangeStatus.rejected => (SwapBadgeTone.danger, LucideIcons.circleX),
      ExchangeStatus.cancelled => (SwapBadgeTone.neutral, LucideIcons.ban),
      _ => (SwapBadgeTone.neutral, LucideIcons.circle),
    };

    return SwapBadge(
      label: options.statusLabel(status),
      icon: icon,
      tone: tone,
    );
  }
}
