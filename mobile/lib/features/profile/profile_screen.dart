import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/display_email.dart';
import '../../core/widgets/swap_avatar.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_error_messages.dart';
import '../auth/auth_provider.dart';
import 'campus_model.dart';
import 'campus_repository.dart';
import 'profile_model.dart';
import 'profile_repository.dart';

/// Student profile editor backed by Cloud Firestore (`users/{uid}`) and live
/// campus/dropdown metadata from SwapSpace's Express REST API.
class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _headlineController = TextEditingController();
  final _bioController = TextEditingController();
  final _programmeController = TextEditingController();
  final _whatsappController = TextEditingController();
  final _instagramController = TextEditingController();

  bool _hydrated = false;
  String? _selectedCampusId;
  String? _selectedSemester;
  Set<String> _selectedLanguages = {};
  ProfileVisibilitySettings _visibility = const ProfileVisibilitySettings();
  bool _saving = false;
  bool _updatingPhoto = false;
  String? _statusMessage;
  String? _errorMessage;

  @override
  void dispose() {
    _nameController.dispose();
    _headlineController.dispose();
    _bioController.dispose();
    _programmeController.dispose();
    _whatsappController.dispose();
    _instagramController.dispose();
    super.dispose();
  }

  void _hydrateFromProfile(StudentProfile profile) {
    if (_hydrated) return;
    _hydrated = true;
    _nameController.text = profile.displayName;
    _headlineController.text = profile.headline ?? '';
    _bioController.text = profile.bio ?? '';
    _programmeController.text = profile.programme ?? '';
    _whatsappController.text = profile.whatsapp ?? '';
    _instagramController.text = profile.instagram ?? '';
    _selectedCampusId = profile.campusId;
    _selectedSemester = profile.semester;
    _selectedLanguages = profile.languages.toSet();
    _visibility = profile.visibility;
  }

  Future<void> _pickPhoto(String uid, {required bool hasExistingPhoto}) async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (sheetContext) {
        final c = sheetContext.colors;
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
                    'Profile photo',
                    style: Theme.of(sheetContext).textTheme.headlineSmall,
                  ),
                ),
                ListTile(
                  leading: Icon(LucideIcons.camera, color: c.text),
                  title: const Text('Take a photo'),
                  onTap: () => Navigator.of(sheetContext).pop('camera'),
                ),
                ListTile(
                  leading: Icon(LucideIcons.image, color: c.text),
                  title: const Text('Choose from gallery'),
                  onTap: () => Navigator.of(sheetContext).pop('gallery'),
                ),
                if (hasExistingPhoto)
                  ListTile(
                    leading: Icon(LucideIcons.trash2, color: c.dangerText),
                    title: Text(
                      'Remove photo',
                      style: TextStyle(color: c.dangerText),
                    ),
                    onTap: () => Navigator.of(sheetContext).pop('remove'),
                  ),
              ],
            ),
          ),
        );
      },
    );

    if (choice == null || !mounted) return;
    setState(() {
      _updatingPhoto = true;
      _errorMessage = null;
      _statusMessage = null;
    });

    try {
      if (choice == 'remove') {
        await ref.read(profileRepositoryProvider).updatePhoto(uid, null);
        if (mounted) {
          setState(() => _statusMessage = 'Profile photo removed.');
        }
        return;
      }

      final picker = ImagePicker();
      final picked = await picker.pickImage(
        source: choice == 'camera' ? ImageSource.camera : ImageSource.gallery,
        maxWidth: 256,
        maxHeight: 256,
        imageQuality: 75,
      );
      if (picked == null) return;

      final bytes = await picked.readAsBytes();
      if (bytes.length > 200 * 1024) {
        if (mounted) {
          setState(
            () => _errorMessage =
                'That image is still too large. Please pick a smaller photo.',
          );
        }
        return;
      }

      final encoded = base64Encode(bytes);
      await ref.read(profileRepositoryProvider).updatePhoto(uid, encoded);
      if (mounted) {
        setState(() => _statusMessage = 'Profile photo updated.');
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _errorMessage =
              'Could not update your photo right now. Please try again.',
        );
      }
    } finally {
      if (mounted) {
        setState(() => _updatingPhoto = false);
      }
    }
  }

  Future<void> _save(
    StudentProfile current,
    ProfileMetaBundle meta,
  ) async {
    if (_saving) return;
    setState(() {
      _errorMessage = null;
      _statusMessage = null;
    });

    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_selectedCampusId == null || _selectedCampusId!.isEmpty) {
      setState(() => _errorMessage = 'Please select your campus before saving.');
      return;
    }

    final campusName = meta.campuses
        .where((c) => c.id == _selectedCampusId)
        .map((c) => c.name)
        .firstOrNull;

    setState(() => _saving = true);
    try {
      final updated = current.copyWith(
        displayName: _nameController.text.trim(),
        campusId: _selectedCampusId,
        campusName: campusName ?? current.campusName,
        headline: _headlineController.text.trim(),
        bio: _bioController.text.trim(),
        programme: _programmeController.text.trim(),
        semester: _selectedSemester,
        languages: _selectedLanguages.toList(growable: false),
        whatsapp: _whatsappController.text.trim(),
        instagram: _instagramController.text.trim(),
        visibility: _visibility,
      );
      await ref.read(profileRepositoryProvider).saveProfile(updated);
      if (mounted) {
        setState(() => _statusMessage = 'Profile saved to Firestore.');
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _errorMessage =
              'Could not save your profile right now. Check your connection and try again.',
        );
      }
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(currentAuthUserProvider);
    final profileAsync = ref.watch(myProfileProvider);
    final metaAsync = ref.watch(profileMetaProvider);
    final meta = metaAsync.valueOrNull ?? ProfileMetaBundle.fallback;

    if (authUser == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Your profile')),
        body: const Padding(
          padding: EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.user,
            title: 'Sign in required',
            message: 'Log in with your campus account to view your profile.',
          ),
        ),
      );
    }

    final fallbackProfile = StudentProfile(
      uid: authUser.uid,
      email: authUser.email,
      displayName: authUser.displayName ?? '',
    );

    final profile = profileAsync.valueOrNull ?? fallbackProfile;
    _hydrateFromProfile(profile);

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(title: const Text('Your profile')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: Form(
              key: _formKey,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  Text(
                    'STUDENT PROFILE',
                    style: SwapTypography.microLabel(c.textMuted),
                  ),
                  const SizedBox(height: 6),
                  Text('Your profile', style: textTheme.headlineLarge),
                  const SizedBox(height: 16),
                  if (!profile.isComplete) ...[
                    const SwapNotice(
                      tone: SwapNoticeTone.info,
                      title: 'Finish your profile',
                      message:
                          'Add your display name and campus so you can post listings, ask for needs, and request exchanges.',
                    ),
                    const SizedBox(height: 16),
                  ],
                  if (_errorMessage != null) ...[
                    SwapNotice(
                      tone: SwapNoticeTone.danger,
                      message: _errorMessage!,
                    ),
                    const SizedBox(height: 16),
                  ],
                  if (_statusMessage != null) ...[
                    SwapNotice(
                      tone: SwapNoticeTone.success,
                      message: _statusMessage!,
                    ),
                    const SizedBox(height: 16),
                  ],
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Row(
                        children: [
                          SwapAvatar(
                            name: _nameController.text.isNotEmpty
                                ? _nameController.text
                                : profile.effectiveName,
                            photoBase64: profile.photoBase64,
                            size: 68,
                            onEditTap: _updatingPhoto
                                ? null
                                : () => _pickPhoto(
                                      authUser.uid,
                                      hasExistingPhoto:
                                          profile.photoBase64 != null,
                                    ),
                          ),
                          const SizedBox(width: 16),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  profile.effectiveName,
                                  style: textTheme.titleLarge,
                                ),
                                const SizedBox(height: 4),
                                SelectableText(
                                  displayEmail(authUser.email),
                                  style: textTheme.bodySmall?.copyWith(
                                    color: c.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 6,
                                  children: [
                                    SwapBadge(
                                      label: authUser.emailVerified
                                          ? 'Email verified'
                                          : 'Email unverified',
                                      icon: authUser.emailVerified
                                          ? LucideIcons.circleCheck
                                          : LucideIcons.clock,
                                      tone: authUser.emailVerified
                                          ? SwapBadgeTone.success
                                          : SwapBadgeTone.warning,
                                    ),
                                    if (meta.fromLiveApi)
                                      const SwapBadge(
                                        label: 'Live API options',
                                        icon: LucideIcons.globe,
                                        tone: SwapBadgeTone.info,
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
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Icon(LucideIcons.user, size: 18, color: c.primary),
                              const SizedBox(width: 8),
                              Text('About you', style: textTheme.titleLarge),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Text('Display name', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _nameController,
                            textCapitalization: TextCapitalization.words,
                            decoration: const InputDecoration(
                              hintText: 'e.g. Sara K.',
                            ),
                            validator: validateDisplayNameInput,
                          ),
                          const SizedBox(height: 18),
                          Text('Campus', style: textTheme.titleSmall),
                          const SizedBox(height: 4),
                          Text(
                            'Required to post listings or request exchanges.',
                            style: textTheme.bodySmall,
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 10,
                            runSpacing: 10,
                            children: [
                              for (final campus in meta.campuses)
                                ChoiceChip(
                                  label: Text(campus.name),
                                  selected: _selectedCampusId == campus.id,
                                  onSelected: (_) {
                                    setState(() => _selectedCampusId = campus.id);
                                  },
                                  selectedColor: c.brand,
                                  backgroundColor: c.surface,
                                  checkmarkColor: c.onBrand,
                                  labelStyle: textTheme.labelMedium?.copyWith(
                                    color: _selectedCampusId == campus.id
                                        ? c.onBrand
                                        : c.text,
                                  ),
                                  shape: StadiumBorder(
                                    side: BorderSide(
                                      color: _selectedCampusId == campus.id
                                          ? c.brand
                                          : c.borderStrong,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: 18),
                          Text('Short headline', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _headlineController,
                            maxLength: 80,
                            decoration: const InputDecoration(
                              hintText:
                                  'e.g. BS CS · happy to help with Python and databases',
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text('Bio', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _bioController,
                            maxLines: 3,
                            maxLength: 300,
                            decoration: const InputDecoration(
                              hintText:
                                  'What courses you take or what you enjoy sharing on campus.',
                            ),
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
                          Row(
                            children: [
                              Icon(
                                LucideIcons.graduationCap,
                                size: 18,
                                color: c.primary,
                              ),
                              const SizedBox(width: 8),
                              Text(
                                'Study and languages',
                                style: textTheme.titleLarge,
                              ),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Text('Programme', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _programmeController,
                            maxLength: 80,
                            decoration: const InputDecoration(
                              hintText: 'e.g. BS Computer Science',
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text('Semester', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          DropdownButtonFormField<String?>(
                            initialValue: meta.semesters
                                    .any((s) => s.value == _selectedSemester)
                                ? _selectedSemester
                                : null,
                            decoration: const InputDecoration(
                              hintText: 'Select semester (optional)',
                            ),
                            items: [
                              const DropdownMenuItem<String?>(
                                value: null,
                                child: Text('Not saying'),
                              ),
                              for (final sem in meta.semesters)
                                DropdownMenuItem<String?>(
                                  value: sem.value,
                                  child: Text(sem.label),
                                ),
                            ],
                            onChanged: (value) {
                              setState(() => _selectedSemester = value);
                            },
                          ),
                          const SizedBox(height: 18),
                          Text('Languages', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final lang in meta.languages)
                                FilterChip(
                                  label: Text(lang.label),
                                  selected: _selectedLanguages
                                      .contains(lang.value),
                                  onSelected: (selected) {
                                    setState(() {
                                      if (selected &&
                                          _selectedLanguages.length < 6) {
                                        _selectedLanguages = {
                                          ..._selectedLanguages,
                                          lang.value,
                                        };
                                      } else if (!selected) {
                                        _selectedLanguages = {
                                          ..._selectedLanguages,
                                        }..remove(lang.value);
                                      }
                                    });
                                  },
                                  selectedColor: c.primarySoft,
                                  checkmarkColor: c.primary,
                                  labelStyle: textTheme.labelMedium?.copyWith(
                                    color: _selectedLanguages
                                            .contains(lang.value)
                                        ? c.primary
                                        : c.text,
                                  ),
                                  shape: StadiumBorder(
                                    side: BorderSide(
                                      color: _selectedLanguages
                                              .contains(lang.value)
                                          ? c.primary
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
                          Row(
                            children: [
                              Icon(LucideIcons.lock, size: 18, color: c.primary),
                              const SizedBox(width: 8),
                              Text(
                                'Saved contacts (private)',
                                style: textTheme.titleLarge,
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Used only to prefill the contact card when you choose to share during an accepted exchange.',
                            style: textTheme.bodySmall,
                          ),
                          const SizedBox(height: 16),
                          Text('WhatsApp number', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _whatsappController,
                            keyboardType: TextInputType.phone,
                            decoration: const InputDecoration(
                              hintText: '0312 3456789',
                            ),
                          ),
                          const SizedBox(height: 16),
                          Text('Instagram handle', style: textTheme.titleSmall),
                          const SizedBox(height: 8),
                          TextFormField(
                            controller: _instagramController,
                            decoration: const InputDecoration(
                              hintText: '@sara.k',
                            ),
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
                          Row(
                            children: [
                              Icon(LucideIcons.eye, size: 18, color: c.primary),
                              const SizedBox(width: 8),
                              Text(
                                'Privacy & visibility',
                                style: textTheme.titleLarge,
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Choose who can see each optional detail on your campus profile.',
                            style: textTheme.bodySmall,
                          ),
                          const SizedBox(height: 16),
                          _VisibilityDropdown(
                            label: 'Profile photo',
                            value: _visibility.photo,
                            levels: ProfileVisibility.photoLevels,
                            onChanged: (v) => setState(
                              () => _visibility = _visibility.copyWith(photo: v),
                            ),
                          ),
                          const SizedBox(height: 14),
                          _VisibilityDropdown(
                            label: 'Bio',
                            value: _visibility.bio,
                            levels: ProfileVisibility.detailLevels,
                            onChanged: (v) => setState(
                              () => _visibility = _visibility.copyWith(bio: v),
                            ),
                          ),
                          const SizedBox(height: 14),
                          _VisibilityDropdown(
                            label: 'Programme',
                            value: _visibility.programme,
                            levels: ProfileVisibility.detailLevels,
                            onChanged: (v) => setState(
                              () => _visibility =
                                  _visibility.copyWith(programme: v),
                            ),
                          ),
                          const SizedBox(height: 14),
                          _VisibilityDropdown(
                            label: 'Semester',
                            value: _visibility.semester,
                            levels: ProfileVisibility.detailLevels,
                            onChanged: (v) => setState(
                              () => _visibility =
                                  _visibility.copyWith(semester: v),
                            ),
                          ),
                          const SizedBox(height: 14),
                          _VisibilityDropdown(
                            label: 'Languages',
                            value: _visibility.languages,
                            levels: ProfileVisibility.detailLevels,
                            onChanged: (v) => setState(
                              () => _visibility =
                                  _visibility.copyWith(languages: v),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _saving ? null : () => _save(profile, meta),
                      child: _saving
                          ? SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.5,
                                color: c.onBrand,
                              ),
                            )
                          : const Text('Save profile'),
                    ),
                  ),
                  const SizedBox(height: 20),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Icon(
                                LucideIcons.shieldAlert,
                                size: 18,
                                color: c.dangerText,
                              ),
                              const SizedBox(width: 8),
                              Text('Account', style: textTheme.titleLarge),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Leaving campus or no longer using SwapSpace? You can permanently erase your profile and account.',
                            style: textTheme.bodySmall,
                          ),
                          const SizedBox(height: 14),
                          OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              foregroundColor: c.dangerText,
                              side: BorderSide(color: c.dangerText),
                            ),
                            onPressed: () =>
                                context.pushNamed(AppRoutes.deleteAccount),
                            icon: const Icon(LucideIcons.trash2, size: 16),
                            label: const Text('Delete account…'),
                          ),
                        ],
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

class _VisibilityDropdown extends StatelessWidget {
  const _VisibilityDropdown({
    required this.label,
    required this.value,
    required this.levels,
    required this.onChanged,
  });

  final String label;
  final String value;
  final List<String> levels;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 6),
        DropdownButtonFormField<String>(
          initialValue: levels.contains(value) ? value : levels.first,
          items: [
            for (final level in levels)
              DropdownMenuItem<String>(
                value: level,
                child: Text(ProfileVisibility.labelFor(level)),
              ),
          ],
          onChanged: (next) {
            if (next != null) onChanged(next);
          },
        ),
      ],
    );
  }
}
