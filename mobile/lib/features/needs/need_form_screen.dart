import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/widgets/availability_picker.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../profile/profile_repository.dart';
import 'need_model.dart';
import 'need_repository.dart';

/// Create or Edit a Need (request) in Cloud Firestore, driven by
/// `GET /api/v1/categories` and `GET /api/v1/listing-options`.
class NeedFormScreen extends ConsumerStatefulWidget {
  const NeedFormScreen({super.key, this.needId});

  final String? needId;

  bool get isEditing => needId != null && needId!.isNotEmpty;

  @override
  ConsumerState<NeedFormScreen> createState() => _NeedFormScreenState();
}

class _NeedFormScreenState extends ConsumerState<NeedFormScreen> {
  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();

  bool _hydrated = false;
  String? _selectedCategorySlug;
  Set<String> _desiredTypes = {'physical_resource'};
  Set<String> _acceptableModes = {};
  List<String> _availability = const [];
  bool _submitting = false;
  String? _errorMessage;

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    super.dispose();
  }

  void _hydrate(Need need) {
    if (_hydrated) return;
    _hydrated = true;
    _selectedCategorySlug = need.categorySlug;
    _desiredTypes = need.desiredTypes.toSet();
    _acceptableModes = need.acceptableModes.toSet();
    _availability = List<String>.from(need.availability);
    _titleController.text = need.title;
    _descriptionController.text = need.description;
  }

  void _toggleType(String typeValue, bool on, ListingMetaBundle meta) {
    final nextTypes = {..._desiredTypes};
    if (on) {
      nextTypes.add(typeValue);
    } else {
      nextTypes.remove(typeValue);
    }
    final allowed =
        meta.allowedModesForTypes(nextTypes).map((m) => m.value).toSet();
    setState(() {
      _desiredTypes = nextTypes;
      _acceptableModes = _acceptableModes.where(allowed.contains).toSet();
    });
  }

  Future<void> _submit({
    required ListingMetaBundle meta,
    required Need? existing,
  }) async {
    if (_submitting) return;
    setState(() => _errorMessage = null);

    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_desiredTypes.isEmpty) {
      setState(() => _errorMessage = 'Pick at least one kind of help or item.');
      return;
    }
    if (_selectedCategorySlug == null || _selectedCategorySlug!.isEmpty) {
      setState(() => _errorMessage = 'Pick a category for your need.');
      return;
    }
    if (_acceptableModes.isEmpty) {
      setState(() => _errorMessage = 'Pick at least one acceptable mode.');
      return;
    }

    final authUser = ref.read(currentAuthUserProvider);
    final profile = ref.read(myProfileProvider).valueOrNull;
    if (authUser == null) return;

    final category = meta.categoryBySlug(_selectedCategorySlug!);
    final categoryName = category?.name ?? _selectedCategorySlug!;

    setState(() => _submitting = true);
    try {
      final repo = ref.read(needRepositoryProvider);
      if (existing != null) {
        final updated = existing.copyWith(
          categorySlug: _selectedCategorySlug,
          categoryName: categoryName,
          title: _titleController.text.trim(),
          description: _descriptionController.text.trim(),
          desiredTypes: _desiredTypes.toList(growable: false),
          acceptableModes: _acceptableModes.toList(growable: false),
          availability: _availability,
        );
        await repo.updateNeed(updated);
        if (mounted) context.pop();
      } else {
        final now = DateTime.now().toUtc();
        final draft = Need(
          id: '',
          ownerId: authUser.uid,
          ownerName: profile?.effectiveName ??
              authUser.displayName ??
              authUser.email.split('@').first,
          ownerCampus: profile?.campusName,
          categorySlug: _selectedCategorySlug!,
          categoryName: categoryName,
          title: _titleController.text.trim(),
          description: _descriptionController.text.trim(),
          desiredTypes: _desiredTypes.toList(growable: false),
          acceptableModes: _acceptableModes.toList(growable: false),
          availability: _availability,
          createdAt: now,
          updatedAt: now,
        );
        final created = await repo.createNeed(draft);
        if (mounted) {
          context.goNamed(
            AppRoutes.needDetail,
            pathParameters: {'id': created.id},
          );
        }
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _errorMessage =
              'Could not save your need right now. Check your connection and try again.',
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

    Need? existing;
    if (widget.isEditing) {
      final existingAsync = ref.watch(needDetailProvider(widget.needId!));
      if (existingAsync.isLoading) {
        return Scaffold(
          appBar: AppBar(title: const Text('Edit need')),
          body: Center(child: CircularProgressIndicator(color: c.primary)),
        );
      }
      existing = existingAsync.valueOrNull;
      if (existing == null) {
        return Scaffold(
          appBar: AppBar(title: const Text('Edit need')),
          body: const Padding(
            padding: EdgeInsets.all(20),
            child: SwapEmptyState(
              icon: LucideIcons.searchX,
              title: 'Need not found',
              message: 'This need may have been deleted.',
            ),
          ),
        );
      }
      _hydrate(existing);
    }

    if (!widget.isEditing && profile != null && !profile.isComplete) {
      return Scaffold(
        backgroundColor: c.bgAlt,
        appBar: AppBar(title: const Text('Ask for something')),
        body: Padding(
          padding: const EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.userCheck,
            title: 'Finish your profile first',
            message:
                'Add your display name and campus so classmates know who is asking.',
            actionLabel: 'Go to your profile',
            onAction: () => context.pushNamed(AppRoutes.profile),
          ),
        ),
      );
    }

    final allowedModes = meta.allowedModesForTypes(_desiredTypes);
    final limits = meta.limits;

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(
        title: Text(widget.isEditing ? 'Edit need' : 'Ask for something'),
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
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'What are you looking for?',
                            style: textTheme.titleLarge,
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final t in meta.types)
                                FilterChip(
                                  label: Text(t.label),
                                  selected: _desiredTypes.contains(t.value),
                                  onSelected: (on) =>
                                      _toggleType(t.value, on, meta),
                                  selectedColor: c.brand,
                                  backgroundColor: c.surface,
                                  checkmarkColor: c.onBrand,
                                  labelStyle: textTheme.labelMedium?.copyWith(
                                    color: _desiredTypes.contains(t.value)
                                        ? c.onBrand
                                        : c.text,
                                  ),
                                  shape: StadiumBorder(
                                    side: BorderSide(
                                      color: _desiredTypes.contains(t.value)
                                          ? c.brand
                                          : c.borderStrong,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: 18),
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
                              hintText: 'e.g. Database tutoring before midterm',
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
                                  'Explain what you need and what you could offer in return if applicable.',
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
                          Text(
                            'Acceptable exchange modes',
                            style: textTheme.titleLarge,
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final mode in allowedModes)
                                FilterChip(
                                  label: Text(mode.label),
                                  selected:
                                      _acceptableModes.contains(mode.value),
                                  onSelected: (on) {
                                    setState(() {
                                      if (on) {
                                        _acceptableModes = {
                                          ..._acceptableModes,
                                          mode.value,
                                        };
                                      } else {
                                        _acceptableModes = {..._acceptableModes}
                                          ..remove(mode.value);
                                      }
                                    });
                                  },
                                  selectedColor: c.brand,
                                  backgroundColor: c.surface,
                                  checkmarkColor: c.onBrand,
                                  labelStyle: textTheme.labelMedium?.copyWith(
                                    color: _acceptableModes.contains(mode.value)
                                        ? c.onBrand
                                        : c.text,
                                  ),
                                  shape: StadiumBorder(
                                    side: BorderSide(
                                      color:
                                          _acceptableModes.contains(mode.value)
                                              ? c.brand
                                              : c.borderStrong,
                                    ),
                                  ),
                                ),
                            ],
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
                          Text(
                            'When are you usually free?',
                            style: textTheme.titleLarge,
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
                              widget.isEditing ? 'Save changes' : 'Post need',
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
