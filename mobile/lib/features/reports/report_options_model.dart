abstract final class ReportTargetType {
  static const String listing = 'listing';
  static const String need = 'need';
  static const String user = 'user';
}

final class ReportReasonOption {
  const ReportReasonOption({
    required this.code,
    required this.label,
    required this.detailsRequired,
  });

  final String code;
  final String label;
  final bool detailsRequired;

  factory ReportReasonOption.fromJson(Map<String, dynamic> json) {
    return ReportReasonOption(
      code: json['code'] as String? ?? '',
      label: json['label'] as String? ?? '',
      detailsRequired: json['detailsRequired'] == true,
    );
  }
}

final class ReportLimits {
  const ReportLimits({
    required this.detailsMin,
    required this.detailsMax,
    required this.perUserPer24h,
  });

  final int detailsMin;
  final int detailsMax;
  final int perUserPer24h;

  static const ReportLimits fallback = ReportLimits(
    detailsMin: 10,
    detailsMax: 500,
    perUserPer24h: 10,
  );

  factory ReportLimits.fromJson(Map<String, dynamic> json) {
    return ReportLimits(
      detailsMin: (json['detailsMin'] as num?)?.toInt() ?? fallback.detailsMin,
      detailsMax: (json['detailsMax'] as num?)?.toInt() ?? fallback.detailsMax,
      perUserPer24h:
          (json['perUserPer24h'] as num?)?.toInt() ?? fallback.perUserPer24h,
    );
  }
}

final class ReportOptionsBundle {
  const ReportOptionsBundle({
    required this.reasonsByTarget,
    required this.limits,
    this.fromLiveApi = false,
  });

  final Map<String, List<ReportReasonOption>> reasonsByTarget;
  final ReportLimits limits;
  final bool fromLiveApi;

  List<ReportReasonOption> reasonsFor(String targetType) {
    return reasonsByTarget[targetType] ??
        fallback.reasonsByTarget[targetType] ??
        const [];
  }

  static const List<ReportReasonOption> _postReasons = [
    ReportReasonOption(
      code: 'spam_scam',
      label: 'Spam or scam',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'inappropriate',
      label: 'Inappropriate or offensive',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'pirated',
      label: 'Pirated or copyrighted material',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'fake_misleading',
      label: 'Fake or misleading',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'money',
      label: 'Asking for money',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'other',
      label: 'Other',
      detailsRequired: true,
    ),
  ];

  static const List<ReportReasonOption> _userReasons = [
    ReportReasonOption(
      code: 'spam_scam',
      label: 'Spam or scam',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'inappropriate',
      label: 'Inappropriate or offensive',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'fake_misleading',
      label: 'Fake or misleading',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'money',
      label: 'Asking for money',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'harassment',
      label: 'Harassment or misuse of contact details',
      detailsRequired: false,
    ),
    ReportReasonOption(
      code: 'other',
      label: 'Other',
      detailsRequired: true,
    ),
  ];

  static const ReportOptionsBundle fallback = ReportOptionsBundle(
    reasonsByTarget: {
      ReportTargetType.listing: _postReasons,
      ReportTargetType.need: _postReasons,
      ReportTargetType.user: _userReasons,
    },
    limits: ReportLimits.fallback,
  );
}
