import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:flutter/material.dart';

import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/swap_avatar.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../auth/auth_provider.dart';
import '../exchanges/exchange_model.dart';
import '../exchanges/exchange_repository.dart';
import '../reports/report_options_model.dart';
import '../reports/report_sheet.dart';
import 'campus_model.dart';
import 'campus_repository.dart';
import 'profile_model.dart';
import 'profile_repository.dart';

/// Public campus student profile (`/people/:uid`) backed by Cloud Firestore.
class PersonProfileScreen extends ConsumerWidget {
  const PersonProfileScreen({
    super.key,
    required this.uid,
  });

  final String uid;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final profileAsync = ref.watch(personProfileProvider(uid));
    final authUser = ref.watch(currentAuthUserProvider);
    final myExchanges =
        ref.watch(myExchangesProvider).valueOrNull ?? const <ExchangeModel>[];
    final meta =
        ref.watch(profileMetaProvider).valueOrNull ?? ProfileMetaBundle.fallback;
    final loadedProfile = profileAsync.valueOrNull;

    final isOwner = authUser != null && authUser.uid == uid;
    final isExchangePartner = authUser != null &&
        myExchanges.any(
          (ex) =>
              ex.participants.contains(uid) &&
              (ex.status == ExchangeStatus.accepted ||
                  ex.status == ExchangeStatus.inProgress ||
                  ex.status == ExchangeStatus.completed),
        );

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(
        title: const Text('Student profile'),
        actions: [
          if (authUser != null &&
              loadedProfile != null &&
              !loadedProfile.isDeleted &&
              authUser.uid != loadedProfile.uid)
            IconButton(
              tooltip: 'Report student',
              onPressed: () => showReportSheet(
                context,
                targetType: ReportTargetType.user,
                targetId: loadedProfile.uid,
                targetLabel: loadedProfile.effectiveName,
              ),
              icon: Icon(LucideIcons.flag, size: 19, color: c.textMuted),
            ),
        ],
      ),
      body: profileAsync.when(
        loading: () => Center(
          child: CircularProgressIndicator(color: c.primary),
        ),
        error: (_, _) => const Padding(
          padding: EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.wifiOff,
            title: 'Could not load profile',
            message: 'Check your connection and try again.',
            isError: true,
          ),
        ),
        data: (profile) {
          if (profile == null || profile.isDeleted) {
            return Padding(
              padding: const EdgeInsets.all(20),
              child: SwapEmptyState(
                icon: LucideIcons.userX,
                title: profile?.isDeleted == true
                    ? 'Deleted student'
                    : 'Student not found',
                message: profile?.isDeleted == true
                    ? 'This student has deleted their SwapSpace account.'
                    : 'This profile does not exist or is no longer active.',
              ),
            );
          }

          final vis = profile.visibility;
          final showPhoto = ProfileVisibility.canViewerSee(
            vis.photo,
            isOwner: isOwner,
            isExchangePartner: isExchangePartner,
          );
          final visibleBio = ProfileVisibility.canViewerSee(
            vis.bio,
            isOwner: isOwner,
            isExchangePartner: isExchangePartner,
          )
              ? profile.bio
              : null;
          final visibleProgramme = ProfileVisibility.canViewerSee(
            vis.programme,
            isOwner: isOwner,
            isExchangePartner: isExchangePartner,
          )
              ? profile.programme
              : null;
          final visibleSemester = ProfileVisibility.canViewerSee(
            vis.semester,
            isOwner: isOwner,
            isExchangePartner: isExchangePartner,
          )
              ? meta.semesterLabel(profile.semester)
              : null;
          final visibleLanguages = ProfileVisibility.canViewerSee(
            vis.languages,
            isOwner: isOwner,
            isExchangePartner: isExchangePartner,
          )
              ? profile.languages
              : const <String>[];

          return Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 680),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
                children: [
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SwapAvatar(
                            name: profile.effectiveName,
                            photoBase64:
                                showPhoto ? profile.photoBase64 : null,
                            size: 68,
                          ),
                          const SizedBox(width: 16),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  profile.effectiveName,
                                  style: textTheme.headlineMedium,
                                ),
                                if (profile.headline != null) ...[
                                  const SizedBox(height: 6),
                                  SelectableText(
                                    profile.headline!,
                                    style: textTheme.bodyMedium?.copyWith(
                                      color: c.textMuted,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 10),
                                if (profile.campusName != null)
                                  SwapBadge(
                                    label: profile.campusName!,
                                    icon: LucideIcons.mapPin,
                                    tone: SwapBadgeTone.info,
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (visibleBio != null) ...[
                    const SizedBox(height: 16),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'ABOUT',
                              style: SwapTypography.microLabel(c.textMuted),
                            ),
                            const SizedBox(height: 10),
                            SelectableText(
                              visibleBio,
                              style: textTheme.bodyLarge,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                  if (visibleProgramme != null ||
                      visibleSemester != null ||
                      visibleLanguages.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'STUDY AND LANGUAGES',
                              style: SwapTypography.microLabel(c.textMuted),
                            ),
                            const SizedBox(height: 12),
                            if (visibleProgramme != null) ...[
                              Text('Programme', style: textTheme.bodySmall),
                              const SizedBox(height: 2),
                              SelectableText(
                                visibleProgramme,
                                style: textTheme.titleMedium,
                              ),
                              const SizedBox(height: 12),
                            ],
                            if (visibleSemester != null) ...[
                              Text('Semester', style: textTheme.bodySmall),
                              const SizedBox(height: 2),
                              Text(
                                visibleSemester,
                                style: textTheme.titleMedium,
                              ),
                              const SizedBox(height: 12),
                            ],
                            if (visibleLanguages.isNotEmpty) ...[
                              Text('Languages', style: textTheme.bodySmall),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                children: [
                                  for (final code in visibleLanguages)
                                    SwapBadge(
                                      label: meta.languageLabel(code),
                                      icon: LucideIcons.languages,
                                    ),
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
