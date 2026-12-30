import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../theme/theme_provider.dart';

const String _cacheKeyPrefix = 'swapspace.api_cache.';

/// Lightweight JSON response cache backed by [SharedPreferences].
///
/// Persists successful live Express API metadata responses so screens stay
/// populated with real campus data during Render cold starts or offline periods.
class ApiResponseCache {
  const ApiResponseCache(this._prefs);

  final SharedPreferences? _prefs;

  Map<String, dynamic>? readJson(String key) {
    final raw = _prefs?.getString('$_cacheKeyPrefix$key');
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }

  Future<void> writeJson(String key, Map<String, dynamic> value) async {
    final prefs = _prefs;
    if (prefs == null) return;
    try {
      await prefs.setString('$_cacheKeyPrefix$key', jsonEncode(value));
    } catch (_) {
      // Never fail a live fetch if local cache write fails.
    }
  }
}

final apiResponseCacheProvider = Provider<ApiResponseCache>((ref) {
  return ApiResponseCache(ref.watch(sharedPreferencesProvider));
});
