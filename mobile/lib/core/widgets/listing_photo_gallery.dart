import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/swap_colors.dart';
import 'category_art_tile.dart';

/// Displays up to 3 real item photos in a swipeable rounded gallery with
/// tap-to-zoom lightbox, falling back to [CategoryArtTile] when none exist.
class ListingPhotoGallery extends StatefulWidget {
  const ListingPhotoGallery({
    super.key,
    required this.postId,
    required this.categorySlug,
    required this.listingType,
    required this.photosBase64,
    this.heroTag,
  });

  final String postId;
  final String categorySlug;
  final String listingType;
  final List<String> photosBase64;
  final String? heroTag;

  @override
  State<ListingPhotoGallery> createState() => _ListingPhotoGalleryState();
}

class _ListingPhotoGalleryState extends State<ListingPhotoGallery> {
  final PageController _controller = PageController();
  int _page = 0;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _openLightbox(BuildContext context, List<Uint8List> photos, int initial) {
    showDialog<void>(
      context: context,
      barrierColor: Colors.black.withValues(alpha: 0.9),
      builder: (dialogCtx) => _PhotoLightbox(
        photos: photos,
        initialIndex: initial,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final decoded = widget.photosBase64
        .map(decodeBase64Image)
        .whereType<Uint8List>()
        .toList(growable: false);

    if (decoded.isEmpty) {
      return CategoryArtTile(
        postId: widget.postId,
        categorySlug: widget.categorySlug,
        isNeed: false,
        listingType: widget.listingType,
        width: double.infinity,
        height: 152,
        borderRadius: 20,
        heroTag: widget.heroTag,
      );
    }

    final c = context.colors;
    final activePage = _page.clamp(0, decoded.length - 1);

    final gallery = Container(
      height: 240,
      width: double.infinity,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.surfaceMuted,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.border),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          PageView.builder(
            controller: _controller,
            itemCount: decoded.length,
            onPageChanged: (index) => setState(() => _page = index),
            itemBuilder: (ctx, index) {
              return GestureDetector(
                onTap: () => _openLightbox(ctx, decoded, index),
                child: Image.memory(
                  decoded[index],
                  fit: BoxFit.cover,
                  width: double.infinity,
                  height: 240,
                ),
              );
            },
          ),
          Positioned(
            top: 10,
            right: 10,
            child: IgnorePointer(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.58),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      LucideIcons.expand,
                      size: 13,
                      color: Colors.white,
                    ),
                    const SizedBox(width: 5),
                    Text(
                      decoded.length > 1
                          ? '${activePage + 1} / ${decoded.length}'
                          : 'Tap to zoom',
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                            color: Colors.white,
                            fontSize: 12,
                          ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (decoded.length > 1)
            Positioned(
              left: 0,
              right: 0,
              bottom: 10,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < decoded.length; i++)
                    Container(
                      width: i == activePage ? 18 : 7,
                      height: 7,
                      margin: const EdgeInsets.symmetric(horizontal: 3),
                      decoration: BoxDecoration(
                        color: i == activePage
                            ? Colors.white
                            : Colors.white.withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );

    if (widget.heroTag == null) return gallery;
    return Hero(tag: widget.heroTag!, child: gallery);
  }
}

class _PhotoLightbox extends StatefulWidget {
  const _PhotoLightbox({
    required this.photos,
    required this.initialIndex,
  });

  final List<Uint8List> photos;
  final int initialIndex;

  @override
  State<_PhotoLightbox> createState() => _PhotoLightboxState();
}

class _PhotoLightboxState extends State<_PhotoLightbox> {
  late final PageController _controller;
  late int _index;

  @override
  void initState() {
    super.initState();
    _index = widget.initialIndex;
    _controller = PageController(initialPage: widget.initialIndex);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog.fullscreen(
      backgroundColor: Colors.black,
      child: SafeArea(
        child: Stack(
          children: [
            PageView.builder(
              controller: _controller,
              itemCount: widget.photos.length,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (_, i) => InteractiveViewer(
                minScale: 1,
                maxScale: 4,
                child: Center(
                  child: Image.memory(
                    widget.photos[i],
                    fit: BoxFit.contain,
                  ),
                ),
              ),
            ),
            Positioned(
              top: 12,
              right: 12,
              child: IconButton.filled(
                style: IconButton.styleFrom(
                  backgroundColor: Colors.black.withValues(alpha: 0.6),
                  foregroundColor: Colors.white,
                ),
                tooltip: 'Close photo',
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(LucideIcons.x, size: 20),
              ),
            ),
            if (widget.photos.length > 1)
              Positioned(
                bottom: 18,
                left: 0,
                right: 0,
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.65),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      '${_index + 1} / ${widget.photos.length}',
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                            color: Colors.white,
                          ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
