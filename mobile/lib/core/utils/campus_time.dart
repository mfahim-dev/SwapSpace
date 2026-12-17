// Campus date & time helpers (port of `web/src/lib/campusTime.ts`).
//
// Calendar dates are plain `YYYY-MM-DD` strings so they never drift across time
// zones. Default campus offset is Pakistan Standard Time (Asia/Karachi, UTC+5,
// no DST), and callers can pass another offset if multi-campus support lands.

const Duration defaultCampusOffset = Duration(hours: 5);

const List<String> _shortWeekdays = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

const List<String> _longWeekdays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const List<String> _shortMonths = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const List<String> _longMonths = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

String _twoDigits(int value) => value.toString().padLeft(2, '0');

DateTime _inCampusZone(DateTime moment, Duration offset) {
  return moment.toUtc().add(offset);
}

DateTime _parseIsoDate(String isoDate) {
  final parts = isoDate.split('-');
  return DateTime.utc(
    int.parse(parts[0]),
    int.parse(parts[1]),
    int.parse(parts[2]),
    12,
  );
}

/// Formats an ISO-8601 timestamp or [DateTime] as `YYYY-MM-DD` in campus time.
String campusDateOf(
  DateTime moment, {
  Duration offset = defaultCampusOffset,
}) {
  final shifted = _inCampusZone(moment, offset);
  return '${shifted.year}-${_twoDigits(shifted.month)}-${_twoDigits(shifted.day)}';
}

/// Campus "today" as `YYYY-MM-DD`.
String campusToday({
  DateTime? now,
  Duration offset = defaultCampusOffset,
}) {
  return campusDateOf(now ?? DateTime.now(), offset: offset);
}

/// 24-hour clock `HH:MM` in campus time (e.g. `08:05`, `14:30`).
String campusClockOf(
  DateTime moment, {
  Duration offset = defaultCampusOffset,
}) {
  final shifted = _inCampusZone(moment, offset);
  return '${_twoDigits(shifted.hour)}:${_twoDigits(shifted.minute)}';
}

/// Pure calendar arithmetic: `"2026-11-30"` + 2 -> `"2026-12-02"`.
String addDays(String isoDate, int days) {
  final shifted = _parseIsoDate(isoDate).add(Duration(days: days));
  return '${shifted.year}-${_twoDigits(shifted.month)}-${_twoDigits(shifted.day)}';
}

/// Formats a UTC offset duration as `+05:00` or `-07:00`.
String formatUtcOffset(Duration offset) {
  final sign = offset.isNegative ? '-' : '+';
  final absMinutes = offset.inMinutes.abs();
  final hours = absMinutes ~/ 60;
  final minutes = absMinutes % 60;
  return '$sign${_twoDigits(hours)}:${_twoDigits(minutes)}';
}

/// Combines a campus date (`YYYY-MM-DD`) and clock (`HH:MM`) into the ISO-8601
/// string the API expects (e.g. `2026-11-12T14:30:00+05:00`).
String campusDateTime(
  String isoDate,
  String clock, {
  Duration offset = defaultCampusOffset,
}) {
  return '${isoDate}T$clock:00${formatUtcOffset(offset)}';
}

/// `"Wed 12 Nov"` (adds the year only when it differs from [now]'s year).
String formatCampusDate(String isoDate, {DateTime? now}) {
  final date = _parseIsoDate(isoDate);
  final refYear = (now ?? DateTime.now()).toUtc().year;
  final base =
      '${_shortWeekdays[date.weekday - 1]} ${date.day} ${_shortMonths[date.month - 1]}';
  return date.year == refYear ? base : '$base ${date.year}';
}

/// `"Wednesday 12 November 2026"` for confirmations and screen readers.
String formatCampusDateLong(String isoDate) {
  final date = _parseIsoDate(isoDate);
  return '${_longWeekdays[date.weekday - 1]} ${date.day} ${_longMonths[date.month - 1]} ${date.year}';
}

/// `"Wed 12 Nov, 14:30"` in campus time.
String formatCampusMoment(
  DateTime moment, {
  DateTime? now,
  Duration offset = defaultCampusOffset,
}) {
  return '${formatCampusDate(campusDateOf(moment, offset: offset), now: now)}, '
      '${campusClockOf(moment, offset: offset)}';
}

/// Quarter-hour (or custom step) clocks between [from] and [to], inclusive.
List<String> clockSteps(String from, String to, int stepMinutes) {
  int toMinutes(String clock) {
    final parts = clock.split(':');
    return int.parse(parts[0]) * 60 + int.parse(parts[1]);
  }

  final steps = <String>[];
  for (var t = toMinutes(from); t <= toMinutes(to); t += stepMinutes) {
    steps.add('${_twoDigits(t ~/ 60)}:${_twoDigits(t % 60)}');
  }
  return steps;
}

/// Relative label for lists: `"Today"`, `"Yesterday"`, or `"12 Nov"`.
String relativeDay(
  DateTime moment, {
  DateTime? now,
  Duration offset = defaultCampusOffset,
}) {
  final day = campusDateOf(moment, offset: offset);
  final today = campusToday(now: now, offset: offset);
  if (day == today) return 'Today';
  if (day == addDays(today, -1)) return 'Yesterday';
  final date = _parseIsoDate(day);
  return '${date.day} ${_shortMonths[date.month - 1]}';
}
