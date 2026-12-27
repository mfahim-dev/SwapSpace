import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/notifications/meeting_reminder_service.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/utils/campus_time.dart';
import '../../core/widgets/swap_badge.dart';
import '../../core/widgets/swap_notice.dart';
import 'exchange_model.dart';
import 'exchange_options_model.dart';
import 'exchange_repository.dart';
import 'exchange_rules.dart';

/// Meeting Plan card shown on [ExchangeDetailScreen] once the exchange is
/// accepted or later. Supports proposing, counter-proposing, and confirming.
class ExchangeMeetingCard extends ConsumerWidget {
  const ExchangeMeetingCard({
    super.key,
    required this.exchange,
    required this.viewerUid,
    required this.viewerName,
    required this.options,
  });

  final ExchangeModel exchange;
  final String viewerUid;
  final String viewerName;
  final ExchangeOptionsBundle options;

  Future<void> _confirmMeeting(BuildContext context, WidgetRef ref) async {
    try {
      await ref.read(exchangeRepositoryProvider).confirmMeeting(
            exchangeId: exchange.id,
            actorId: viewerUid,
            actorName: viewerName,
          );
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Meeting plan confirmed.')),
      );
    } on ExchangeException catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    }
  }

  Future<void> _toggleReminder(
    BuildContext context,
    WidgetRef ref,
    MeetingPlan meeting,
    bool isActive,
  ) async {
    final meetingAt = meeting.meetingAt;
    if (meetingAt == null) return;
    final notifier = ref.read(meetingRemindersProvider.notifier);

    if (isActive) {
      await notifier.disable(exchange.id);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Meeting reminder cancelled.')),
      );
      return;
    }

    final result = await notifier.enable(
      exchangeId: exchange.id,
      listingTitle: exchange.listingTitle,
      otherName: exchange.otherNameFor(viewerUid),
      meetingAtUtc: meetingAt,
      spotName: meeting.spotName,
    );
    if (!context.mounted) return;

    final message = switch (result) {
      ReminderScheduleResult.scheduled =>
        'Reminder set for 30 minutes before your meeting.',
      ReminderScheduleResult.tooSoon =>
        'This meeting starts in less than 30 minutes.',
      ReminderScheduleResult.permissionDenied =>
        'Notification permission is off. Enable notifications in phone settings to get reminders.',
      ReminderScheduleResult.failed =>
        'Could not schedule reminder on this device.',
    };
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final meeting = exchange.meeting;
    final canPropose = exchange.canProposeMeeting(viewerUid);
    final canConfirm = exchange.canConfirmMeeting(viewerUid);
    final remindersMap = ref.watch(meetingRemindersProvider);
    final canRemind = meeting != null &&
        meeting.isConfirmed &&
        meeting.meetingAt != null &&
        (exchange.status == ExchangeStatus.accepted ||
            exchange.status == ExchangeStatus.inProgress) &&
        meeting.meetingAt!.toUtc().isAfter(DateTime.now().toUtc());
    final reminderActive = canRemind &&
        remindersMap[exchange.id] ==
            meeting.meetingAt!.toUtc().toIso8601String();

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(LucideIcons.mapPin, size: 18, color: c.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text('Meeting plan', style: textTheme.titleLarge),
                ),
                if (meeting != null)
                  SwapBadge(
                    label: meeting.isConfirmed ? 'Confirmed' : 'Proposed',
                    icon: meeting.isConfirmed
                        ? LucideIcons.circleCheck
                        : LucideIcons.clock,
                    tone: meeting.isConfirmed
                        ? SwapBadgeTone.success
                        : SwapBadgeTone.warning,
                  ),
              ],
            ),
            const SizedBox(height: 12),
            if (meeting == null) ...[
              Text(
                exchange.isSkill
                    ? 'Agree on a public campus spot and time, or choose "Online, arranged between you".'
                    : 'Pick a safe public campus spot and time so both of you see the same handover plan.',
                style: textTheme.bodyMedium,
              ),
              if (canPropose) ...[
                const SizedBox(height: 14),
                FilledButton.icon(
                  onPressed: () => _openMeetingSheet(context, ref),
                  icon: const Icon(LucideIcons.calendarPlus, size: 18),
                  label: const Text('Propose meeting'),
                ),
              ],
            ] else ...[
              Text(
                options.meetingFormatLabel(meeting.format),
                style: textTheme.titleSmall,
              ),
              const SizedBox(height: 4),
              if (meeting.isInPerson && meeting.spotName != null)
                Text(
                  meeting.spotName!,
                  style: textTheme.bodyLarge,
                ),
              if (meeting.meetingAt != null) ...[
                const SizedBox(height: 2),
                Text(
                  '${formatCampusMoment(meeting.meetingAt!)} (campus time)',
                  style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
                ),
              ] else if (!meeting.isInPerson) ...[
                const SizedBox(height: 2),
                Text(
                  'You arrange the call yourselves — no meeting links are stored in SwapSpace.',
                  style: textTheme.bodySmall,
                ),
              ],
              const SizedBox(height: 8),
              Text(
                meeting.isConfirmed
                    ? 'Confirmed by both participants.'
                    : 'Proposed by ${meeting.proposedById == viewerUid ? 'you' : meeting.proposedByName}.',
                style: textTheme.bodySmall,
              ),
              if (canRemind || canConfirm || canPropose) ...[
                const SizedBox(height: 14),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    if (canConfirm)
                      FilledButton.icon(
                        onPressed: () => _confirmMeeting(context, ref),
                        icon: const Icon(LucideIcons.check, size: 16),
                        label: const Text('Confirm plan'),
                      ),
                    if (canRemind)
                      OutlinedButton.icon(
                        style: reminderActive
                            ? OutlinedButton.styleFrom(
                                foregroundColor: c.successText,
                                side: BorderSide(color: c.successText),
                              )
                            : null,
                        onPressed: () => _toggleReminder(
                          context,
                          ref,
                          meeting,
                          reminderActive,
                        ),
                        icon: Icon(
                          reminderActive
                              ? LucideIcons.bellRing
                              : LucideIcons.bellPlus,
                          size: 16,
                        ),
                        label: Text(
                          reminderActive
                              ? 'Reminder set (30 min before)'
                              : 'Remind me 30 min before',
                        ),
                      ),
                    if (canPropose)
                      OutlinedButton.icon(
                        onPressed: () => _openMeetingSheet(context, ref),
                        icon: const Icon(LucideIcons.pencil, size: 16),
                        label: Text(
                          canConfirm ? 'Suggest another time' : 'Change plan',
                        ),
                      ),
                  ],
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _openMeetingSheet(BuildContext context, WidgetRef ref) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _ProposeMeetingSheet(
        exchange: exchange,
        viewerUid: viewerUid,
        viewerName: viewerName,
        options: options,
      ),
    );
  }
}

class _ProposeMeetingSheet extends ConsumerStatefulWidget {
  const _ProposeMeetingSheet({
    required this.exchange,
    required this.viewerUid,
    required this.viewerName,
    required this.options,
  });

  final ExchangeModel exchange;
  final String viewerUid;
  final String viewerName;
  final ExchangeOptionsBundle options;

  @override
  ConsumerState<_ProposeMeetingSheet> createState() =>
      _ProposeMeetingSheetState();
}

class _ProposeMeetingSheetState extends ConsumerState<_ProposeMeetingSheet> {
  late String _format;
  late String _spotId;
  String? _dateIso;
  String _clock = '11:00';
  String? _error;
  bool _saving = false;

  late final List<String> _clocks;

  @override
  void initState() {
    super.initState();
    final existing = widget.exchange.meeting;
    _format = existing?.format ?? MeetingFormat.inPerson;
    _spotId =
        existing?.spotId ?? widget.options.campusSpots.first.id;
    if (existing?.meetingAt != null) {
      _dateIso = campusDateOf(existing!.meetingAt!);
      _clock = campusClockOf(existing.meetingAt!);
    } else {
      _dateIso = addDays(campusToday(), 1);
    }
    _clocks = clockSteps('08:00', '20:45', 15);
    if (!_clocks.contains(_clock)) {
      _clock = '11:00';
    }
  }

  Future<void> _pickDate() async {
    final today = campusToday();
    final minDate = DateTime.parse(today);
    final maxDate = DateTime.parse(
      addDays(today, widget.options.limits.meetingMaxDaysAhead),
    );
    final initial = _dateIso != null ? DateTime.parse(_dateIso!) : minDate;
    final picked = await showDatePicker(
      context: context,
      initialDate: initial.isAfter(maxDate)
          ? maxDate
          : (initial.isBefore(minDate) ? minDate : initial),
      firstDate: minDate,
      lastDate: maxDate,
      helpText: 'Select meeting date',
    );
    if (picked == null || !mounted) return;
    setState(() {
      _dateIso =
          '${picked.year}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
      _error = null;
    });
  }

  Future<void> _submit() async {
    setState(() => _error = null);
    DateTime? moment;
    if (_format == MeetingFormat.inPerson || _dateIso != null) {
      if (_dateIso != null) {
        moment = DateTime.tryParse(campusDateTime(_dateIso!, _clock))?.toUtc();
      }
    }

    final validationError = validateMeetingMoment(
      moment,
      format: _format,
      returnDueOn: widget.exchange.returnDueOn,
      maxDaysAhead: widget.options.limits.meetingMaxDaysAhead,
    );
    if (validationError != null) {
      setState(() => _error = validationError);
      return;
    }

    final spot = widget.options.campusSpots.firstWhere(
      (s) => s.id == _spotId,
      orElse: () => widget.options.campusSpots.first,
    );

    setState(() => _saving = true);
    try {
      await ref.read(exchangeRepositoryProvider).proposeMeeting(
            exchangeId: widget.exchange.id,
            actorId: widget.viewerUid,
            actorName: widget.viewerName,
            format: _format,
            spotId: _format == MeetingFormat.inPerson ? spot.id : null,
            spotName: _format == MeetingFormat.inPerson ? spot.name : null,
            meetingAt: moment,
          );
      // Clear any previous local reminder since the meeting time changed.
      await ref.read(meetingRemindersProvider.notifier).disable(
            widget.exchange.id,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Meeting plan proposed.')),
      );
    } on ExchangeException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not save meeting plan. Try again.');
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
            Text('Plan the meeting', style: textTheme.headlineMedium),
            const SizedBox(height: 14),
            if (widget.exchange.isSkill) ...[
              Text('Session format', style: textTheme.titleSmall),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final f in widget.options.meetingFormats)
                    ChoiceChip(
                      label: Text(f.label),
                      selected: _format == f.value,
                      onSelected: (sel) {
                        if (!sel) return;
                        setState(() {
                          _format = f.value;
                          _error = null;
                        });
                      },
                    ),
                ],
              ),
              const SizedBox(height: 16),
            ],
            if (_format == MeetingFormat.inPerson) ...[
              Text('Campus meeting spot', style: textTheme.titleSmall),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                initialValue: _spotId,
                items: [
                  for (final s in widget.options.campusSpots)
                    DropdownMenuItem(
                      value: s.id,
                      child: Text(s.name, overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: (val) {
                  if (val != null) setState(() => _spotId = val);
                },
              ),
              const SizedBox(height: 16),
            ] else ...[
              const SwapNotice(
                tone: SwapNoticeTone.info,
                message:
                    'You arrange the online call yourselves after sharing contacts. No Zoom or Meet links are stored here.',
              ),
              const SizedBox(height: 16),
            ],
            Text(
              _format == MeetingFormat.inPerson
                  ? 'Date & time (campus time, 08:00–20:45)'
                  : 'Date & time (optional)',
              style: textTheme.titleSmall,
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _pickDate,
                    icon: const Icon(LucideIcons.calendar, size: 16),
                    label: Text(
                      _dateIso != null
                          ? formatCampusDate(_dateIso!)
                          : 'Pick date',
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _clock,
                    decoration: const InputDecoration(
                      labelText: 'Time',
                      contentPadding: EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 12,
                      ),
                    ),
                    items: [
                      for (final clk in _clocks)
                        DropdownMenuItem(value: clk, child: Text(clk)),
                    ],
                    onChanged: (val) {
                      if (val != null) setState(() => _clock = val);
                    },
                  ),
                ),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              SwapNotice(tone: SwapNoticeTone.danger, message: _error!),
            ],
            const SizedBox(height: 18),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _saving ? null : _submit,
                icon: const Icon(LucideIcons.send, size: 18),
                label: Text(_saving ? 'Saving…' : 'Propose plan'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
