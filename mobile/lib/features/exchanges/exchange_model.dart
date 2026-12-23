import 'package:cloud_firestore/cloud_firestore.dart';

import 'exchange_rules.dart';

abstract final class ExchangeStatus {
  static const String pending = 'pending';
  static const String accepted = 'accepted';
  static const String inProgress = 'in_progress';
  static const String completed = 'completed';
  static const String rejected = 'rejected';
  static const String cancelled = 'cancelled';

  static const Set<String> openStatuses = {pending, accepted, inProgress};
  static const Set<String> terminalStatuses = {completed, rejected, cancelled};
}

abstract final class MeetingFormat {
  static const String inPerson = 'in_person';
  static const String onlineArranged = 'online_arranged';
}

DateTime _parseTimestamp(dynamic value, {DateTime? fallback}) {
  if (value is Timestamp) return value.toDate().toUtc();
  if (value is DateTime) return value.toUtc();
  if (value is String) {
    final parsed = DateTime.tryParse(value);
    if (parsed != null) return parsed.toUtc();
  }
  return (fallback ?? DateTime.now()).toUtc();
}

DateTime? _parseOptionalTimestamp(dynamic value) {
  if (value == null) return null;
  if (value is Timestamp) return value.toDate().toUtc();
  if (value is DateTime) return value.toUtc();
  if (value is String) return DateTime.tryParse(value)?.toUtc();
  return null;
}

class ExchangeEvent {
  const ExchangeEvent({
    required this.type,
    required this.actorId,
    required this.actorName,
    required this.at,
    this.detail,
  });

  final String type;
  final String actorId;
  final String actorName;
  final DateTime at;
  final String? detail;

  factory ExchangeEvent.fromMap(Map<String, dynamic> map) {
    return ExchangeEvent(
      type: map['type'] as String? ?? 'updated',
      actorId: map['actorId'] as String? ?? '',
      actorName: map['actorName'] as String? ?? 'Student',
      at: _parseTimestamp(map['at']),
      detail: map['detail'] as String?,
    );
  }

  Map<String, dynamic> toMap() => {
    'type': type,
    'actorId': actorId,
    'actorName': actorName,
    'at': Timestamp.fromDate(at.toUtc()),
    if (detail != null && detail!.isNotEmpty) 'detail': detail,
  };
}

class MeetingPlan {
  const MeetingPlan({
    required this.format,
    required this.proposedById,
    required this.proposedByName,
    required this.proposedAt,
    this.spotId,
    this.spotName,
    this.meetingAt,
    this.confirmedById,
    this.confirmedAt,
  });

  final String format; // 'in_person' | 'online_arranged'
  final String? spotId;
  final String? spotName;
  final DateTime? meetingAt;
  final String proposedById;
  final String proposedByName;
  final DateTime proposedAt;
  final String? confirmedById;
  final DateTime? confirmedAt;

  bool get isConfirmed => confirmedAt != null;
  bool get isInPerson => format == MeetingFormat.inPerson;

  factory MeetingPlan.fromMap(Map<String, dynamic> map) {
    return MeetingPlan(
      format: map['format'] as String? ?? MeetingFormat.inPerson,
      spotId: map['spotId'] as String?,
      spotName: map['spotName'] as String?,
      meetingAt: _parseOptionalTimestamp(map['meetingAt']),
      proposedById: map['proposedById'] as String? ?? '',
      proposedByName: map['proposedByName'] as String? ?? 'Student',
      proposedAt: _parseTimestamp(map['proposedAt']),
      confirmedById: map['confirmedById'] as String?,
      confirmedAt: _parseOptionalTimestamp(map['confirmedAt']),
    );
  }

  Map<String, dynamic> toMap() => {
    'format': format,
    'spotId': spotId,
    'spotName': spotName,
    'meetingAt': meetingAt != null
        ? Timestamp.fromDate(meetingAt!.toUtc())
        : null,
    'proposedById': proposedById,
    'proposedByName': proposedByName,
    'proposedAt': Timestamp.fromDate(proposedAt.toUtc()),
    'confirmedById': confirmedById,
    'confirmedAt': confirmedAt != null
        ? Timestamp.fromDate(confirmedAt!.toUtc())
        : null,
  };
}

class ContactShare {
  const ContactShare({
    this.whatsappE164,
    this.instagramHandle,
    this.shareUniEmail = false,
    this.uniEmail,
    required this.sharedAt,
  });

  final String? whatsappE164;
  final String? instagramHandle;
  final bool shareUniEmail;
  final String? uniEmail;
  final DateTime sharedAt;

  bool get hasAnyChannel =>
      (whatsappE164 != null && whatsappE164!.isNotEmpty) ||
      (instagramHandle != null && instagramHandle!.isNotEmpty) ||
      (shareUniEmail && uniEmail != null && uniEmail!.isNotEmpty);

  factory ContactShare.fromMap(Map<String, dynamic> map) {
    return ContactShare(
      whatsappE164: map['whatsappE164'] as String?,
      instagramHandle: map['instagramHandle'] as String?,
      shareUniEmail: map['shareUniEmail'] as bool? ?? false,
      uniEmail: map['uniEmail'] as String?,
      sharedAt: _parseTimestamp(map['sharedAt']),
    );
  }

  Map<String, dynamic> toMap() => {
    'whatsappE164': whatsappE164,
    'instagramHandle': instagramHandle,
    'shareUniEmail': shareUniEmail,
    'uniEmail': shareUniEmail ? uniEmail : null,
    'sharedAt': Timestamp.fromDate(sharedAt.toUtc()),
  };
}

class ExchangeModel {
  const ExchangeModel({
    required this.id,
    required this.listingId,
    required this.listingTitle,
    required this.listingType,
    required this.listingCategorySlug,
    required this.listingCategoryName,
    required this.requesterId,
    required this.requesterName,
    required this.ownerId,
    required this.ownerName,
    required this.participants,
    required this.mode,
    required this.note,
    required this.status,
    required this.createdAt,
    required this.updatedAt,
    this.offeredListingId,
    this.offeredListingTitle,
    this.returnDueOn,
    this.declineReason,
    this.cancelReason,
    this.meeting,
    this.requesterContact,
    this.ownerContact,
    this.requesterConfirmedAt,
    this.ownerConfirmedAt,
    this.acceptedAt,
    this.endedAt,
    this.events = const [],
  });

  final String id;
  final String listingId;
  final String listingTitle;
  final String listingType; // 'item' | 'skill'
  final String listingCategorySlug;
  final String listingCategoryName;
  final String requesterId;
  final String requesterName;
  final String ownerId;
  final String ownerName;
  final List<String> participants;
  final String mode; // 'swap' | 'lend' | 'give_away' | 'skill_exchange'
  final String note;
  final String status;
  final String? offeredListingId;
  final String? offeredListingTitle;
  final String? returnDueOn; // YYYY-MM-DD (lend only)
  final String? declineReason;
  final String? cancelReason;
  final MeetingPlan? meeting;
  final ContactShare? requesterContact;
  final ContactShare? ownerContact;
  final DateTime? requesterConfirmedAt;
  final DateTime? ownerConfirmedAt;
  final DateTime? acceptedAt;
  final DateTime? endedAt;
  final List<ExchangeEvent> events;
  final DateTime createdAt;
  final DateTime updatedAt;

  bool get isOpen => ExchangeStatus.openStatuses.contains(status);
  bool get isTerminal => ExchangeStatus.terminalStatuses.contains(status);
  bool get isGiveAway => mode == 'give_away';
  bool get isSkill => listingType == 'skill';

  bool isOwner(String uid) => uid == ownerId;
  bool isRequester(String uid) => uid == requesterId;

  String otherNameFor(String uid) => isOwner(uid) ? requesterName : ownerName;
  String otherUidFor(String uid) => isOwner(uid) ? requesterId : ownerId;

  ContactShare? myContact(String uid) =>
      isOwner(uid) ? ownerContact : requesterContact;

  ContactShare? otherContact(String uid) =>
      isOwner(uid) ? requesterContact : ownerContact;

  bool get bothSharedContacts =>
      (requesterContact?.hasAnyChannel ?? false) &&
      (ownerContact?.hasAnyChannel ?? false);

  /// Mutual reveal: you see the other person's contact only after both shared
  /// and while the contact window is still open.
  bool canSeeOtherContact(String uid, {DateTime? now}) {
    if (!bothSharedContacts) return false;
    return isContactWindowOpen(this, now: now);
  }

  bool canAccept(String uid) =>
      status == ExchangeStatus.pending && isOwner(uid);

  bool canDecline(String uid) =>
      status == ExchangeStatus.pending && isOwner(uid);

  bool canWithdraw(String uid) =>
      status == ExchangeStatus.pending && isRequester(uid);

  bool canCancel(String uid) => status == ExchangeStatus.accepted;

  bool canProposeMeeting(String uid) => status == ExchangeStatus.accepted;

  bool canConfirmMeeting(String uid) {
    final m = meeting;
    if (status != ExchangeStatus.accepted || m == null) return false;
    return !m.isConfirmed && m.proposedById != uid;
  }

  bool canShareContact(String uid) =>
      status == ExchangeStatus.accepted || status == ExchangeStatus.inProgress;

  bool canMarkInProgress(String uid) => status == ExchangeStatus.accepted;

  bool hasViewerConfirmedCompletion(String uid) =>
      isOwner(uid) ? ownerConfirmedAt != null : requesterConfirmedAt != null;

  bool canConfirmCompletion(String uid) {
    if (status != ExchangeStatus.inProgress) return false;
    if (isGiveAway && !isRequester(uid)) return false;
    return !hasViewerConfirmedCompletion(uid);
  }

  /// True when the current viewer has a clear next action to take.
  bool needsViewerAction(String uid) {
    if (canAccept(uid)) return true;
    if (canConfirmMeeting(uid)) return true;
    if (canConfirmCompletion(uid)) return true;
    return false;
  }

  factory ExchangeModel.fromMap(String id, Map<String, dynamic> map) {
    final rawEvents = map['events'] as List<dynamic>? ?? const [];
    final rawMeeting = map['meeting'];
    final rawReqContact = map['requesterContact'];
    final rawOwnerContact = map['ownerContact'];
    final rawParticipants = map['participants'] as List<dynamic>? ?? const [];

    return ExchangeModel(
      id: id,
      listingId: map['listingId'] as String? ?? '',
      listingTitle: map['listingTitle'] as String? ?? 'Listing',
      listingType: map['listingType'] as String? ?? 'item',
      listingCategorySlug: map['listingCategorySlug'] as String? ?? 'other',
      listingCategoryName: map['listingCategoryName'] as String? ?? 'Other',
      requesterId: map['requesterId'] as String? ?? '',
      requesterName: map['requesterName'] as String? ?? 'Student',
      ownerId: map['ownerId'] as String? ?? '',
      ownerName: map['ownerName'] as String? ?? 'Student',
      participants: rawParticipants.map((e) => e.toString()).toList(),
      mode: map['mode'] as String? ?? 'swap',
      note: map['note'] as String? ?? '',
      status: map['status'] as String? ?? ExchangeStatus.pending,
      offeredListingId: map['offeredListingId'] as String?,
      offeredListingTitle: map['offeredListingTitle'] as String?,
      returnDueOn: map['returnDueOn'] as String?,
      declineReason: map['declineReason'] as String?,
      cancelReason: map['cancelReason'] as String?,
      meeting: rawMeeting is Map<String, dynamic>
          ? MeetingPlan.fromMap(rawMeeting)
          : null,
      requesterContact: rawReqContact is Map<String, dynamic>
          ? ContactShare.fromMap(rawReqContact)
          : null,
      ownerContact: rawOwnerContact is Map<String, dynamic>
          ? ContactShare.fromMap(rawOwnerContact)
          : null,
      requesterConfirmedAt: _parseOptionalTimestamp(
        map['requesterConfirmedAt'],
      ),
      ownerConfirmedAt: _parseOptionalTimestamp(map['ownerConfirmedAt']),
      acceptedAt: _parseOptionalTimestamp(map['acceptedAt']),
      endedAt: _parseOptionalTimestamp(map['endedAt']),
      events: rawEvents
          .whereType<Map<String, dynamic>>()
          .map(ExchangeEvent.fromMap)
          .toList(growable: false),
      createdAt: _parseTimestamp(map['createdAt']),
      updatedAt: _parseTimestamp(map['updatedAt']),
    );
  }

  Map<String, dynamic> toCreateMap() => {
    'listingId': listingId,
    'listingTitle': listingTitle,
    'listingType': listingType,
    'listingCategorySlug': listingCategorySlug,
    'listingCategoryName': listingCategoryName,
    'requesterId': requesterId,
    'requesterName': requesterName,
    'ownerId': ownerId,
    'ownerName': ownerName,
    'participants': [requesterId, ownerId],
    'mode': mode,
    'note': note.trim(),
    'status': ExchangeStatus.pending,
    'offeredListingId': offeredListingId,
    'offeredListingTitle': offeredListingTitle,
    'returnDueOn': returnDueOn,
    'declineReason': null,
    'cancelReason': null,
    'meeting': null,
    'requesterContact': null,
    'ownerContact': null,
    'requesterConfirmedAt': null,
    'ownerConfirmedAt': null,
    'acceptedAt': null,
    'endedAt': null,
    'events': events.map((e) => e.toMap()).toList(growable: false),
  };
}
