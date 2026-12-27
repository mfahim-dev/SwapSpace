import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/swap_colors.dart';
import '../../core/utils/display_email.dart';
import '../../core/utils/external_link_launcher.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_notice.dart';
import '../profile/profile_repository.dart';
import 'exchange_model.dart';
import 'exchange_options_model.dart';
import 'exchange_repository.dart';
import 'exchange_rules.dart';

/// Mutual Contact Share card for [ExchangeDetailScreen].
///
/// Privacy rules (`docs/exchange-flow.md` §3):
/// - Consent is per exchange.
/// - Mutual reveal: you see the other person's contact only after both share.
/// - Disappears at once on reject/cancel, or 7 days after completion.
class ExchangeContactCard extends ConsumerWidget {
  const ExchangeContactCard({
    super.key,
    required this.exchange,
    required this.viewerUid,
    required this.viewerName,
    required this.viewerEmail,
    required this.options,
  });

  final ExchangeModel exchange;
  final String viewerUid;
  final String viewerName;
  final String viewerEmail;
  final ExchangeOptionsBundle options;

  Future<void> _copy(BuildContext context, String label, String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('$label copied to clipboard.')),
    );
  }

  Future<void> _openLink(
    BuildContext context,
    WidgetRef ref,
    String label,
    Uri uri,
  ) async {
    final launched = await ref.read(externalLinkLauncherProvider).open(uri);
    if (!context.mounted || launched) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Could not open $label. You can copy it instead.')),
    );
  }

  Future<void> _removeContact(BuildContext context, WidgetRef ref) async {
    try {
      await ref.read(exchangeRepositoryProvider).removeContact(
            exchangeId: exchange.id,
            actorId: viewerUid,
            actorName: viewerName,
          );
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Stopped sharing your contact.')),
      );
    } on ExchangeException catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final windowOpen = isContactWindowOpen(
      exchange,
      visibleDaysAfterCompletion:
          options.limits.contactVisibleDaysAfterCompletion,
    );
    final myShare = exchange.myContact(viewerUid);
    final otherShare = exchange.otherContact(viewerUid);
    final otherName = exchange.otherNameFor(viewerUid);
    final canShare = exchange.canShareContact(viewerUid);
    final revealed = exchange.canSeeOtherContact(viewerUid) && windowOpen;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(LucideIcons.contact, size: 18, color: c.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text('Contact sharing', style: textTheme.titleLarge),
                ),
                SwapBadge(
                  label: revealed ? 'Revealed' : 'Mutual reveal',
                  icon: revealed ? LucideIcons.lockOpen : LucideIcons.lock,
                  tone: revealed ? SwapBadgeTone.success : SwapBadgeTone.neutral,
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (!windowOpen) ...[
              const SwapNotice(
                tone: SwapNoticeTone.info,
                message:
                    'Shared contacts are hidden once an exchange is closed or 7 days after completion.',
              ),
            ] else ...[
              const SwapNotice(
                tone: SwapNoticeTone.info,
                icon: LucideIcons.shieldCheck,
                message:
                    'Only share with people you’re comfortable meeting. You see each other’s contact only once both have shared.',
              ),
              const SizedBox(height: 14),
              if (revealed && otherShare != null) ...[
                Text("$otherName's contact", style: textTheme.titleSmall),
                const SizedBox(height: 8),
                _ContactChannelList(
                  share: otherShare,
                  onCopy: (label, val) => _copy(context, label, val),
                  onOpen: (label, uri) => _openLink(context, ref, label, uri),
                ),
                const SizedBox(height: 14),
              ] else if (myShare != null && otherShare == null) ...[
                SwapNotice(
                  tone: SwapNoticeTone.warning,
                  message:
                      'You’ve shared your contact. Waiting for $otherName to share theirs so both unlock together.',
                ),
                const SizedBox(height: 14),
              ] else if (myShare == null && otherShare != null) ...[
                SwapNotice(
                  tone: SwapNoticeTone.info,
                  message:
                      '$otherName has shared their contact. Share yours to reveal both.',
                ),
                const SizedBox(height: 14),
              ],
              if (myShare != null) ...[
                Text('Your shared contact', style: textTheme.titleSmall),
                const SizedBox(height: 8),
                _ContactChannelList(
                  share: myShare,
                  onCopy: (label, val) => _copy(context, label, val),
                ),
                if (canShare) ...[
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 10,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: () => _openShareSheet(context, ref, myShare),
                        icon: const Icon(LucideIcons.pencil, size: 16),
                        label: const Text('Update'),
                      ),
                      TextButton.icon(
                        onPressed: () => _removeContact(context, ref),
                        icon: Icon(
                          LucideIcons.eyeOff,
                          size: 16,
                          color: c.dangerText,
                        ),
                        label: Text(
                          'Stop sharing',
                          style: TextStyle(color: c.dangerText),
                        ),
                      ),
                    ],
                  ),
                ],
              ] else if (canShare) ...[
                FilledButton.icon(
                  onPressed: () => _openShareSheet(context, ref, null),
                  icon: const Icon(LucideIcons.share2, size: 18),
                  label: const Text('Share my contact'),
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _openShareSheet(
    BuildContext context,
    WidgetRef ref,
    ContactShare? existing,
  ) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _ShareContactSheet(
        exchange: exchange,
        viewerUid: viewerUid,
        viewerName: viewerName,
        viewerEmail: viewerEmail,
        existing: existing,
      ),
    );
  }
}

class _ContactChannelList extends StatelessWidget {
  const _ContactChannelList({
    required this.share,
    required this.onCopy,
    this.onOpen,
  });

  final ContactShare share;
  final void Function(String label, String value) onCopy;
  final void Function(String label, Uri uri)? onOpen;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Column(
      children: [
        if (share.whatsappE164 != null && share.whatsappE164!.isNotEmpty)
          _ChannelRow(
            icon: LucideIcons.messageCircle,
            label: 'WhatsApp',
            value: formatWhatsAppDisplay(share.whatsappE164!),
            subtitle: whatsAppUrl(share.whatsappE164!),
            onCopy: () => onCopy('WhatsApp number', share.whatsappE164!),
            onOpen: onOpen == null
                ? null
                : () => onOpen!(
                    'WhatsApp',
                    Uri.parse(whatsAppUrl(share.whatsappE164!)),
                  ),
            openTooltip: 'Open WhatsApp',
            color: c.successText,
          ),
        if (share.instagramHandle != null &&
            share.instagramHandle!.isNotEmpty) ...[
          const SizedBox(height: 8),
          _ChannelRow(
            icon: LucideIcons.atSign,
            label: 'Instagram',
            value: '@${share.instagramHandle!}',
            subtitle: instagramUrl(share.instagramHandle!),
            onCopy: () =>
                onCopy('Instagram handle', '@${share.instagramHandle!}'),
            onOpen: onOpen == null
                ? null
                : () => onOpen!(
                    'Instagram',
                    Uri.parse(instagramUrl(share.instagramHandle!)),
                  ),
            openTooltip: 'Open Instagram',
            color: c.primary,
          ),
        ],
        if (share.shareUniEmail &&
            share.uniEmail != null &&
            share.uniEmail!.isNotEmpty) ...[
          const SizedBox(height: 8),
          _ChannelRow(
            icon: LucideIcons.mail,
            label: 'University email',
            value: displayEmail(share.uniEmail!),
            onCopy: () => onCopy('University email', share.uniEmail!),
            onOpen: onOpen == null
                ? null
                : () => onOpen!(
                    'University email',
                    Uri(scheme: 'mailto', path: share.uniEmail!),
                  ),
            openTooltip: 'Send email',
            color: c.infoText,
          ),
        ],
      ],
    );
  }
}

class _ChannelRow extends StatelessWidget {
  const _ChannelRow({
    required this.icon,
    required this.label,
    required this.value,
    required this.onCopy,
    required this.color,
    this.subtitle,
    this.onOpen,
    this.openTooltip,
  });

  final IconData icon;
  final String label;
  final String value;
  final String? subtitle;
  final VoidCallback onCopy;
  final VoidCallback? onOpen;
  final String? openTooltip;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: c.surfaceMuted,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          Icon(icon, size: 18, color: color),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: textTheme.labelSmall),
                SelectableText(value, style: textTheme.titleSmall),
                if (subtitle != null)
                  SelectableText(subtitle!, style: textTheme.bodySmall),
              ],
            ),
          ),
          if (onOpen != null)
            IconButton(
              tooltip: openTooltip ?? 'Open $label',
              onPressed: onOpen,
              icon: Icon(LucideIcons.externalLink, size: 18, color: color),
            ),
          IconButton(
            tooltip: 'Copy $label',
            onPressed: onCopy,
            icon: Icon(LucideIcons.copy, size: 18, color: c.textMuted),
          ),
        ],
      ),
    );
  }
}

class _ShareContactSheet extends ConsumerStatefulWidget {
  const _ShareContactSheet({
    required this.exchange,
    required this.viewerUid,
    required this.viewerName,
    required this.viewerEmail,
    this.existing,
  });

  final ExchangeModel exchange;
  final String viewerUid;
  final String viewerName;
  final String viewerEmail;
  final ContactShare? existing;

  @override
  ConsumerState<_ShareContactSheet> createState() => _ShareContactSheetState();
}

class _ShareContactSheetState extends ConsumerState<_ShareContactSheet> {
  late final TextEditingController _whatsappCtrl;
  late final TextEditingController _instaCtrl;
  late bool _shareUniEmail;
  String? _error;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final savedProfile = ref.read(myProfileProvider).valueOrNull;
    _whatsappCtrl = TextEditingController(
      text: widget.existing?.whatsappE164 ?? savedProfile?.whatsapp ?? '',
    );
    _instaCtrl = TextEditingController(
      text: widget.existing?.instagramHandle ?? savedProfile?.instagram ?? '',
    );
    _shareUniEmail = widget.existing?.shareUniEmail ?? false;
  }

  @override
  void dispose() {
    _whatsappCtrl.dispose();
    _instaCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _error = null);
    final rawWa = _whatsappCtrl.text.trim();
    final rawIg = _instaCtrl.text.trim();

    String? normalizedWa;
    if (rawWa.isNotEmpty) {
      normalizedWa = normalizePakistanWhatsApp(rawWa);
      if (normalizedWa == null) {
        setState(() {
          _error =
              'Enter a valid Pakistani mobile number (e.g. 0312 3456789 or +92 312 3456789).';
        });
        return;
      }
    }

    String? normalizedIg;
    if (rawIg.isNotEmpty) {
      normalizedIg = normalizeInstagramHandle(rawIg);
      if (normalizedIg == null) {
        setState(() {
          _error =
              'Instagram handles use letters, numbers, dots, and underscores (1–30 chars).';
        });
        return;
      }
    }

    if (normalizedWa == null && normalizedIg == null && !_shareUniEmail) {
      setState(() {
        _error =
            'Share at least one contact method (WhatsApp, Instagram, or university email).';
      });
      return;
    }

    setState(() => _saving = true);
    try {
      await ref.read(exchangeRepositoryProvider).shareContact(
            exchangeId: widget.exchange.id,
            actorId: widget.viewerUid,
            actorName: widget.viewerName,
            whatsappE164: normalizedWa,
            instagramHandle: normalizedIg,
            shareUniEmail: _shareUniEmail,
            uniEmail: widget.viewerEmail,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Contact saved for this exchange.')),
      );
    } on ExchangeException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not share contact. Try again.');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: c.borderStrong,
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Text('Share your contact', style: textTheme.headlineMedium),
            const SizedBox(height: 4),
            Text(
              'Shared only for this exchange, revealed once both sides share.',
              style: textTheme.bodySmall,
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _whatsappCtrl,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'WhatsApp number (Pakistan)',
                hintText: '0312 3456789',
                prefixIcon: Icon(LucideIcons.messageCircle, size: 18),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _instaCtrl,
              decoration: const InputDecoration(
                labelText: 'Instagram handle (optional)',
                hintText: '@username',
                prefixIcon: Icon(LucideIcons.atSign, size: 18),
              ),
            ),
            const SizedBox(height: 12),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Share university email'),
              subtitle: Text(displayEmail(widget.viewerEmail)),
              value: _shareUniEmail,
              onChanged: (val) => setState(() => _shareUniEmail = val),
            ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              SwapNotice(tone: SwapNoticeTone.danger, message: _error!),
            ],
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _saving ? null : _submit,
                icon: const Icon(LucideIcons.check, size: 18),
                label: Text(_saving ? 'Saving…' : 'Save for this exchange'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
