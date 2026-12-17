import 'package:material_ui/material_ui.dart';
import 'swap_colors.dart';

/// SwapSpace DESIGN.md v3 §3.2 app typography scale.
///
/// Uses self-hosted variable Geist (`wght` 400–700, including 620 for display
/// headings) and Geist Mono for micro labels, step numbers, and 6-digit codes.
/// Minimum text size is 13sp; inputs are always 16sp.
abstract final class SwapTypography {
  static const String sansFamily = 'Geist';
  static const String monoFamily = 'GeistMono';

  static TextStyle _geist(
    double size,
    double weight, {
    required Color color,
    double height = 1.45,
    double letterSpacing = 0,
    List<FontFeature>? fontFeatures,
  }) {
    return TextStyle(
      fontFamily: sansFamily,
      fontSize: size,
      fontWeight: _nearestWeight(weight),
      fontVariations: [FontVariation.weight(weight)],
      color: color,
      height: height,
      letterSpacing: letterSpacing,
      fontFeatures: fontFeatures,
    );
  }

  static FontWeight _nearestWeight(double weight) {
    if (weight >= 700) return FontWeight.w700;
    if (weight >= 600) return FontWeight.w600;
    if (weight >= 500) return FontWeight.w500;
    return FontWeight.w400;
  }

  static TextStyle microLabel(Color color) {
    return TextStyle(
      fontFamily: monoFamily,
      fontSize: 13,
      fontWeight: FontWeight.w500,
      fontVariations: const [FontVariation.weight(500)],
      color: color,
      height: 1.3,
      letterSpacing: 13 * 0.06,
    );
  }

  static TextStyle monoCode(Color color, {double size = 28}) {
    return TextStyle(
      fontFamily: monoFamily,
      fontSize: size,
      fontWeight: FontWeight.w500,
      fontVariations: const [FontVariation.weight(500)],
      color: color,
      height: 1.2,
      letterSpacing: 6,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  static TextStyle tabularNumber(
    Color color, {
    double size = 28,
    double weight = 620,
  }) {
    return _geist(
      size,
      weight,
      color: color,
      height: 1.1,
      letterSpacing: -0.03 * size,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  static TextTheme textTheme(SwapColors colors) {
    return TextTheme(
      // Page title h1 (32sp, weight 620, tight tracking -0.04em)
      headlineLarge: _geist(
        32,
        620,
        color: colors.text,
        height: 1.08,
        letterSpacing: -1.28,
      ),
      // Section h2 (22sp, weight 600, tracking -0.03em)
      headlineMedium: _geist(
        22,
        600,
        color: colors.text,
        height: 1.2,
        letterSpacing: -0.66,
      ),
      // Dialog / sheet title (24sp, weight 600, tracking -0.03em)
      headlineSmall: _geist(
        24,
        600,
        color: colors.text,
        height: 1.2,
        letterSpacing: -0.72,
      ),
      // Card title h3 (19sp, weight 600, tracking -0.02em)
      titleLarge: _geist(
        19,
        600,
        color: colors.text,
        height: 1.25,
        letterSpacing: -0.38,
      ),
      // Sub-headings / field labels (16sp, weight 600)
      titleMedium: _geist(
        16,
        600,
        color: colors.text,
        height: 1.4,
        letterSpacing: -0.16,
      ),
      // Compact labels (15sp, weight 600)
      titleSmall: _geist(
        15,
        600,
        color: colors.text,
        height: 1.4,
      ),
      // Reading text (17sp, weight 400, 1.6 line height)
      bodyLarge: _geist(
        16,
        400,
        color: colors.text,
        height: 1.55,
      ),
      // Secondary body (15sp, weight 400)
      bodyMedium: _geist(
        15,
        400,
        color: colors.text,
        height: 1.5,
      ),
      // Meta / caption (14sp, weight 400)
      bodySmall: _geist(
        14,
        400,
        color: colors.textMuted,
        height: 1.45,
      ),
      // Button label (16sp, weight 600, -0.01em)
      labelLarge: _geist(
        16,
        600,
        color: colors.text,
        height: 1.2,
        letterSpacing: -0.16,
      ),
      // Chip / tab label (14sp, weight 600)
      labelMedium: _geist(
        14,
        600,
        color: colors.text,
        height: 1.2,
      ),
      // Tag / badge label (13sp, weight 600 — minimum font size in DESIGN.md)
      labelSmall: _geist(
        13,
        600,
        color: colors.text,
        height: 1.2,
      ),
    );
  }
}
