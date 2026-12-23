import '../meta/listing_meta_model.dart';

class MeetingFormatOption {
  const MeetingFormatOption({
    required this.value,
    required this.label,
    required this.description,
  });

  final String value;
  final String label;
  final String description;

  factory MeetingFormatOption.fromJson(Map<String, dynamic> json) {
    return MeetingFormatOption(
      value: json['value'] as String? ?? '',
      label: json['label'] as String? ?? '',
      description: json['description'] as String? ?? '',
    );
  }
}

class CampusSpotOption {
  const CampusSpotOption({
    required this.id,
    required this.name,
    required this.description,
  });

  final String id;
  final String name;
  final String description;
}

class ExchangeLimits {
  const ExchangeLimits({
    required this.noteMin,
    required this.noteMax,
    required this.lendMaxDays,
    required this.maxPendingSent,
    required this.meetingMaxDaysAhead,
    required this.meetingStartHour,
    required this.meetingEndHour,
    required this.meetingStepMinutes,
    required this.contactVisibleDaysAfterCompletion,
  });

  final int noteMin;
  final int noteMax;
  final int lendMaxDays;
  final int maxPendingSent;
  final int meetingMaxDaysAhead;
  final int meetingStartHour;
  final int meetingEndHour;
  final int meetingStepMinutes;
  final int contactVisibleDaysAfterCompletion;

  static const ExchangeLimits fallback = ExchangeLimits(
    noteMin: 10,
    noteMax: 500,
    lendMaxDays: 120,
    maxPendingSent: 20,
    meetingMaxDaysAhead: 60,
    meetingStartHour: 8,
    meetingEndHour: 20,
    meetingStepMinutes: 15,
    contactVisibleDaysAfterCompletion: 7,
  );

  factory ExchangeLimits.fromJson(Map<String, dynamic> json) {
    final note = json['note'] as Map<String, dynamic>? ?? const {};
    final meeting = json['meeting'] as Map<String, dynamic>? ?? const {};
    return ExchangeLimits(
      noteMin: (note['min'] as num?)?.toInt() ?? fallback.noteMin,
      noteMax: (note['max'] as num?)?.toInt() ?? fallback.noteMax,
      lendMaxDays:
          (json['lendMaxDays'] as num?)?.toInt() ?? fallback.lendMaxDays,
      maxPendingSent:
          (json['maxPendingSent'] as num?)?.toInt() ?? fallback.maxPendingSent,
      meetingMaxDaysAhead: (meeting['maxDaysAhead'] as num?)?.toInt() ??
          fallback.meetingMaxDaysAhead,
      meetingStartHour: (meeting['startHour'] as num?)?.toInt() ??
          fallback.meetingStartHour,
      meetingEndHour:
          (meeting['endHour'] as num?)?.toInt() ?? fallback.meetingEndHour,
      meetingStepMinutes: (meeting['stepMinutes'] as num?)?.toInt() ??
          fallback.meetingStepMinutes,
      contactVisibleDaysAfterCompletion:
          (json['contactVisibleDaysAfterCompletion'] as num?)?.toInt() ??
              fallback.contactVisibleDaysAfterCompletion,
    );
  }
}

class ExchangeOptionsBundle {
  const ExchangeOptionsBundle({
    required this.statuses,
    required this.declineReasons,
    required this.cancelReasons,
    required this.meetingFormats,
    required this.campusSpots,
    required this.limits,
    this.fromLiveApi = false,
  });

  final List<LabelledOption> statuses;
  final List<LabelledOption> declineReasons;
  final List<LabelledOption> cancelReasons;
  final List<MeetingFormatOption> meetingFormats;
  final List<CampusSpotOption> campusSpots;
  final ExchangeLimits limits;
  final bool fromLiveApi;

  String statusLabel(String status) {
    for (final s in statuses) {
      if (s.value == status) return s.label;
    }
    return status;
  }

  String reasonLabel(String? reason) {
    if (reason == null || reason.isEmpty) return '';
    for (final r in [...declineReasons, ...cancelReasons]) {
      if (r.value == reason) return r.label;
    }
    return reason;
  }

  String meetingFormatLabel(String format) {
    for (final f in meetingFormats) {
      if (f.value == format) return f.label;
    }
    return format;
  }

  static const List<CampusSpotOption> defaultCampusSpots = [
    CampusSpotOption(
      id: 'library-entrance',
      name: 'Central Library entrance',
      description: 'Main steps outside the library',
    ),
    CampusSpotOption(
      id: 'main-cafeteria',
      name: 'Main Cafeteria',
      description: 'Seating area near the counter',
    ),
    CampusSpotOption(
      id: 'cs-block-lobby',
      name: 'CS Block ground lobby',
      description: 'Ground floor notice board area',
    ),
    CampusSpotOption(
      id: 'admin-lawn',
      name: 'Admin Block lawn',
      description: 'Benches facing the main walkway',
    ),
    CampusSpotOption(
      id: 'main-gate',
      name: 'Main Gate waiting area',
      description: 'Inside the security desk entrance',
    ),
  ];

  static const ExchangeOptionsBundle fallback = ExchangeOptionsBundle(
    statuses: [
      LabelledOption(value: 'pending', label: 'Pending'),
      LabelledOption(value: 'accepted', label: 'Accepted'),
      LabelledOption(value: 'in_progress', label: 'In progress'),
      LabelledOption(value: 'completed', label: 'Completed'),
      LabelledOption(value: 'rejected', label: 'Declined'),
      LabelledOption(value: 'cancelled', label: 'Cancelled'),
    ],
    declineReasons: [
      LabelledOption(value: 'already_promised', label: 'Already promised to someone else'),
      LabelledOption(value: 'timing_conflict', label: 'Timing doesn’t work for me'),
      LabelledOption(value: 'not_available', label: 'No longer available'),
      LabelledOption(value: 'different_swap', label: 'Looking for a different swap'),
      LabelledOption(value: 'other', label: 'Other'),
    ],
    cancelReasons: [
      LabelledOption(value: 'plans_changed', label: 'Plans changed'),
      LabelledOption(value: 'no_longer_needed', label: 'No longer needed'),
      LabelledOption(value: 'could_not_meet', label: 'Couldn’t agree on a time'),
      LabelledOption(value: 'other', label: 'Other'),
    ],
    meetingFormats: [
      MeetingFormatOption(
        value: 'in_person',
        label: 'In person',
        description: 'At one of the campus meeting places',
      ),
      MeetingFormatOption(
        value: 'online_arranged',
        label: 'Online, arranged between you',
        description: 'You arrange the call yourselves. No links are stored.',
      ),
    ],
    campusSpots: defaultCampusSpots,
    limits: ExchangeLimits.fallback,
  );
}
