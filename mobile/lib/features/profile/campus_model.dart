/// Campus and profile metadata fetched from SwapSpace's live Express REST API
/// (`GET /api/v1/campuses` and `GET /api/v1/profile-options`).
final class CampusOption {
  const CampusOption({
    required this.id,
    required this.slug,
    required this.name,
    this.description,
  });

  factory CampusOption.fromJson(Map<String, dynamic> json) {
    return CampusOption(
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

final class LabelOption {
  const LabelOption({
    required this.value,
    required this.label,
  });

  factory LabelOption.fromJson(Map<String, dynamic> json) {
    return LabelOption(
      value: json['value'] as String? ?? '',
      label: json['label'] as String? ?? '',
    );
  }

  final String value;
  final String label;
}

final class ProfileMetaBundle {
  const ProfileMetaBundle({
    required this.campuses,
    required this.semesters,
    required this.languages,
    required this.fromLiveApi,
  });

  final List<CampusOption> campuses;
  final List<LabelOption> semesters;
  final List<LabelOption> languages;
  final bool fromLiveApi;

  String? semesterLabel(String? value) {
    if (value == null || value.isEmpty) return null;
    for (final s in semesters) {
      if (s.value == value) return s.label;
    }
    return value;
  }

  String languageLabel(String value) {
    for (final l in languages) {
      if (l.value == value) return l.label;
    }
    return value;
  }

  static const fallback = ProfileMetaBundle(
    campuses: [
      CampusOption(
        id: 'main',
        slug: 'main',
        name: 'Main campus',
        description: 'COMSATS Abbottabad main campus',
      ),
      CampusOption(
        id: 'dhamtour',
        slug: 'dhamtour',
        name: 'Dhamtour',
        description: 'Dhamtour campus',
      ),
    ],
    semesters: [
      LabelOption(value: '1', label: 'Semester 1'),
      LabelOption(value: '2', label: 'Semester 2'),
      LabelOption(value: '3', label: 'Semester 3'),
      LabelOption(value: '4', label: 'Semester 4'),
      LabelOption(value: '5', label: 'Semester 5'),
      LabelOption(value: '6', label: 'Semester 6'),
      LabelOption(value: '7', label: 'Semester 7'),
      LabelOption(value: '8', label: 'Semester 8'),
      LabelOption(value: 'graduated', label: 'Graduated'),
    ],
    languages: [
      LabelOption(value: 'english', label: 'English'),
      LabelOption(value: 'urdu', label: 'Urdu'),
      LabelOption(value: 'hindko', label: 'Hindko'),
      LabelOption(value: 'pashto', label: 'Pashto'),
      LabelOption(value: 'punjabi', label: 'Punjabi'),
      LabelOption(value: 'saraiki', label: 'Saraiki'),
      LabelOption(value: 'sindhi', label: 'Sindhi'),
      LabelOption(value: 'balochi', label: 'Balochi'),
      LabelOption(value: 'kashmiri', label: 'Kashmiri'),
    ],
    fromLiveApi: false,
  );
}
