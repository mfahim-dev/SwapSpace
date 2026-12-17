import 'package:material_ui/material_ui.dart';

/// SwapSpace DESIGN.md v3 colour tokens (exact light & dark pairs from
/// `web/src/styles/tokens.css`, measured for WCAG 2.2 AA contrast in both themes).
///
/// Always read colours via `context.colors` instead of hardcoding hex values:
/// - Blue (`brand` / `primary`) = offers and actions.
/// - Coral (`need` / `needSoft`) = student needs only.
/// - Crimson (`danger*`) = errors, destructive actions, and Declined status.
/// - Amber (`warning*`) = Pending status and warning notices only.
@immutable
final class SwapColors extends ThemeExtension<SwapColors> {
  const SwapColors({
    required this.bg,
    required this.bgAlt,
    required this.surface,
    required this.surfaceMuted,
    required this.border,
    required this.borderStrong,
    required this.text,
    required this.textMuted,
    required this.textFaint,
    required this.primary,
    required this.primarySoft,
    required this.brand,
    required this.brandHover,
    required this.onBrand,
    required this.need,
    required this.needSoft,
    required this.needSolid,
    required this.onNeed,
    required this.successBg,
    required this.successText,
    required this.warningBg,
    required this.warningText,
    required this.dangerBg,
    required this.dangerText,
    required this.dangerSolid,
    required this.infoBg,
    required this.infoText,
    required this.navBg,
    required this.overlay,
  });

  final Color bg;
  final Color bgAlt;
  final Color surface;
  final Color surfaceMuted;
  final Color border;
  final Color borderStrong;
  final Color text;
  final Color textMuted;
  final Color textFaint;
  final Color primary;
  final Color primarySoft;
  final Color brand;
  final Color brandHover;
  final Color onBrand;
  final Color need;
  final Color needSoft;
  final Color needSolid;
  final Color onNeed;
  final Color successBg;
  final Color successText;
  final Color warningBg;
  final Color warningText;
  final Color dangerBg;
  final Color dangerText;
  final Color dangerSolid;
  final Color infoBg;
  final Color infoText;
  final Color navBg;
  final Color overlay;

  static const light = SwapColors(
    bg: Color(0xFFFFFFFF),
    bgAlt: Color(0xFFF4F5F8),
    surface: Color(0xFFFFFFFF),
    surfaceMuted: Color(0xFFF1F2F6),
    border: Color(0xFFE4E6EC),
    borderStrong: Color(0xFF7E8494),
    text: Color(0xFF0B0C10),
    textMuted: Color(0xFF5C6070),
    textFaint: Color(0xFF848999),
    primary: Color(0xFF1F35FF),
    primarySoft: Color(0xFFE9ECFF),
    brand: Color(0xFF1F35FF),
    brandHover: Color(0xFF1428D9),
    onBrand: Color(0xFFFFFFFF),
    need: Color(0xFFC2330F),
    needSoft: Color(0xFFFFE8E0),
    needSolid: Color(0xFFFF5B3A),
    onNeed: Color(0xFF160703),
    successBg: Color(0xFFDCFCE7),
    successText: Color(0xFF14532D),
    warningBg: Color(0xFFFEF3C7),
    warningText: Color(0xFF8A3B0A),
    dangerBg: Color(0xFFFFE4E6),
    dangerText: Color(0xFF9F1239),
    dangerSolid: Color(0xFFBE123C),
    infoBg: Color(0xFFE9ECFF),
    infoText: Color(0xFF2233B8),
    navBg: Color(0xF0FFFFFF),
    overlay: Color(0x730B0C10),
  );

  static const dark = SwapColors(
    bg: Color(0xFF050608),
    bgAlt: Color(0xFF0B0C10),
    surface: Color(0xFF12141A),
    surfaceMuted: Color(0xFF1B1E26),
    border: Color(0xFF262A33),
    borderStrong: Color(0xFF6B7284),
    text: Color(0xFFF4F5F8),
    textMuted: Color(0xFFA0A5B4),
    textFaint: Color(0xFF666B7C),
    primary: Color(0xFF8C9AFF),
    primarySoft: Color(0xFF161A3D),
    brand: Color(0xFF3D52FF),
    brandHover: Color(0xFF4A5EFF),
    onBrand: Color(0xFFFFFFFF),
    need: Color(0xFFFF9477),
    needSoft: Color(0xFF2E1610),
    needSolid: Color(0xFFFF6A4A),
    onNeed: Color(0xFF160703),
    successBg: Color(0xFF0F2A1D),
    successText: Color(0xFF86EFAC),
    warningBg: Color(0xFF2D2209),
    warningText: Color(0xFFFCD34D),
    dangerBg: Color(0xFF3A0F1C),
    dangerText: Color(0xFFFDA4AF),
    dangerSolid: Color(0xFFE11D48),
    infoBg: Color(0xFF161A3D),
    infoText: Color(0xFFA9B4FF),
    navBg: Color(0xEB050608),
    overlay: Color(0x99000000),
  );

  @override
  SwapColors copyWith({
    Color? bg,
    Color? bgAlt,
    Color? surface,
    Color? surfaceMuted,
    Color? border,
    Color? borderStrong,
    Color? text,
    Color? textMuted,
    Color? textFaint,
    Color? primary,
    Color? primarySoft,
    Color? brand,
    Color? brandHover,
    Color? onBrand,
    Color? need,
    Color? needSoft,
    Color? needSolid,
    Color? onNeed,
    Color? successBg,
    Color? successText,
    Color? warningBg,
    Color? warningText,
    Color? dangerBg,
    Color? dangerText,
    Color? dangerSolid,
    Color? infoBg,
    Color? infoText,
    Color? navBg,
    Color? overlay,
  }) {
    return SwapColors(
      bg: bg ?? this.bg,
      bgAlt: bgAlt ?? this.bgAlt,
      surface: surface ?? this.surface,
      surfaceMuted: surfaceMuted ?? this.surfaceMuted,
      border: border ?? this.border,
      borderStrong: borderStrong ?? this.borderStrong,
      text: text ?? this.text,
      textMuted: textMuted ?? this.textMuted,
      textFaint: textFaint ?? this.textFaint,
      primary: primary ?? this.primary,
      primarySoft: primarySoft ?? this.primarySoft,
      brand: brand ?? this.brand,
      brandHover: brandHover ?? this.brandHover,
      onBrand: onBrand ?? this.onBrand,
      need: need ?? this.need,
      needSoft: needSoft ?? this.needSoft,
      needSolid: needSolid ?? this.needSolid,
      onNeed: onNeed ?? this.onNeed,
      successBg: successBg ?? this.successBg,
      successText: successText ?? this.successText,
      warningBg: warningBg ?? this.warningBg,
      warningText: warningText ?? this.warningText,
      dangerBg: dangerBg ?? this.dangerBg,
      dangerText: dangerText ?? this.dangerText,
      dangerSolid: dangerSolid ?? this.dangerSolid,
      infoBg: infoBg ?? this.infoBg,
      infoText: infoText ?? this.infoText,
      navBg: navBg ?? this.navBg,
      overlay: overlay ?? this.overlay,
    );
  }

  @override
  SwapColors lerp(ThemeExtension<SwapColors>? other, double t) {
    if (other is! SwapColors) return this;
    return SwapColors(
      bg: Color.lerp(bg, other.bg, t)!,
      bgAlt: Color.lerp(bgAlt, other.bgAlt, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceMuted: Color.lerp(surfaceMuted, other.surfaceMuted, t)!,
      border: Color.lerp(border, other.border, t)!,
      borderStrong: Color.lerp(borderStrong, other.borderStrong, t)!,
      text: Color.lerp(text, other.text, t)!,
      textMuted: Color.lerp(textMuted, other.textMuted, t)!,
      textFaint: Color.lerp(textFaint, other.textFaint, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      primarySoft: Color.lerp(primarySoft, other.primarySoft, t)!,
      brand: Color.lerp(brand, other.brand, t)!,
      brandHover: Color.lerp(brandHover, other.brandHover, t)!,
      onBrand: Color.lerp(onBrand, other.onBrand, t)!,
      need: Color.lerp(need, other.need, t)!,
      needSoft: Color.lerp(needSoft, other.needSoft, t)!,
      needSolid: Color.lerp(needSolid, other.needSolid, t)!,
      onNeed: Color.lerp(onNeed, other.onNeed, t)!,
      successBg: Color.lerp(successBg, other.successBg, t)!,
      successText: Color.lerp(successText, other.successText, t)!,
      warningBg: Color.lerp(warningBg, other.warningBg, t)!,
      warningText: Color.lerp(warningText, other.warningText, t)!,
      dangerBg: Color.lerp(dangerBg, other.dangerBg, t)!,
      dangerText: Color.lerp(dangerText, other.dangerText, t)!,
      dangerSolid: Color.lerp(dangerSolid, other.dangerSolid, t)!,
      infoBg: Color.lerp(infoBg, other.infoBg, t)!,
      infoText: Color.lerp(infoText, other.infoText, t)!,
      navBg: Color.lerp(navBg, other.navBg, t)!,
      overlay: Color.lerp(overlay, other.overlay, t)!,
    );
  }
}

extension SwapColorsContext on BuildContext {
  SwapColors get colors =>
      Theme.of(this).extension<SwapColors>() ?? SwapColors.light;

  bool get isDarkMode => Theme.of(this).brightness == Brightness.dark;
}
