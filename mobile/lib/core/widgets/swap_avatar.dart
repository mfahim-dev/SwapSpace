import 'dart:convert';
import 'dart:typed_data';

import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/swap_colors.dart';

/// Circular student avatar matching DESIGN.md v3 §6.9:
/// shows the student's uploaded photo when present, otherwise initials on
/// `surfaceMuted` with a crisp 1px border ring (never a placeholder silhouette).
class SwapAvatar extends StatelessWidget {
  const SwapAvatar({
    super.key,
    required this.name,
    this.photoBase64,
    this.size = 44,
    this.onEditTap,
  });

  final String name;
  final String? photoBase64;
  final double size;
  final VoidCallback? onEditTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final bytes = _decodeBytes(photoBase64);
    final initials = _initialsOf(name);

    final circle = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: c.surfaceMuted,
        border: Border.all(color: c.borderStrong.withValues(alpha: 0.45)),
        image: bytes != null
            ? DecorationImage(
                image: MemoryImage(bytes),
                fit: BoxFit.cover,
              )
            : null,
      ),
      alignment: Alignment.center,
      child: bytes == null
          ? Text(
              initials,
              style: TextStyle(
                fontSize: (size * 0.36).clamp(13, 28),
                fontWeight: FontWeight.w600,
                color: c.text,
                height: 1,
              ),
            )
          : null,
    );

    if (onEditTap == null) return circle;

    return Stack(
      clipBehavior: Clip.none,
      children: [
        circle,
        Positioned(
          right: -2,
          bottom: -2,
          child: Semantics(
            button: true,
            label: 'Change profile photo',
            child: InkWell(
              onTap: onEditTap,
              customBorder: const CircleBorder(),
              child: Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  color: c.brand,
                  shape: BoxShape.circle,
                  border: Border.all(color: c.surface, width: 2),
                ),
                child: Icon(
                  LucideIcons.pencil,
                  size: 13,
                  color: c.onBrand,
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  static Uint8List? _decodeBytes(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      return base64Decode(raw);
    } catch (_) {
      return null;
    }
  }

  static String _initialsOf(String raw) {
    final parts = raw
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) {
      final word = parts.first;
      return word.substring(0, word.length >= 2 ? 2 : 1).toUpperCase();
    }
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }
}
