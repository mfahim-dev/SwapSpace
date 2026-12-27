import 'dart:convert';
import 'dart:typed_data';

import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../theme/swap_colors.dart';

/// Safely decodes a base64 image string, returning `null` if empty or invalid.
Uint8List? decodeBase64Image(String? raw) {
  if (raw == null || raw.isEmpty) return null;
  try {
    final bytes = base64Decode(raw);
    return bytes.isEmpty ? null : bytes;
  } catch (_) {
    return null;
  }
}

/// Deterministic category art tile (DESIGN.md v3 §14):
/// blue tint for offers, coral tint for needs, category-matched Lucide icon,
/// subtle deterministic gradient angle from `postId`, and optional `Hero` tag
/// for smooth transitions into detail screens.
class CategoryArtTile extends StatelessWidget {
  const CategoryArtTile({
    super.key,
    required this.postId,
    required this.categorySlug,
    required this.isNeed,
    this.listingType,
    this.photoBase64,
    this.size = 64,
    this.width,
    this.height,
    this.borderRadius = 14,
    this.heroTag,
  });

  final String postId;
  final String categorySlug;
  final bool isNeed;
  final String? listingType;
  final String? photoBase64;
  final double size;
  final double? width;
  final double? height;
  final double borderRadius;
  final String? heroTag;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = context.isDarkMode;
    final hash = postId.codeUnits.fold<int>(0, (acc, v) => (acc * 31 + v) & 0x7fffffff);

    const alignments = [
      (Alignment.topLeft, Alignment.bottomRight),
      (Alignment.topRight, Alignment.bottomLeft),
      (Alignment.bottomLeft, Alignment.topRight),
      (Alignment.centerLeft, Alignment.centerRight),
    ];
    final (begin, end) = alignments[hash % alignments.length];

    final startColor = isNeed
        ? (dark ? const Color(0xFF3A1A12) : const Color(0xFFFFE4DA))
        : (dark ? const Color(0xFF171D48) : const Color(0xFFE3E8FF));
    final endColor = isNeed
        ? (dark ? const Color(0xFF21110D) : const Color(0xFFFFF2ED))
        : (dark ? const Color(0xFF10132A) : const Color(0xFFF2F4FF));
    final iconColor = isNeed ? c.need : c.primary;

    final w = width ?? size;
    final h = height ?? size;
    final iconSize = (h * 0.42).clamp(24.0, 56.0);
    final photoBytes = decodeBase64Image(photoBase64);

    final fallbackArt = Stack(
      alignment: Alignment.center,
      children: [
        if (h >= 100)
          Positioned(
            right: -12,
            bottom: -14,
            child: Icon(
              _iconForCategory(categorySlug, listingType),
              size: iconSize * 1.9,
              color: iconColor.withValues(alpha: dark ? 0.12 : 0.09),
            ),
          ),
        Icon(
          _iconForCategory(categorySlug, listingType),
          size: iconSize,
          color: iconColor,
        ),
      ],
    );

    final tile = Container(
      width: w,
      height: h,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(borderRadius),
        gradient: LinearGradient(
          begin: begin,
          end: end,
          colors: [startColor, endColor],
        ),
        border: Border.all(color: c.border.withValues(alpha: 0.7)),
      ),
      child: photoBytes != null
          ? Image.memory(
              photoBytes,
              width: w,
              height: h,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => fallbackArt,
            )
          : fallbackArt,
    );

    if (heroTag == null) return tile;
    return Hero(tag: heroTag!, child: tile);
  }

  static IconData _iconForCategory(String slug, String? listingType) {
    final lower = slug.toLowerCase();
    if (listingType == 'digital_resource') return LucideIcons.fileText;
    if (lower.contains('computer') || lower.contains('cs') || lower.contains('prog')) {
      return LucideIcons.code;
    }
    if (lower.contains('math') || lower.contains('stat')) {
      return LucideIcons.sigma;
    }
    if (lower.contains('elec') || lower.contains('eng') || lower.contains('circuit')) {
      return LucideIcons.cpu;
    }
    if (lower.contains('phys') || lower.contains('chem')) {
      return LucideIcons.atom;
    }
    if (lower.contains('pharm') || lower.contains('bio') || lower.contains('med')) {
      return LucideIcons.flaskConical;
    }
    if (lower.contains('manage') || lower.contains('econ') || lower.contains('bus')) {
      return LucideIcons.briefcase;
    }
    if (lower.contains('writ') || lower.contains('eng') || lower.contains('lang')) {
      return LucideIcons.bookOpen;
    }
    if (lower.contains('design') || lower.contains('media') || lower.contains('art')) {
      return LucideIcons.palette;
    }
    if (listingType == 'skill') return LucideIcons.lightbulb;
    return LucideIcons.package;
  }
}
