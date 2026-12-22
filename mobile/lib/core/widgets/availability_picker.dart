import 'package:material_ui/material_ui.dart';

import '../../features/meta/listing_meta_model.dart';
import '../theme/swap_colors.dart';
import '../utils/availability_chips.dart';

/// Simple Weekdays / Weekends × Morning / Afternoon / Evening chip picker
/// backed by the API's 21 weekly slots (matches web's `AvailabilityGrid.tsx`).
class AvailabilityPicker extends StatelessWidget {
  const AvailabilityPicker({
    super.key,
    required this.meta,
    required this.selected,
    required this.onChanged,
  });

  final ListingMetaBundle meta;
  final List<String> selected;
  final ValueChanged<List<String>> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final selectedSet = selected.toSet();
    final isFlexible = selected.isEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final group in availabilityDayGroups) ...[
          Text(
            '${group.label} (${group.range})',
            style: textTheme.bodySmall?.copyWith(
              fontWeight: FontWeight.w600,
              color: c.text,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final part in meta.availabilityParts)
                Builder(
                  builder: (context) {
                    final chipSlots = slotsForGroupAndPart(
                      meta.availability,
                      group,
                      part.value,
                    );
                    final on = isChipSelected(chipSlots, selectedSet);
                    final caption = part.description.isNotEmpty
                        ? '${part.label} (${part.description})'
                        : part.label;
                    return FilterChip(
                      label: Text(caption),
                      selected: on,
                      onSelected: (_) {
                        onChanged(
                          toggleAvailabilityChip(
                            allSlots: meta.availability,
                            current: selected,
                            chipSlots: chipSlots,
                          ),
                        );
                      },
                      selectedColor: c.brand,
                      backgroundColor: c.surface,
                      checkmarkColor: c.onBrand,
                      labelStyle: textTheme.labelMedium?.copyWith(
                        color: on ? c.onBrand : c.text,
                      ),
                      shape: StadiumBorder(
                        side: BorderSide(
                          color: on ? c.brand : c.borderStrong,
                        ),
                      ),
                    );
                  },
                ),
            ],
          ),
          const SizedBox(height: 12),
        ],
        FilterChip(
          label: const Text('Flexible, any time'),
          selected: isFlexible,
          onSelected: (_) => onChanged(const []),
          selectedColor: c.primarySoft,
          backgroundColor: c.surface,
          checkmarkColor: c.primary,
          labelStyle: textTheme.labelMedium?.copyWith(
            color: isFlexible ? c.primary : c.text,
          ),
          shape: StadiumBorder(
            side: BorderSide(
              color: isFlexible ? c.primary : c.borderStrong,
            ),
          ),
        ),
      ],
    );
  }
}
