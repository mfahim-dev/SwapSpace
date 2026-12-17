import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/utils/availability_chips.dart';

const _days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const _parts = ['morning', 'afternoon', 'evening'];

final _allSlots = [
  for (final d in _days)
    for (final p in _parts)
      AvailabilitySlotOption(
        value: '${d}_$p',
        day: d,
        part: p,
        label: '$d $p',
      ),
];

void main() {
  test('toggles weekday morning chip on and off in canonical API order', () {
    final weekdayMorning = slotsForGroupAndPart(
      _allSlots,
      availabilityDayGroups.first,
      'morning',
    );
    expect(weekdayMorning, [
      'mon_morning',
      'tue_morning',
      'wed_morning',
      'thu_morning',
      'fri_morning',
    ]);

    final added = toggleAvailabilityChip(
      allSlots: _allSlots,
      current: const ['sat_evening'],
      chipSlots: weekdayMorning,
    );
    expect(added, [
      'mon_morning',
      'tue_morning',
      'wed_morning',
      'thu_morning',
      'fri_morning',
      'sat_evening',
    ]);

    final removed = toggleAvailabilityChip(
      allSlots: _allSlots,
      current: added,
      chipSlots: weekdayMorning,
    );
    expect(removed, ['sat_evening']);
  });

  test('detects single-day leftover slots not covered by any chip', () {
    final leftover = uncoveredAvailabilitySlots(
      allSlots: _allSlots,
      parts: _parts,
      current: const [
        'sat_morning',
        'sun_morning',
        'tue_evening',
      ],
    );
    expect(leftover, ['tue_evening']);
  });
}
