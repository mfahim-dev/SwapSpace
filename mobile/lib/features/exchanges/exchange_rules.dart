import '../../core/utils/campus_time.dart';
import 'exchange_model.dart';

/// Pure validation and formatting rules for SwapSpace exchanges, matching
/// `docs/exchange-flow.md` §3 and §8.

/// Normalizes a Pakistani mobile number to E.164 (`+923XXXXXXXXX`).
/// Accepts formats like `0312 3456789`, `0312-3456789`, `+92 312 3456789`,
/// or `923123456789`. Returns `null` if invalid.
String? normalizePakistanWhatsApp(String raw) {
  final stripped = raw.trim().replaceAll(RegExp(r'[\s\-().]'), '');
  if (stripped.isEmpty) return null;

  String digits;
  if (stripped.startsWith('+92')) {
    digits = stripped.substring(3);
  } else if (stripped.startsWith('0092')) {
    digits = stripped.substring(4);
  } else if (stripped.startsWith('92') && stripped.length == 12) {
    digits = stripped.substring(2);
  } else if (stripped.startsWith('0')) {
    digits = stripped.substring(1);
  } else {
    return null;
  }

  // Pakistani mobile numbers start with 3 and have 10 digits after country code.
  if (!RegExp(r'^3\d{9}$').hasMatch(digits)) return null;
  return '+92$digits';
}

/// Formats a normalized `+923XXXXXXXXX` number for display: `+92 312 3456789`.
String formatWhatsAppDisplay(String e164) {
  final clean = e164.trim();
  if (clean.length == 13 && clean.startsWith('+92')) {
    return '+92 ${clean.substring(3, 6)} ${clean.substring(6)}';
  }
  return clean;
}

/// Builds a `wa.me` link from a normalized `+923XXXXXXXXX` number.
String whatsAppUrl(String e164) {
  final digits = e164.replaceAll(RegExp(r'\D'), '');
  return 'https://wa.me/$digits';
}

/// Normalizes an Instagram handle (strips leading `@` and whitespace).
/// Valid handles are 1–30 characters of letters, digits, `.` and `_`.
/// Returns `null` if invalid.
String? normalizeInstagramHandle(String raw) {
  var handle = raw.trim();
  if (handle.startsWith('@')) {
    handle = handle.substring(1).trim();
  }
  if (!RegExp(r'^[a-zA-Z0-9._]{1,30}$').hasMatch(handle)) return null;
  return handle;
}

/// Builds an Instagram profile URL from a normalized handle.
String instagramUrl(String handle) => 'https://instagram.com/$handle';

/// Validates a `lend` return date (`YYYY-MM-DD`, campus time).
/// Must be between tomorrow and [maxDays] ahead (inclusive).
/// Returns an error message or `null` if valid.
String? validateReturnDueOn(
  String? isoDate, {
  DateTime? now,
  int maxDays = 120,
}) {
  if (isoDate == null || isoDate.trim().isEmpty) {
    return 'Pick a return date for lending.';
  }
  final today = campusToday(now: now);
  final minDate = addDays(today, 1);
  final maxDate = addDays(today, maxDays);
  if (isoDate.compareTo(minDate) < 0) {
    return 'Return date must be at least tomorrow.';
  }
  if (isoDate.compareTo(maxDate) > 0) {
    return 'Return date can be at most $maxDays days ahead.';
  }
  return null;
}

/// Validates a proposed meeting date/time against campus rules:
/// - Must be in the future (and ≤ [maxDaysAhead] days ahead)
/// - In-person meetings must be between 08:00 and 20:45 campus time
/// - For `lend`, meeting must be before [returnDueOn]
String? validateMeetingMoment(
  DateTime? moment, {
  required String format,
  String? returnDueOn,
  DateTime? now,
  int maxDaysAhead = 60,
}) {
  if (format == MeetingFormat.onlineArranged && moment == null) {
    return null; // Time is optional for online_arranged
  }
  if (moment == null) {
    return 'Pick a date and time for the campus meeting.';
  }

  final refNow = (now ?? DateTime.now()).toUtc();
  final targetUtc = moment.toUtc();
  if (!targetUtc.isAfter(refNow)) {
    return 'Meeting time must be in the future.';
  }

  final maxUtc = refNow.add(Duration(days: maxDaysAhead));
  if (targetUtc.isAfter(maxUtc)) {
    return 'Meeting time must be within $maxDaysAhead days.';
  }

  if (format == MeetingFormat.inPerson) {
    final clock = campusClockOf(targetUtc);
    if (clock.compareTo('08:00') < 0 || clock.compareTo('20:45') > 0) {
      return 'In-person campus meetings must be between 08:00 and 20:45.';
    }
  }

  if (returnDueOn != null && returnDueOn.isNotEmpty) {
    final meetingDate = campusDateOf(targetUtc);
    if (meetingDate.compareTo(returnDueOn) >= 0) {
      return 'Meeting must be before the return date (${formatCampusDate(returnDueOn)}).';
    }
  }

  return null;
}

/// Returns true if shared contacts may still be shown for [exchange].
/// Open during `accepted` and `in_progress`, and for [visibleDaysAfterCompletion]
/// days after `completed`. Never open for `pending`, `rejected`, or `cancelled`.
bool isContactWindowOpen(
  ExchangeModel exchange, {
  DateTime? now,
  int visibleDaysAfterCompletion = 7,
}) {
  if (exchange.status == ExchangeStatus.accepted ||
      exchange.status == ExchangeStatus.inProgress) {
    return true;
  }
  if (exchange.status == ExchangeStatus.completed) {
    final ended = exchange.endedAt ?? exchange.updatedAt;
    final refNow = (now ?? DateTime.now()).toUtc();
    return refNow.difference(ended.toUtc()).inDays <
        visibleDaysAfterCompletion;
  }
  return false;
}
