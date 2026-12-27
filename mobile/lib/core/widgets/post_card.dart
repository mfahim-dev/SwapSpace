import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../../features/listings/listing_model.dart';
import '../../features/meta/listing_meta_model.dart';
import '../../features/needs/need_model.dart';
import '../theme/swap_colors.dart';
import '../theme/swap_theme.dart';
import '../utils/campus_time.dart';
import 'category_art_tile.dart';
import 'swap_badge.dart';

/// Compact mobile card matching DESIGN.md v3 §14 (64px category art tile on the
/// left, category eyebrow, title, type/Need + mode tags, owner & relative date,
/// and optional bookmark icon button).
class PostCard extends StatelessWidget {
  PostCard.listing({
    super.key,
    required Listing listing,
    required this.meta,
    required this.isOwn,
    required this.onTap,
    this.isSaved = false,
    this.onToggleSave,
    this.heroPrefix = 'listing',
  })  : _id = listing.id,
        _title = listing.title,
        _categorySlug = listing.categorySlug,
        _categoryName = listing.categoryName,
        _ownerName = listing.ownerName,
        _createdAt = listing.createdAt,
        _status = listing.status,
        _isNeed = false,
        _listingType = listing.type,
        _photoBase64 = listing.coverPhotoBase64,
        _modes = listing.exchangeModes;

  PostCard.need({
    super.key,
    required Need need,
    required this.meta,
    required this.isOwn,
    required this.onTap,
    this.isSaved = false,
    this.onToggleSave,
    this.heroPrefix = 'need',
  })  : _id = need.id,
        _title = need.title,
        _categorySlug = need.categorySlug,
        _categoryName = need.categoryName,
        _ownerName = need.ownerName,
        _createdAt = need.createdAt,
        _status = need.status,
        _isNeed = true,
        _listingType = null,
        _photoBase64 = null,
        _modes = need.acceptableModes;

  final String _id;
  final String _title;
  final String _categorySlug;
  final String _categoryName;
  final String _ownerName;
  final DateTime _createdAt;
  final String _status;
  final bool _isNeed;
  final String? _listingType;
  final String? _photoBase64;
  final List<String> _modes;
  final String heroPrefix;

  final ListingMetaBundle meta;
  final bool isOwn;
  final bool isSaved;
  final VoidCallback onTap;
  final VoidCallback? onToggleSave;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final inactive = _isNeed ? _status != 'open' : _status != 'active';

    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
        side: BorderSide(
          color: inactive ? c.borderStrong : c.border,
          style: BorderStyle.solid,
        ),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(SwapTheme.radiusLg),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CategoryArtTile(
                postId: _id,
                categorySlug: _categorySlug,
                isNeed: _isNeed,
                listingType: _listingType,
                photoBase64: _photoBase64,
                size: 64,
                borderRadius: 14,
                heroTag: '$heroPrefix-art-$_id',
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            _categoryName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: textTheme.bodySmall?.copyWith(
                              fontSize: 13,
                              color: c.textMuted,
                            ),
                          ),
                        ),
                        if (onToggleSave != null)
                          SizedBox(
                            width: 36,
                            height: 36,
                            child: IconButton(
                              padding: EdgeInsets.zero,
                              tooltip: isSaved ? 'Remove saved' : 'Save post',
                              onPressed: onToggleSave,
                              icon: Icon(
                                isSaved
                                    ? LucideIcons.bookmarkCheck
                                    : LucideIcons.bookmark,
                                size: 18,
                                color: isSaved ? c.primary : c.textMuted,
                              ),
                            ),
                          ),
                      ],
                    ),
                    Text(
                      _title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.titleMedium?.copyWith(height: 1.25),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        if (_isNeed)
                          const SwapBadge(
                            label: 'Need',
                            icon: LucideIcons.search,
                            tone: SwapBadgeTone.need,
                          )
                        else if (_listingType != null)
                          _QuietTag(label: meta.labelForType(_listingType)),
                        if (inactive)
                          SwapBadge(
                            label: _isNeed ? 'Closed' : 'Archived',
                            icon: LucideIcons.archive,
                          ),
                        for (final mode in _modes.take(2))
                          _OutlineTag(label: meta.labelForMode(mode)),
                        if (_modes.length > 2)
                          _OutlineTag(label: '+${_modes.length - 2}'),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            isOwn ? 'You · Your post' : _ownerName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: textTheme.bodySmall?.copyWith(
                              fontSize: 13,
                              fontWeight:
                                  isOwn ? FontWeight.w600 : FontWeight.w400,
                              color: isOwn ? c.primary : c.textMuted,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          relativeDay(_createdAt),
                          style: textTheme.bodySmall?.copyWith(
                            fontSize: 13,
                            color: c.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _QuietTag extends StatelessWidget {
  const _QuietTag({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: c.surfaceMuted,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: c.textMuted,
              fontSize: 13,
            ),
      ),
    );
  }
}

class _OutlineTag extends StatelessWidget {
  const _OutlineTag({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: c.border),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: c.textMuted,
              fontSize: 13,
              fontWeight: FontWeight.w500,
            ),
      ),
    );
  }
}
