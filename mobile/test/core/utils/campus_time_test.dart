import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/utils/campus_time.dart';

void main() {
  test('converts UTC instants to PKT (UTC+5) including midnight rollover', () {
    final instant = DateTime.utc(2026, 11, 12, 20, 30);
    expect(campusDateOf(instant), '2026-11-13');
    expect(campusClockOf(instant), '01:30');
  });

  test('adds days cleanly across month and year boundaries', () {
    expect(addDays('2026-11-30', 2), '2026-12-02');
    expect(addDays('2026-12-31', 1), '2027-01-01');
  });

  test('builds ISO date-time with +05:00 offset', () {
    expect(
      campusDateTime('2026-11-12', '14:30'),
      '2026-11-12T14:30:00+05:00',
    );
  });

  test('formats dates and omits current year', () {
    final now = DateTime.utc(2026, 11, 10);
    expect(formatCampusDate('2026-11-18', now: now), 'Wed 18 Nov');
    expect(formatCampusDate('2027-01-05', now: now), 'Tue 5 Jan 2027');
    expect(formatCampusDateLong('2026-11-18'), 'Wednesday 18 November 2026');
  });

  test('generates inclusive quarter-hour clock steps', () {
    expect(
      clockSteps('08:00', '09:00', 15),
      ['08:00', '08:15', '08:30', '08:45', '09:00'],
    );
  });

  test('formats relativeDay labels in campus time', () {
    final now = DateTime.utc(2026, 11, 12, 10, 0);
    expect(relativeDay(DateTime.utc(2026, 11, 12, 4, 0), now: now), 'Today');
    expect(
      relativeDay(DateTime.utc(2026, 11, 11, 10, 0), now: now),
      'Yesterday',
    );
    expect(relativeDay(DateTime.utc(2026, 11, 5, 10, 0), now: now), '5 Nov');
  });
}
