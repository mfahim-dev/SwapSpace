// Maps the 6 simple availability chips (Weekdays / Weekends × Morning /
// Afternoon / Evening) onto the API's 21 weekly slots (`mon_morning` ..
// `sun_evening`), matching `web/src/components/listings/AvailabilityGrid.tsx`.
//
// The API stays unchanged; this is presentation grouping only.

final class AvailabilitySlotOption {
  const AvailabilitySlotOption({
    required this.value,
    required this.day,
    required this.part,
    required this.label,
  });

  final String value;
  final String day;
  final String part;
  final String label;
}

final class DayGroup {
  const DayGroup({
    required this.key,
    required this.label,
    required this.range,
    required this.days,
  });

  final String key;
  final String label;
  final String range;
  final List<String> days;
}

const List<DayGroup> availabilityDayGroups = [
  DayGroup(
    key: 'weekdays',
    label: 'Weekdays',
    range: 'Mon to Fri',
    days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  ),
  DayGroup(
    key: 'weekends',
    label: 'Weekends',
    range: 'Sat and Sun',
    days: ['sat', 'sun'],
  ),
];

/// Returns all slot values in [allSlots] belonging to [group] and [part].
List<String> slotsForGroupAndPart(
  List<AvailabilitySlotOption> allSlots,
  DayGroup group,
  String part,
) {
  return allSlots
      .where((s) => group.days.contains(s.day) && s.part == part)
      .map((s) => s.value)
      .toList(growable: false);
}

/// True when every slot represented by the chip is present in [selected].
bool isChipSelected(
  List<String> chipSlots,
  Set<String> selected,
) {
  return chipSlots.isNotEmpty && chipSlots.every(selected.contains);
}

/// Toggles all [chipSlots] on or off and returns the updated list in the API's
/// canonical [allSlots] order (never click order).
List<String> toggleAvailabilityChip({
  required List<AvailabilitySlotOption> allSlots,
  required List<String> current,
  required List<String> chipSlots,
}) {
  final next = current.toSet();
  final turnOff = isChipSelected(chipSlots, next);
  for (final slot in chipSlots) {
    if (turnOff) {
      next.remove(slot);
    } else {
      next.add(slot);
    }
  }
  return allSlots
      .map((s) => s.value)
      .where(next.contains)
      .toList(growable: false);
}

/// Single-day slots (e.g. an older `tue_morning`) that aren't covered by any
/// currently selected chip, so editing a post never silently drops them.
List<String> uncoveredAvailabilitySlots({
  required List<AvailabilitySlotOption> allSlots,
  required List<String> parts,
  required List<String> current,
}) {
  final selected = current.toSet();
  final covered = <String>{};
  for (final group in availabilityDayGroups) {
    for (final part in parts) {
      final chipSlots = slotsForGroupAndPart(allSlots, group, part);
      if (isChipSelected(chipSlots, selected)) {
        covered.addAll(chipSlots);
      }
    }
  }
  return current.where((s) => !covered.contains(s)).toList(growable: false);
}
