import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../theme/swap_colors.dart';

/// Renders the official SwapSpace SVG lockup or square mark, switching
/// automatically between light and dark artwork.
class SwapBrandMark extends StatelessWidget {
  const SwapBrandMark({
    super.key,
    this.showWordmark = true,
    this.height = 28,
  });

  final bool showWordmark;
  final double height;

  @override
  Widget build(BuildContext context) {
    final dark = context.isDarkMode;
    final asset = showWordmark
        ? (dark ? 'assets/brand/lockup-dark.svg' : 'assets/brand/lockup.svg')
        : (dark ? 'assets/brand/mark-dark.svg' : 'assets/brand/mark.svg');

    return SvgPicture.asset(
      asset,
      height: height,
      semanticsLabel: 'SwapSpace',
    );
  }
}
