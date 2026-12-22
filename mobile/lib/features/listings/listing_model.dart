import 'package:cloud_firestore/cloud_firestore.dart';

/// A student offer stored in Cloud Firestore at `listings/{id}`.
final class Listing {
  const Listing({
    required this.id,
    required this.ownerId,
    required this.ownerName,
    this.ownerCampus,
    required this.type,
    required this.categorySlug,
    required this.categoryName,
    required this.title,
    required this.description,
    required this.exchangeModes,
    this.condition,
    this.availability = const [],
    this.rightsDeclared = false,
    this.status = 'active',
    required this.createdAt,
    required this.updatedAt,
  });

  factory Listing.fromMap(String id, Map<String, dynamic> data) {
    final now = DateTime.now().toUtc();
    return Listing(
      id: id,
      ownerId: data['ownerId'] as String? ?? '',
      ownerName: (data['ownerName'] as String? ?? 'Student').trim(),
      ownerCampus: _cleanOptional(data['ownerCampus'] as String?),
      type: data['type'] as String? ?? 'physical_resource',
      categorySlug: data['categorySlug'] as String? ?? 'general-other',
      categoryName: data['categoryName'] as String? ?? 'General & Other',
      title: (data['title'] as String? ?? '').trim(),
      description: (data['description'] as String? ?? '').trim(),
      exchangeModes: (data['exchangeModes'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .toList(growable: false),
      condition: _cleanOptional(data['condition'] as String?),
      availability: (data['availability'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .toList(growable: false),
      rightsDeclared: data['rightsDeclared'] == true,
      status: data['status'] as String? ?? 'active',
      createdAt: _parseTimestamp(data['createdAt']) ?? now,
      updatedAt: _parseTimestamp(data['updatedAt']) ?? now,
    );
  }

  final String id;
  final String ownerId;
  final String ownerName;
  final String? ownerCampus;
  final String type;
  final String categorySlug;
  final String categoryName;
  final String title;
  final String description;
  final List<String> exchangeModes;
  final String? condition;
  final List<String> availability;
  final bool rightsDeclared;
  final String status;
  final DateTime createdAt;
  final DateTime updatedAt;

  bool get isActive => status == 'active';
  bool get isArchived => status == 'archived';

  Map<String, dynamic> toCreateMap() {
    return {
      'ownerId': ownerId,
      'ownerName': ownerName,
      'ownerCampus': ownerCampus,
      'type': type,
      'categorySlug': categorySlug,
      'categoryName': categoryName,
      'title': title.trim(),
      'description': description.trim(),
      'exchangeModes': exchangeModes,
      'condition': _cleanOptional(condition),
      'availability': availability,
      'rightsDeclared': rightsDeclared,
      'status': status,
    };
  }

  Map<String, dynamic> toUpdateMap() {
    return {
      'categorySlug': categorySlug,
      'categoryName': categoryName,
      'title': title.trim(),
      'description': description.trim(),
      'exchangeModes': exchangeModes,
      'condition': _cleanOptional(condition),
      'availability': availability,
    };
  }

  Listing copyWith({
    String? categorySlug,
    String? categoryName,
    String? title,
    String? description,
    List<String>? exchangeModes,
    String? condition,
    bool clearCondition = false,
    List<String>? availability,
    String? status,
    DateTime? updatedAt,
  }) {
    return Listing(
      id: id,
      ownerId: ownerId,
      ownerName: ownerName,
      ownerCampus: ownerCampus,
      type: type,
      categorySlug: categorySlug ?? this.categorySlug,
      categoryName: categoryName ?? this.categoryName,
      title: title ?? this.title,
      description: description ?? this.description,
      exchangeModes: exchangeModes ?? this.exchangeModes,
      condition: clearCondition ? null : (condition ?? this.condition),
      availability: availability ?? this.availability,
      rightsDeclared: rightsDeclared,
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
