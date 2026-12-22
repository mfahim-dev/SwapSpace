import '../../core/utils/availability_chips.dart';

/// Public metadata fetched from SwapSpace's Express REST API:
/// - `GET /api/v1/categories`
/// - `GET /api/v1/listing-options`
///
/// Driving forms and filters from these endpoints satisfies the MAD Web Service
/// requirement meaningfully while keeping Flutter a thin client.

final class CategoryOption {
  const CategoryOption({
    required this.id,
    required this.slug,
    required this.name,
    this.description,
  });

  factory CategoryOption.fromJson(Map<String, dynamic> json) {
    return CategoryOption(
      id: json['id'] as String? ?? json['slug'] as String? ?? '',
      slug: json['slug'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
    );
  }

  final String id;
  final String slug;
  final String name;
  final String? description;
}

final class LabelledOption {
  const LabelledOption({
    required this.value,
    required this.label,
    this.description = '',
  });

  factory LabelledOption.fromJson(Map<String, dynamic> json) {
    return LabelledOption(
      value: json['value'] as String? ?? '',
      label: json['label'] as String? ?? '',
      description: json['description'] as String? ?? '',
    );
  }

  final String value;
  final String label;
  final String description;
}

final class ListingTypeOption {
  const ListingTypeOption({
    required this.value,
    required this.label,
    required this.description,
    required this.allowedExchangeModes,
    required this.requiresCondition,
    required this.requiresRightsDeclaration,
  });

  factory ListingTypeOption.fromJson(Map<String, dynamic> json) {
    return ListingTypeOption(
      value: json['value'] as String? ?? '',
      label: json['label'] as String? ?? '',
      description: json['description'] as String? ?? '',
      allowedExchangeModes:
          (json['allowedExchangeModes'] as List<dynamic>? ?? const [])
              .whereType<String>()
              .toList(growable: false),
      requiresCondition: json['requiresCondition'] == true,
      requiresRightsDeclaration: json['requiresRightsDeclaration'] == true,
    );
  }

  final String value;
  final String label;
  final String description;
  final List<String> allowedExchangeModes;
  final bool requiresCondition;
  final bool requiresRightsDeclaration;
}

final class AvailabilityDayOption {
  const AvailabilityDayOption({
    required this.value,
    required this.label,
    required this.shortLabel,
  });

  factory AvailabilityDayOption.fromJson(Map<String, dynamic> json) {
    return AvailabilityDayOption(
      value: json['value'] as String? ?? '',
      label: json['label'] as String? ?? '',
      shortLabel: json['shortLabel'] as String? ?? '',
    );
  }

  final String value;
  final String label;
  final String shortLabel;
}

final class ListingLimits {
  const ListingLimits({
    this.titleMin = 3,
    this.titleMax = 100,
    this.descriptionMin = 10,
    this.descriptionMax = 1000,
  });

  factory ListingLimits.fromJson(Map<String, dynamic> json) {
    return ListingLimits(
      titleMin: (json['titleMin'] as num?)?.toInt() ?? 3,
      titleMax: (json['titleMax'] as num?)?.toInt() ?? 100,
      descriptionMin: (json['descriptionMin'] as num?)?.toInt() ?? 10,
      descriptionMax: (json['descriptionMax'] as num?)?.toInt() ?? 1000,
    );
  }

  final int titleMin;
  final int titleMax;
  final int descriptionMin;
  final int descriptionMax;
}

final class ListingMetaBundle {
  const ListingMetaBundle({
    required this.categories,
    required this.types,
    required this.exchangeModes,
    required this.conditions,
    required this.availability,
    required this.availabilityDays,
    required this.availabilityParts,
    required this.limits,
    required this.sorts,
    required this.fromLiveApi,
  });

  final List<CategoryOption> categories;
  final List<ListingTypeOption> types;
  final List<LabelledOption> exchangeModes;
  final List<LabelledOption> conditions;
  final List<AvailabilitySlotOption> availability;
  final List<AvailabilityDayOption> availabilityDays;
  final List<LabelledOption> availabilityParts;
  final ListingLimits limits;
  final List<LabelledOption> sorts;
  final bool fromLiveApi;

  ListingTypeOption? typeOption(String value) {
    for (final t in types) {
      if (t.value == value) return t;
    }
    return null;
  }

  String labelForType(String value) => typeOption(value)?.label ?? value;

  String labelForMode(String value) {
    for (final m in exchangeModes) {
      if (m.value == value) return m.label;
    }
    return value;
  }

  String labelForCondition(String? value) {
    if (value == null || value.isEmpty) return '';
    for (final c in conditions) {
      if (c.value == value) return c.label;
    }
    return value;
  }

  CategoryOption? categoryBySlug(String slug) {
    for (final c in categories) {
      if (c.slug == slug) return c;
    }
    return null;
  }

  /// Union of exchange modes permitted for any of the selected [typeValues].
  /// Returns all modes when [typeValues] is empty.
  List<LabelledOption> allowedModesForTypes(Iterable<String> typeValues) {
    final chosen = typeValues.toSet();
    if (chosen.isEmpty) return exchangeModes;
    final allowed = <String>{};
    for (final t in types) {
      if (chosen.contains(t.value)) {
        allowed.addAll(t.allowedExchangeModes);
      }
    }
    return exchangeModes
        .where((m) => allowed.contains(m.value))
        .toList(growable: false);
  }

  /// Plain-English per-day availability lines for detail screens.
  List<String> describeAvailability(List<String> slots) {
    if (slots.isEmpty) return const ['Flexible, any time'];
    final selected = slots.toSet();
    final lines = <String>[];
    for (final day in availabilityDays) {
      final parts = <String>[];
      for (final part in availabilityParts) {
        final key = '${day.value}_${part.value}';
        if (selected.contains(key)) {
          parts.add(part.label.toLowerCase());
        }
      }
      if (parts.isNotEmpty) {
        lines.add('${day.label}: ${parts.join(', ')}');
      }
    }
    return lines.isEmpty ? const ['Flexible, any time'] : lines;
  }

  static final ListingMetaBundle fallback = ListingMetaBundle(
    categories: const [
      CategoryOption(
        id: 'computer-science',
        slug: 'computer-science',
        name: 'Computer Science & Programming',
        description: 'Coding, algorithms, databases, web and mobile dev',
      ),
      CategoryOption(
        id: 'mathematics',
        slug: 'mathematics',
        name: 'Mathematics & Statistics',
        description: 'Calculus, linear algebra, probability, discrete math',
      ),
      CategoryOption(
        id: 'engineering',
        slug: 'engineering',
        name: 'Electrical & Electronics',
        description: 'Circuits, Arduino/lab kits, DLD, embedded systems',
      ),
      CategoryOption(
        id: 'physics',
        slug: 'physics',
        name: 'Physics & Chemistry',
        description: 'Applied physics, lab manuals, lab coats',
      ),
      CategoryOption(
        id: 'pharmacy-bio',
        slug: 'pharmacy-bio',
        name: 'Pharmacy & Biosciences',
        description: 'Lab gear, reference books, course notes',
      ),
      CategoryOption(
        id: 'management',
        slug: 'management',
        name: 'Management & Economics',
        description: 'Accounting, finance, marketing, business cases',
      ),
      CategoryOption(
        id: 'writing-english',
        slug: 'writing-english',
        name: 'English & Technical Writing',
        description: 'Reports, presentations, communication skills',
      ),
      CategoryOption(
        id: 'design-media',
        slug: 'design-media',
        name: 'Design & Media',
        description: 'UI/UX, Figma, graphic design, video editing',
      ),
      CategoryOption(
        id: 'general-other',
        slug: 'general-other',
        name: 'General & Other',
        description: 'Calculators, stationery, general study gear',
      ),
    ],
    types: const [
      ListingTypeOption(
        value: 'physical_resource',
        label: 'Physical item',
        description: 'Books, lab kits, drawing tools',
        allowedExchangeModes: ['swap', 'lend', 'give_away'],
        requiresCondition: true,
        requiresRightsDeclaration: false,
      ),
      ListingTypeOption(
        value: 'digital_resource',
        label: 'Digital notes',
        description: 'Your own study notes, cheatsheets, starter code',
        allowedExchangeModes: ['swap', 'give_away'],
        requiresCondition: false,
        requiresRightsDeclaration: true,
      ),
      ListingTypeOption(
        value: 'skill',
        label: 'Skill or help',
        description: 'Tutoring, debugging, design feedback',
        allowedExchangeModes: ['skill_exchange', 'free_help'],
        requiresCondition: false,
        requiresRightsDeclaration: false,
      ),
    ],
    exchangeModes: const [
      LabelledOption(
        value: 'swap',
        label: 'Swap',
        description: 'Trade for another item or resource',
      ),
      LabelledOption(
        value: 'lend',
        label: 'Lend',
        description: 'Borrow and return by an agreed campus date',
      ),
      LabelledOption(
        value: 'give_away',
        label: 'Give away',
        description: 'Pass it on for free — nothing needed back',
      ),
      LabelledOption(
        value: 'skill_exchange',
        label: 'Skill exchange',
        description: 'Help each other learn a skill',
      ),
      LabelledOption(
        value: 'free_help',
        label: 'Free help',
        description: 'Happy to help out a classmate for free',
      ),
    ],
    conditions: const [
      LabelledOption(value: 'new', label: 'Like new'),
      LabelledOption(value: 'good', label: 'Good'),
      LabelledOption(value: 'fair', label: 'Used / fair'),
    ],
    availability: _buildFallbackSlots(),
    availabilityDays: const [
      AvailabilityDayOption(value: 'mon', label: 'Monday', shortLabel: 'Mon'),
      AvailabilityDayOption(value: 'tue', label: 'Tuesday', shortLabel: 'Tue'),
      AvailabilityDayOption(value: 'wed', label: 'Wednesday', shortLabel: 'Wed'),
      AvailabilityDayOption(value: 'thu', label: 'Thursday', shortLabel: 'Thu'),
      AvailabilityDayOption(value: 'fri', label: 'Friday', shortLabel: 'Fri'),
      AvailabilityDayOption(value: 'sat', label: 'Saturday', shortLabel: 'Sat'),
      AvailabilityDayOption(value: 'sun', label: 'Sunday', shortLabel: 'Sun'),
    ],
    availabilityParts: const [
      LabelledOption(value: 'morning', label: 'Morning', description: '8–12'),
      LabelledOption(
        value: 'afternoon',
        label: 'Afternoon',
        description: '12–17',
      ),
      LabelledOption(value: 'evening', label: 'Evening', description: '17–21'),
    ],
    limits: const ListingLimits(),
    sorts: const [
      LabelledOption(value: 'newest', label: 'Newest'),
      LabelledOption(value: 'oldest', label: 'Oldest'),
      LabelledOption(value: 'title', label: 'A to Z'),
    ],
    fromLiveApi: false,
  );

  static List<AvailabilitySlotOption> _buildFallbackSlots() {
    const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const parts = ['morning', 'afternoon', 'evening'];
    return [
      for (final d in days)
        for (final p in parts)
          AvailabilitySlotOption(
            value: '${d}_$p',
            day: d,
            part: p,
            label: '$d $p',
          ),
    ];
  }
}
