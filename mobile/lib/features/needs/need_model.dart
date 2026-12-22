import 'package:cloud_firestore/cloud_firestore.dart';

/// A student request (need) stored in Cloud Firestore at `needs/{id}`.
final class Need {
  const Need({
    required this.id,
    required this.ownerId,
    required this.ownerName,
    this.ownerCampus,
    required this.categorySlug,
    required this.categoryName,
    required this.title,
    required this.description,
    required this.desiredTypes,
    required this.acceptableModes,
    this.availability = const [],
    this.status = 'open',
    required this.createdAt,
    required this.updatedAt,
  });

  factory Need.fromMap(String id, Map<String, dynamic> data) {
    final now = DateTime.now().toUtc();
    return Need(
      id: id,
      ownerId: data['ownerId'] as String? ?? '',
      ownerName: (data['ownerName'] as String? ?? 'Student').trim(),
      ownerCampus: _cleanOptional(data['ownerCampus'] as String?),
      categorySlug: data['categorySlug'] as String? ?? 'general-other',
      categoryName: data['categoryName'] as String? ?? 'General & Other',
      title: (data['title'] as String? ?? '').trim(),
      description: (data['description'] as String? ?? '').trim(),
      desiredTypes: (data['desiredTypes'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .toList(growable: false),
      acceptableModes: (data['acceptableModes'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .toList(growable: false),
      availability: (data['availability'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .toList(growable: false),
      status: data['status'] as String? ?? 'open',
      createdAt: _parseTimestamp(data['createdAt']) ?? now,
      updatedAt: _parseTimestamp(data['updatedAt']) ?? now,
    );
  }

  final String id;
  final String ownerId;
  final String ownerName;
  final String? ownerCampus;
  final String categorySlug;
  final String categoryName;
  final String title;
  final String description;
  final List<String> desiredTypes;
  final List<String> acceptableModes;
  final List<String> availability;
  final String status;
  final DateTime createdAt;
  final DateTime updatedAt;

  bool get isOpen => status == 'open';
  bool get isClosed => status == 'closed';

  Map<String, dynamic> toCreateMap() {
    return {
      'ownerId': ownerId,
      'ownerName': ownerName,
      'ownerCampus': ownerCampus,
      'categorySlug': categorySlug,
      'categoryName': categoryName,
      'title': title.trim(),
      'description': description.trim(),
      'desiredTypes': desiredTypes,
      'acceptableModes': acceptableModes,
      'availability': availability,
      'status': status,
    };
  }

  Map<String, dynamic> toUpdateMap() {
    return {
      'categorySlug': categorySlug,
      'categoryName': categoryName,
      'title': title.trim(),
      'description': description.trim(),
      'desiredTypes': desiredTypes,
      'acceptableModes': acceptableModes,
      'availability': availability,
    };
  }

  Need copyWith({
    String? categorySlug,
    String? categoryName,
    String? title,
    String? description,
    List<String>? desiredTypes,
    List<String>? acceptableModes,
    List<String>? availability,
    String? status,
    DateTime? updatedAt,
  }) {
    return Need(
      id: id,
      ownerId: ownerId,
      ownerName: ownerName,
      ownerCampus: ownerCampus,
      categorySlug: categorySlug ?? this.categorySlug,
      categoryName: categoryName ?? this.categoryName,
      title: title ?? this.title,
      description: description ?? this.description,
      desiredTypes: desiredTypes ?? this.desiredTypes,
      acceptableModes: acceptableModes ?? this.acceptableModes,
      availability: availability ?? this.availability,
      status: status ?? this.status,
      createdAt: createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  static String? _cleanOptional(String? raw) {
    if (raw == null) return null;
    final trimmed = raw.trim();
    return trimmed.isEmpty ? null : trimmed;
  }

  static DateTime? _parseTimestamp(Object? value) {
    if (value is Timestamp) return value.toDate();
    if (value is DateTime) return value;
    if (value is String) return DateTime.tryParse(value);
    return null;
  }
}
