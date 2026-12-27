import 'package:cloud_firestore/cloud_firestore.dart';

import '../../core/utils/display_email.dart';

/// Per-field visibility levels matching `docs/profile-photo.md`.
abstract final class ProfileVisibility {
  static const String everyone = 'everyone';
  static const String partners = 'partners';
  static const String onlyMe = 'only_me';

  static const List<String> detailLevels = [everyone, partners, onlyMe];
  static const List<String> photoLevels = [everyone, partners];

  static String normalize(String? raw, {bool allowOnlyMe = true}) {
    return switch (raw) {
      partners => partners,
      onlyMe when allowOnlyMe => onlyMe,
      _ => everyone,
    };
  }

  static String labelFor(String level) {
    return switch (level) {
      partners => 'Exchange partners only',
      onlyMe => 'Only me',
      _ => 'Everyone on campus',
    };
  }

  static bool canViewerSee(
    String level, {
    required bool isOwner,
    required bool isExchangePartner,
  }) {
    if (isOwner) return true;
    return switch (level) {
      everyone => true,
      partners => isExchangePartner,
      _ => false,
    };
  }
}

/// Visibility settings stored on `users/{uid}.visibility`.
final class ProfileVisibilitySettings {
  const ProfileVisibilitySettings({
    this.photo = ProfileVisibility.everyone,
    this.bio = ProfileVisibility.everyone,
    this.programme = ProfileVisibility.everyone,
    this.semester = ProfileVisibility.everyone,
    this.languages = ProfileVisibility.everyone,
  });

  factory ProfileVisibilitySettings.fromMap(Object? raw) {
    final map = raw is Map<String, dynamic>
        ? raw
        : const <String, dynamic>{};
    return ProfileVisibilitySettings(
      photo: ProfileVisibility.normalize(
        map['photo'] as String?,
        allowOnlyMe: false,
      ),
      bio: ProfileVisibility.normalize(map['bio'] as String?),
      programme: ProfileVisibility.normalize(map['programme'] as String?),
      semester: ProfileVisibility.normalize(map['semester'] as String?),
      languages: ProfileVisibility.normalize(map['languages'] as String?),
    );
  }

  final String photo;
  final String bio;
  final String programme;
  final String semester;
  final String languages;

  Map<String, dynamic> toMap() => {
        'photo': photo,
        'bio': bio,
        'programme': programme,
        'semester': semester,
        'languages': languages,
      };

  ProfileVisibilitySettings copyWith({
    String? photo,
    String? bio,
    String? programme,
    String? semester,
    String? languages,
  }) {
    return ProfileVisibilitySettings(
      photo: photo ?? this.photo,
      bio: bio ?? this.bio,
      programme: programme ?? this.programme,
      semester: semester ?? this.semester,
      languages: languages ?? this.languages,
    );
  }
}

/// Student profile stored in Cloud Firestore at `users/{uid}`.
final class StudentProfile {
  const StudentProfile({
    required this.uid,
    required this.email,
    required this.displayName,
    this.emailVerified = false,
    this.campusId,
    this.campusName,
    this.headline,
    this.bio,
    this.programme,
    this.semester,
    this.languages = const [],
    this.photoBase64,
    this.whatsapp,
    this.instagram,
    this.visibility = const ProfileVisibilitySettings(),
    this.isDeleted = false,
    this.createdAt,
    this.updatedAt,
  });

  factory StudentProfile.fromMap(
    String uid,
    Map<String, dynamic> data, {
    Map<String, dynamic>? privateContacts,
  }) {
    final legacyContacts = data['savedContacts'] is Map<String, dynamic>
        ? data['savedContacts'] as Map<String, dynamic>
        : const <String, dynamic>{};
    final contacts = privateContacts ?? legacyContacts;

    return StudentProfile(
      uid: uid,
      email: (data['email'] as String? ?? '').toLowerCase(),
      displayName: (data['displayName'] as String? ?? '').trim(),
      emailVerified: data['emailVerified'] == true,
      campusId: _cleanOptional(data['campusId'] as String?),
      campusName: _cleanOptional(data['campusName'] as String?),
      headline: _cleanOptional(data['headline'] as String?),
      bio: _cleanOptional(data['bio'] as String?),
      programme: _cleanOptional(data['programme'] as String?),
      semester: _cleanOptional(data['semester'] as String?),
      languages: (data['languages'] as List<dynamic>? ?? const [])
          .whereType<String>()
          .toList(growable: false),
      photoBase64: _cleanOptional(data['photoBase64'] as String?),
      whatsapp: _cleanOptional(contacts['whatsapp'] as String?),
      instagram: _cleanOptional(contacts['instagram'] as String?),
      visibility: ProfileVisibilitySettings.fromMap(data['visibility']),
      isDeleted: data['status'] == 'deleted',
      createdAt: _parseTimestamp(data['createdAt']),
      updatedAt: _parseTimestamp(data['updatedAt']),
    );
  }

  final String uid;
  final String email;
  final String displayName;
  final bool emailVerified;
  final String? campusId;
  final String? campusName;
  final String? headline;
  final String? bio;
  final String? programme;
  final String? semester;
  final List<String> languages;
  final String? photoBase64;
  final String? whatsapp;
  final String? instagram;
  final ProfileVisibilitySettings visibility;
  final bool isDeleted;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  /// Required before posting a listing/need or requesting an exchange
  /// (matches SwapSpace's `requireCompleteProfile` rule).
  bool get isComplete =>
      displayName.trim().length >= 2 &&
      campusId != null &&
      campusId!.isNotEmpty;

  /// Friendly name to display when the student hasn't saved a display name yet.
  String get effectiveName =>
      displayName.isNotEmpty ? displayName : emailName(email);

  String get formattedEmail => displayEmail(email);

  /// Public profile fields stored on `users/{uid}` (never includes private contacts).
  Map<String, dynamic> toUpdateMap() {
    return {
      'email': email.toLowerCase(),
      'displayName': displayName.trim(),
      'campusId': campusId,
      'campusName': campusName,
      'headline': _cleanOptional(headline),
      'bio': _cleanOptional(bio),
      'programme': _cleanOptional(programme),
      'semester': _cleanOptional(semester),
      'languages': languages,
      'visibility': visibility.toMap(),
    };
  }

  /// Owner-only prefill contacts stored in `users/{uid}/private/contacts`.
  Map<String, dynamic> toPrivateContactsMap() {
    return {
      'whatsapp': _cleanOptional(whatsapp),
      'instagram': _cleanOptional(instagram),
    };
  }

  /// Returns a copy with private contact fields cleared (for public profile views).
  StudentProfile withoutPrivateContacts() {
    return StudentProfile(
      uid: uid,
      email: email,
      displayName: displayName,
      emailVerified: emailVerified,
      campusId: campusId,
      campusName: campusName,
      headline: headline,
      bio: bio,
      programme: programme,
      semester: semester,
      languages: languages,
      photoBase64: photoBase64,
      visibility: visibility,
      isDeleted: isDeleted,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  StudentProfile copyWith({
    String? displayName,
    bool? emailVerified,
    String? campusId,
    String? campusName,
    String? headline,
    String? bio,
    String? programme,
    String? semester,
    List<String>? languages,
    String? photoBase64,
    bool clearPhoto = false,
    String? whatsapp,
    String? instagram,
    ProfileVisibilitySettings? visibility,
    bool? isDeleted,
  }) {
    return StudentProfile(
      uid: uid,
      email: email,
      displayName: displayName ?? this.displayName,
      emailVerified: emailVerified ?? this.emailVerified,
      campusId: campusId ?? this.campusId,
      campusName: campusName ?? this.campusName,
      headline: headline ?? this.headline,
      bio: bio ?? this.bio,
      programme: programme ?? this.programme,
      semester: semester ?? this.semester,
      languages: languages ?? this.languages,
      photoBase64: clearPhoto ? null : (photoBase64 ?? this.photoBase64),
      whatsapp: whatsapp ?? this.whatsapp,
      instagram: instagram ?? this.instagram,
      visibility: visibility ?? this.visibility,
      isDeleted: isDeleted ?? this.isDeleted,
      createdAt: createdAt,
      updatedAt: updatedAt,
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
