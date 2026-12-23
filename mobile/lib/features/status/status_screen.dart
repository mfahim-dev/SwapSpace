import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/config/app_config.dart';
import '../../core/firebase/firebase_bootstrap.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/campus_time.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../exchanges/exchange_options_model.dart';
import '../exchanges/exchange_options_repository.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../profile/campus_model.dart';
import '../profile/campus_repository.dart';
import '../reports/report_options_model.dart';
import '../reports/report_options_repository.dart';
import 'health_model.dart';
import 'health_repository.dart';

/// Live connectivity check against `GET /health` (mirrors web's `/status` page).
class StatusScreen extends ConsumerWidget {
  const StatusScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final config = ref.watch(appConfigProvider);
    final healthAsync = ref.watch(healthStatusProvider);

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(
        title: const Text('System status'),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await Future.wait([
            ref.refresh(healthStatusProvider.future),
            ref.refresh(listingMetaProvider.future),
            ref.refresh(profileMetaProvider.future),
            ref.refresh(exchangeOptionsProvider.future),
            ref.refresh(reportOptionsProvider.future),
          ]);
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              'SYSTEM STATUS',
              style: SwapTypography.microLabel(c.textMuted),
            ),
            const SizedBox(height: 8),
            Text('Server health', style: textTheme.headlineLarge),
            const SizedBox(height: 8),
            Text(
              'Checks that this app can reach the SwapSpace API and its database.',
              style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
            ),
            const SizedBox(height: 20),
            healthAsync.when(
              loading: () => const _StatusLoadingCard(),
              error: (err, _) {
                final message = err is ApiError
                    ? err.message
                    : 'Could not check server status right now.';
                return SwapEmptyState(
                  icon: LucideIcons.wifiOff,
                  title: "Can't reach SwapSpace",
                  message: message,
                  actionLabel: 'Try again',
                  onAction: () => ref.invalidate(healthStatusProvider),
                  isError: true,
                );
              },
              data: (report) => _StatusReportCard(
                report: report,
                onRefresh: () => ref.invalidate(healthStatusProvider),
              ),
            ),
            const SizedBox(height: 16),
            const _ConnectedServicesCard(),
            const SizedBox(height: 16),
            _EnvironmentCard(config: config),
          ],
        ),
      ),
    );
  }
}

class _StatusLoadingCard extends StatelessWidget {
  const _StatusLoadingCard();

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Row(
          children: [
            SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(
                strokeWidth: 2.5,
                color: c.primary,
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Text(
                'Checking server status…',
                style: Theme.of(context).textTheme.bodyLarge,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StatusReportCard extends StatelessWidget {
  const _StatusReportCard({
    required this.report,
    required this.onRefresh,
  });

  final HealthReport report;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: SwapBadge(
                label: report.isOk ? 'All systems working' : 'Degraded',
                icon: report.isOk
                    ? LucideIcons.circleCheck
                    : LucideIcons.triangleAlert,
                tone: report.isOk
                    ? SwapBadgeTone.success
                    : SwapBadgeTone.warning,
              ),
            ),
            const SizedBox(height: 16),
            _FactRow(
              label: 'API',
              value: report.isOk ? 'Reachable' : 'Reachable (degraded)',
            ),
            const Divider(height: 24),
            _FactRow(
              label: 'Database',
              value: report.database.label,
            ),
            const Divider(height: 24),
            _FactRow(
              label: 'Checked (PKT)',
              value: formatCampusMoment(report.timestamp),
            ),
            const Divider(height: 24),
            _FactRow(
              label: 'Uptime',
              value: _formatUptime(report.uptimeSeconds),
            ),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: onRefresh,
                icon: Icon(LucideIcons.refreshCw, size: 18, color: c.text),
                label: Text('Check again', style: textTheme.labelLarge),
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _formatUptime(int seconds) {
    if (seconds < 60) return '${seconds}s';
    final minutes = seconds ~/ 60;
    if (minutes < 60) return '${minutes}m';
    final hours = minutes ~/ 60;
    final remMinutes = minutes % 60;
    return '${hours}h ${remMinutes}m';
  }
}

class _ConnectedServicesCard extends ConsumerWidget {
  const _ConnectedServicesCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final listingMeta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;
    final profileMeta =
        ref.watch(profileMetaProvider).valueOrNull ?? ProfileMetaBundle.fallback;
    final exchangeOpts =
        ref.watch(exchangeOptionsProvider).valueOrNull ??
        ExchangeOptionsBundle.fallback;
    final reportOpts =
        ref.watch(reportOptionsProvider).valueOrNull ??
        ReportOptionsBundle.fallback;

    String syncLabel(bool live) => live ? 'Live API synced' : 'Offline fallback';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'CONNECTED WEB SERVICES',
              style: SwapTypography.microLabel(c.textMuted),
            ),
            const SizedBox(height: 12),
            _FactRow(
              label: 'Categories & rules',
              value: syncLabel(listingMeta.fromLiveApi),
            ),
            const Divider(height: 24),
            _FactRow(
              label: 'Campuses & profile',
              value: syncLabel(profileMeta.fromLiveApi),
            ),
            const Divider(height: 24),
            _FactRow(
              label: 'Exchange options',
              value: syncLabel(exchangeOpts.fromLiveApi),
            ),
            const Divider(height: 24),
            _FactRow(
              label: 'Safety report rules',
              value: syncLabel(reportOpts.fromLiveApi),
            ),
          ],
        ),
      ),
    );
  }
}

class _EnvironmentCard extends ConsumerWidget {
  const _EnvironmentCard({required this.config});

  final AppConfig config;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final firebase = ref.watch(firebaseBootstrapProvider);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'APP CONFIGURATION',
              style: SwapTypography.microLabel(c.textMuted),
            ),
            const SizedBox(height: 12),
            _FactRow(label: 'Web Service API', value: config.apiOrigin),
            const Divider(height: 24),
            _FactRow(
              label: 'Firebase',
              value: firebase.isInitialized
                  ? 'Connected'
                  : 'Run flutterfire configure',
            ),
            const Divider(height: 24),
            _FactRow(
              label: 'Campus domains',
              value: config.restrictsEmailDomain
                  ? config.allowedEmailDomains.map((d) => '@$d').join(', ')
                  : 'Any email (dev mode)',
            ),
            const Divider(height: 24),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Version',
                  style: Theme.of(context)
                      .textTheme
                      .bodyMedium
                      ?.copyWith(color: c.textMuted),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: c.surfaceMuted,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: c.border),
                  ),
                  child: Text(
                    config.versionLabel,
                    style: SwapTypography.microLabel(c.textMuted),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _FactRow extends StatelessWidget {
  const _FactRow({
    required this.label,
    required this.value,
  });

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          flex: 2,
          child: Text(
            label,
            style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          flex: 3,
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: textTheme.bodyMedium?.copyWith(
              fontWeight: FontWeight.w600,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ),
      ],
    );
  }
}
