import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_theme.dart';
import '../../core/widgets/availability_picker.dart';
import '../../core/widgets/category_art_tile.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../profile/profile_repository.dart';
import 'listing_model.dart';
import 'listing_photo_picker.dart';
import 'listing_repository.dart';

/// Create or Edit a Listing (offer) in Cloud Firestore, dynamically driven by
/// `GET /api/v1/categories` and `GET /api/v1/listing-options`.
class ListingFormScreen extends ConsumerStatefulWidget {
  const ListingFormScreen({super.key, this.listingId});

  final String? listingId;

  bool get isEditing => listingId != null && listingId!.isNotEmpty;

  @override
  ConsumerState<ListingFormScreen> createState() => _ListingFormScreenState();
}

class _ListingFormScreenState extends ConsumerState<ListingFormScreen> {
  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();

  bool _hydrated = false;
  String _selectedType = 'physical_resource';
  String? _selectedCategorySlug;
  Set<String> _selectedModes = {};
  String? _selectedCondition;
  bool _rightsDeclared = false;
  List<String> _availability = const [];
  List<String> _photosBase64 = const [];
  bool _pickingPhoto = false;
  bool _submitting = false;
  String? _errorMessage;

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    super.dispose();
  }

  void _hydrate(Listing listing) {
    if (_hydrated) return;
    _hydrated = true;
    _selectedType = listing.type;
    _selectedCategorySlug = listing.categorySlug;
    _selectedModes = listing.exchangeModes.toSet();
    _selectedCondition = listing.condition;
    _rightsDeclared = listing.rightsDeclared;
    _availability = List<String>.from(listing.availability);
    _photosBase64 = List<String>.from(listing.photosBase64);
    _titleController.text = listing.title;
    _descriptionController.text = listing.description;
  }

  void _onTypeChanged(String nextType, ListingMetaBundle meta) {
    final option = meta.typeOption(nextType);
    final allowed = option?.allowedExchangeModes.toSet() ?? const <String>{};
    setState(() {
      _selectedType = nextType;
      _selectedModes = _selectedModes.where(allowed.contains).toSet();
      if (!(option?.requiresCondition ?? false)) {
        _selectedCondition = null;
        _photosBase64 = const [];
      }
      if (!(option?.requiresRightsDeclaration ?? false)) {
        _rightsDeclared = false;
      }
    });
  }

  Future<void> _addPhoto() async {
    if (_pickingPhoto || _photosBase64.length >= Listing.maxPhotos) return;

    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      showDragHandle: true,
      builder: (sheetCtx) {
        final c = sheetCtx.colors;
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 6,
                  ),
                  child: Text(
                    'Add item photo',
                    style: Theme.of(sheetCtx).textTheme.headlineSmall,
                  ),
                ),
                ListTile(
                  leading: Icon(LucideIcons.camera, color: c.text),
                  title: const Text('Take a photo'),
                  onTap: () => Navigator.of(sheetCtx).pop(ImageSource.camera),
                ),
                ListTile(
                  leading: Icon(LucideIcons.image, color: c.text),
                  title: const Text('Choose from gallery'),
                  onTap: () => Navigator.of(sheetCtx).pop(ImageSource.gallery),
                ),
              ],
            ),
          ),
        );
      },
    );

    if (source == null || !mounted) return;
    setState(() {
      _pickingPhoto = true;
      _errorMessage = null;
    });

    try {
      final bytes = await ref.read(itemPhotoPickerProvider).pick(source);
      if (bytes == null || !mounted) return;
      if (bytes.length > Listing.maxPhotoBytes) {
        setState(
          () => _errorMessage =
              'That photo is too large (max 180 KB after compression). Please pick a smaller image.',
        );
        return;
      }
      setState(() {
        _photosBase64 = [..._photosBase64, base64Encode(bytes)];
      });
    } catch (_) {
      if (mounted) {
        setState(
          () => _errorMessage =
              'Could not load that photo. Please try another image.',
        );
      }
    } finally {
      if (mounted) setState(() => _pickingPhoto = false);
    }
  }

  void _removePhotoAt(int index) {
    if (index < 0 || index >= _photosBase64.length) return;
    setState(() {
      final next = List<String>.from(_photosBase64)..removeAt(index);
      _photosBase64 = next;
    });
  }

  Future<void> _submit({
    required ListingMetaBundle meta,
    required Listing? existing,
  }) async {
    if (_submitting) return;
    setState(() => _errorMessage = null);

    if (!(_formKey.currentState?.validate() ?? false)) return;

    final typeOption = meta.typeOption(_selectedType);
    if (_selectedCategorySlug == null || _selectedCategorySlug!.isEmpty) {
      setState(() => _errorMessage = 'Pick a category for your listing.');
      return;
    }
    if (_selectedModes.isEmpty) {
      setState(
        () => _errorMessage = 'Pick at least one way to exchange this.',
      );
      return;
    }
    if ((typeOption?.requiresCondition ?? false) &&
        (_selectedCondition == null || _selectedCondition!.isEmpty)) {
      setState(
        () => _errorMessage = 'Choose the condition of this physical item.',
      );
      return;
    }
    if ((typeOption?.requiresRightsDeclaration ?? false) && !_rightsDeclared) {
      setState(
        () => _errorMessage =
            'Confirm that these are your own original notes or that you have permission to share them.',
      );
      return;
    }

    final authUser = ref.read(currentAuthUserProvider);
    final profile = ref.read(myProfileProvider).valueOrNull;
    if (authUser == null) return;

    final category = meta.categoryBySlug(_selectedCategorySlug!);
    final categoryName = category?.name ?? _selectedCategorySlug!;

    setState(() => _submitting = true);
    try {
      final repo = ref.read(listingRepositoryProvider);
      if (existing != null) {
        final updated = existing.copyWith(
          categorySlug: _selectedCategorySlug,
          categoryName: categoryName,
          title: _titleController.text.trim(),
          description: _descriptionController.text.trim(),
          exchangeModes: _selectedModes.toList(growable: false),
          condition: _selectedCondition,
          clearCondition: !(typeOption?.requiresCondition ?? false),
          availability: _availability,
          photosBase64: (typeOption?.requiresCondition ?? false)
              ? _photosBase64
              : const [],
        );
        await repo.updateListing(updated);
        if (mounted) {
          context.pop();
        }
      } else {
        final now = DateTime.now().toUtc();
        final draft = Listing(
          id: '',
          ownerId: authUser.uid,
          ownerName: profile?.effectiveName ??
              authUser.displayName ??
              authUser.email.split('@').first,
          ownerCampus: profile?.campusName,
          type: _selectedType,
          categorySlug: _selectedCategorySlug!,
          categoryName: categoryName,
          title: _titleController.text.trim(),
          description: _descriptionController.text.trim(),
          exchangeModes: _selectedModes.toList(growable: false),
          condition: (typeOption?.requiresCondition ?? false)
              ? _selectedCondition
              : null,
          availability: _availability,
          photosBase64: (typeOption?.requiresCondition ?? false)
              ? _photosBase64
              : const [],
          rightsDeclared: _rightsDeclared,
          createdAt: now,
          updatedAt: now,
        );
        final created = await repo.createListing(draft);
        if (mounted) {
          context.goNamed(
            AppRoutes.listingDetail,
            pathParameters: {'id': created.id},
          );
        }
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _errorMessage =
              'Could not save your listing right now. Check your connection and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;
    final profile = ref.watch(myProfileProvider).valueOrNull;

    Listing? existing;
    if (widget.isEditing) {
      final existingAsync = ref.watch(listingDetailProvider(widget.listingId!));
      if (existingAsync.isLoading) {
        return Scaffold(
          appBar: AppBar(title: const Text('Edit listing')),
          body: Center(child: CircularProgressIndicator(color: c.primary)),
        );
      }
      existing = existingAsync.valueOrNull;
      if (existing == null) {
        return Scaffold(
          appBar: AppBar(title: const Text('Edit listing')),
          body: const Padding(
            padding: EdgeInsets.all(20),
            child: SwapEmptyState(
              icon: LucideIcons.packageX,
              title: 'Listing not found',
              message: 'This listing may have been deleted.',
            ),
          ),
        );
      }
      _hydrate(existing);
    }

    if (!widget.isEditing && profile != null && !profile.isComplete) {
      return Scaffold(
        backgroundColor: c.bgAlt,
        appBar: AppBar(title: const Text('Offer something')),
        body: Padding(
          padding: const EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.userCheck,
            title: 'Finish your profile first',
            message:
                'Add your display name and campus so classmates know who is offering this.',
            actionLabel: 'Go to your profile',
            onAction: () => context.pushNamed(AppRoutes.profile),
          ),
        ),
      );
    }

    final typeOption = meta.typeOption(_selectedType);
    final allowedModes = meta.allowedModesForTypes([_selectedType]);
    final limits = meta.limits;

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(
        title: Text(widget.isEditing ? 'Edit listing' : 'Offer something'),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: Form(
              key: _formKey,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  if (_errorMessage != null) ...[
                    SwapNotice(
                      tone: SwapNoticeTone.danger,
                      message: _errorMessage!,
                    ),
                    const SizedBox(height: 16),
                  ],
                  if (!widget.isEditing) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'What are you offering?',
                              style: textTheme.titleLarge,
                            ),
                            const SizedBox(height: 12),
                            for (final t in meta.types) ...[
                              _RadioChoiceCard(
                                title: t.label,
                                subtitle: t.description,
                                selected: _selectedType == t.value,
                                onTap: () => _onTypeChanged(t.value, meta),
                              ),
                              const SizedBox(height: 10),
                            ],
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Details', style: textTheme.titleLarge),
                          const SizedBox(height: 16),
                          Text('Category', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          DropdownButtonFormField<String>(
                            initialValue: meta.categories.any(
                              (cat) => cat.slug == _selectedCategorySlug,
                            )
                                ? _selectedCategorySlug
                                : null,
                            isExpanded: true,
                            decoration: const InputDecoration(
                              hintText: 'Choose a subject or category',
                            ),
                            items: [
                              for (final cat in meta.categories)
                                DropdownMenuItem(
                                  value: cat.slug,
                                  child: Text(
                                    cat.name,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                            ],
                            onChanged: (v) {
                              setState(() => _selectedCategorySlug = v);
                            },
                            validator: (v) =>
                                (v == null || v.isEmpty) ? 'Choose a category.' : null,
                          ),
                          const SizedBox(height: 16),
                          Text('Title', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _titleController,
                            maxLength: limits.titleMax,
                            decoration: const InputDecoration(
                              hintText: 'e.g. Arduino Uno starter kit with sensors',
                            ),
                            validator: (value) {
                              final trimmed = (value ?? '').trim();
                              if (trimmed.length < limits.titleMin) {
                                return 'Title must be at least ${limits.titleMin} characters.';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 12),
                          Text('Description', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _descriptionController,
                            maxLines: 4,
                            maxLength: limits.descriptionMax,
                            decoration: const InputDecoration(
                              hintText:
                                  'What is included, course relevance, or anything the other student should know.',
                            ),
                            validator: (value) {
                              final trimmed = (value ?? '').trim();
                              if (trimmed.length < limits.descriptionMin) {
                                return 'Add a short description (at least ${limits.descriptionMin} characters).';
                              }
                              return null;
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('How to exchange', style: textTheme.titleLarge),
                          const SizedBox(height: 6),
                          Text(
                            'Choose one or more modes allowed for ${typeOption?.label ?? 'this type'}.',
                            style: textTheme.bodySmall,
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final mode in allowedModes)
                                FilterChip(
                                  label: Text(mode.label),
                                  selected: _selectedModes.contains(mode.value),
                                  onSelected: (on) {
                                    setState(() {
                                      if (on) {
                                        _selectedModes = {
                                          ..._selectedModes,
                                          mode.value,
                                        };
                                      } else {
                                        _selectedModes = {..._selectedModes}
                                          ..remove(mode.value);
                                      }
                                    });
                                  },
                                  selectedColor: c.brand,
                                  backgroundColor: c.surface,
                                  checkmarkColor: c.onBrand,
                                  labelStyle: textTheme.labelMedium?.copyWith(
                                    color: _selectedModes.contains(mode.value)
                                        ? c.onBrand
                                        : c.text,
                                  ),
                                  shape: StadiumBorder(
                                    side: BorderSide(
                                      color: _selectedModes.contains(mode.value)
                                          ? c.brand
                                          : c.borderStrong,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          if (typeOption?.requiresCondition ?? false) ...[
                            const SizedBox(height: 20),
                            Text('Condition', style: textTheme.titleSmall),
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: [
                                for (final cond in meta.conditions)
                                  ChoiceChip(
                                    label: Text(cond.label),
                                    selected: _selectedCondition == cond.value,
                                    onSelected: (_) {
                                      setState(
                                        () => _selectedCondition = cond.value,
                                      );
                                    },
                                    selectedColor: c.brand,
                                    backgroundColor: c.surface,
                                    checkmarkColor: c.onBrand,
                                    labelStyle: textTheme.labelMedium?.copyWith(
                                      color: _selectedCondition == cond.value
                                          ? c.onBrand
                                          : c.text,
                                    ),
                                    shape: StadiumBorder(
                                      side: BorderSide(
                                        color: _selectedCondition == cond.value
                                            ? c.brand
                                            : c.borderStrong,
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ],
                          if (typeOption?.requiresRightsDeclaration ?? false) ...[
                            const SizedBox(height: 16),
                            CheckboxListTile(
                              contentPadding: EdgeInsets.zero,
                              value: _rightsDeclared,
                              onChanged: (v) {
                                setState(() => _rightsDeclared = v ?? false);
                              },
                              title: const Text(
                                'I created these notes myself or have permission to share them (no pirated textbooks).',
                              ),
                              controlAffinity: ListTileControlAffinity.leading,
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  if (typeOption?.requiresCondition ?? false) ...[
                    const SizedBox(height: 16),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    'Item photos (optional)',
                                    style: textTheme.titleLarge,
                                  ),
                                ),
                                Text(
                                  '${_photosBase64.length} / ${Listing.maxPhotos}',
                                  style: textTheme.bodySmall?.copyWith(
                                    color: c.textMuted,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(
                              'Add up to ${Listing.maxPhotos} real photos so classmates can check the item’s condition.',
                              style: textTheme.bodySmall,
                            ),
                            const SizedBox(height: 14),
                            Wrap(
                              spacing: 10,
                              runSpacing: 10,
                              children: [
                                for (var i = 0; i < _photosBase64.length; i++)
                                  _PhotoThumbnail(
                                    base64: _photosBase64[i],
                                    isCover: i == 0,
                                    onRemove: () => _removePhotoAt(i),
                                  ),
                                if (_photosBase64.length < Listing.maxPhotos)
                                  InkWell(
                                    onTap: _pickingPhoto ? null : _addPhoto,
                                    borderRadius: BorderRadius.circular(14),
                                    child: Container(
                                      width: 88,
                                      height: 88,
                                      decoration: BoxDecoration(
                                        color: c.surfaceMuted,
                                        borderRadius: BorderRadius.circular(14),
                                        border: Border.all(
                                          color: c.borderStrong,
                                        ),
                                      ),
                                      child: _pickingPhoto
                                          ? Center(
                                              child: SizedBox(
                                                width: 20,
                                                height: 20,
                                                child:
                                                    CircularProgressIndicator(
                                                  strokeWidth: 2,
                                                  color: c.primary,
                                                ),
                                              ),
                                            )
                                          : Column(
                                              mainAxisAlignment:
                                                  MainAxisAlignment.center,
                                              children: [
                                                Icon(
                                                  LucideIcons.imagePlus,
                                                  size: 22,
                                                  color: c.primary,
                                                ),
                                                const SizedBox(height: 4),
                                                Text(
                                                  'Add photo',
                                                  style: textTheme.labelSmall
                                                      ?.copyWith(
                                                    color: c.primary,
                                                    fontSize: 12,
                                                  ),
                                                ),
                                              ],
                                            ),
                                    ),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'When are you usually free?',
                            style: textTheme.titleLarge,
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Helps classmates know when to meet on campus.',
                            style: textTheme.bodySmall,
                          ),
                          const SizedBox(height: 14),
                          AvailabilityPicker(
                            meta: meta,
                            selected: _availability,
                            onChanged: (next) {
                              setState(() => _availability = next);
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _submitting
                          ? null
                          : () => _submit(meta: meta, existing: existing),
                      child: _submitting
                          ? SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.5,
                                color: c.onBrand,
                              ),
                            )
                          : Text(
                              widget.isEditing
                                  ? 'Save changes'
                                  : 'Publish listing',
                            ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _RadioChoiceCard extends StatelessWidget {
  const _RadioChoiceCard({
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(SwapTheme.radiusMd),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: selected ? c.primarySoft : c.surface,
          borderRadius: BorderRadius.circular(SwapTheme.radiusMd),
          border: Border.all(
            color: selected ? c.brand : c.borderStrong,
            width: selected ? 2 : 1,
          ),
        ),
        child: Row(
          children: [
            Icon(
              selected ? LucideIcons.circleDot : LucideIcons.circle,
              size: 20,
              color: selected ? c.brand : c.borderStrong,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: textTheme.titleSmall),
                  if (subtitle.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(subtitle, style: textTheme.bodySmall),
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

class _PhotoThumbnail extends StatelessWidget {
  const _PhotoThumbnail({
    required this.base64,
    required this.isCover,
    required this.onRemove,
  });

  final String base64;
  final bool isCover;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final bytes = decodeBase64Image(base64);

    return SizedBox(
      width: 88,
      height: 88,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            width: 88,
            height: 88,
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: c.surfaceMuted,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: c.border),
            ),
            child: bytes != null
                ? Image.memory(bytes, fit: BoxFit.cover)
                : Icon(LucideIcons.imageOff, size: 22, color: c.textMuted),
          ),
          if (isCover)
            Positioned(
              left: 6,
              bottom: 6,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.65),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  'Cover',
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: Colors.white,
                        fontSize: 10,
                      ),
                ),
              ),
            ),
          Positioned(
            top: -6,
            right: -6,
            child: Material(
              color: c.surface,
              shape: CircleBorder(side: BorderSide(color: c.borderStrong)),
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: onRemove,
                child: Tooltip(
                  message: 'Remove photo',
                  child: Padding(
                    padding: const EdgeInsets.all(4),
                    child: Icon(LucideIcons.x, size: 14, color: c.text),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
