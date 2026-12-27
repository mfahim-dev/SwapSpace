import 'dart:async';
import 'dart:convert';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

import '../theme/theme_provider.dart';

const String _remindersStorageKey = 'swapspace.meeting_reminders';
const Duration meetingReminderLeadTime = Duration(minutes: 30);

enum ReminderScheduleResult {
  scheduled,
  permissionDenied,
  tooSoon,
  failed,
}

/// Schedules or cancels local device notifications ahead of confirmed campus
/// exchange meetings (works on Firebase Spark free plan with no server triggers).
abstract interface class MeetingReminderService {
  Future<ReminderScheduleResult> scheduleMeetingReminder({
    required String exchangeId,
    required String listingTitle,
    required String otherName,
    required DateTime meetingAtUtc,
    String? spotName,
  });

  Future<void> cancelMeetingReminder(String exchangeId);
}

class LocalMeetingReminderService implements MeetingReminderService {
  LocalMeetingReminderService({FlutterLocalNotificationsPlugin? plugin})
      : _plugin = plugin ?? FlutterLocalNotificationsPlugin();

  final FlutterLocalNotificationsPlugin _plugin;
  bool _initialized = false;
  static bool _tzInitialized = false;

  static const _channelId = 'swapspace_meeting_reminders';
  static const _channelName = 'Campus meeting reminders';
  static const _channelDescription =
      'Local 30-minute reminders before confirmed SwapSpace campus handovers.';

  static int notificationIdFor(String exchangeId) =>
      exchangeId.codeUnits.fold<int>(0, (acc, c) => (acc * 31 + c) & 0x7fffffff);

  Future<void> _ensureInitialized() async {
    if (!_tzInitialized) {
      tz_data.initializeTimeZones();
      _tzInitialized = true;
    }
    if (_initialized) return;

    const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
    const darwinSettings = DarwinInitializationSettings(
      requestAlertPermission: false,
      requestBadgePermission: false,
      requestSoundPermission: false,
    );
    await _plugin.initialize(
      const InitializationSettings(
        android: androidSettings,
        iOS: darwinSettings,
        macOS: darwinSettings,
      ),
    );
    _initialized = true;
  }

  Future<bool> _requestPermissions() async {
    final android = _plugin.resolvePlatformSpecificImplementation<
        AndroidFlutterLocalNotificationsPlugin>();
    if (android != null) {
      final granted = await android.requestNotificationsPermission();
      if (granted == false) return false;
    }

    final ios = _plugin.resolvePlatformSpecificImplementation<
        IOSFlutterLocalNotificationsPlugin>();
    if (ios != null) {
      final granted = await ios.requestPermissions(
        alert: true,
        badge: true,
        sound: true,
      );
      if (granted == false) return false;
    }

    return true;
  }

  @override
  Future<ReminderScheduleResult> scheduleMeetingReminder({
    required String exchangeId,
    required String listingTitle,
    required String otherName,
    required DateTime meetingAtUtc,
    String? spotName,
  }) async {
    final remindAtUtc = meetingAtUtc.toUtc().subtract(meetingReminderLeadTime);
    if (!remindAtUtc.isAfter(DateTime.now().toUtc())) {
      return ReminderScheduleResult.tooSoon;
    }

    try {
      await _ensureInitialized();
      final permitted = await _requestPermissions();
      if (!permitted) return ReminderScheduleResult.permissionDenied;

      final scheduledDate = tz.TZDateTime.from(remindAtUtc, tz.UTC);
      final where = (spotName != null && spotName.trim().isNotEmpty)
          ? ' at ${spotName.trim()}'
          : '';
      final body =
          'Exchange "$listingTitle" with $otherName starts in 30 minutes$where.';

      await _plugin.zonedSchedule(
        notificationIdFor(exchangeId),
        'Upcoming SwapSpace meeting',
        body,
        scheduledDate,
        const NotificationDetails(
          android: AndroidNotificationDetails(
            _channelId,
            _channelName,
            channelDescription: _channelDescription,
            importance: Importance.high,
            priority: Priority.high,
          ),
          iOS: DarwinNotificationDetails(),
        ),
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      );
      return ReminderScheduleResult.scheduled;
    } catch (_) {
      return ReminderScheduleResult.failed;
    }
  }

  @override
  Future<void> cancelMeetingReminder(String exchangeId) async {
    try {
      await _ensureInitialized();
      await _plugin.cancel(notificationIdFor(exchangeId));
    } catch (_) {
      // Ignore cancel errors on unsupported platforms/tests.
    }
  }
}

final meetingReminderServiceProvider = Provider<MeetingReminderService>(
  (ref) => LocalMeetingReminderService(),
);

/// Persists `exchangeId -> meetingAtIso` for scheduled reminders so the UI
/// knows whether a reminder is active for the currently confirmed meeting time.
class MeetingRemindersNotifier extends Notifier<Map<String, String>> {
  @override
  Map<String, String> build() {
    final prefs = ref.watch(sharedPreferencesProvider);
    final raw = prefs?.getString(_remindersStorageKey);
    if (raw == null || raw.isEmpty) return const {};
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return decoded.map((k, v) => MapEntry(k, v.toString()));
      }
    } catch (_) {}
    return const {};
  }

  void _persist(Map<String, String> next) {
    state = next;
    final prefs = ref.read(sharedPreferencesProvider);
    if (prefs != null) {
      unawaited(prefs.setString(_remindersStorageKey, jsonEncode(next)));
    }
  }

  bool isReminderActiveFor(String exchangeId, DateTime meetingAtUtc) {
    return state[exchangeId] == meetingAtUtc.toUtc().toIso8601String();
  }

  Future<ReminderScheduleResult> enable({
    required String exchangeId,
    required String listingTitle,
    required String otherName,
    required DateTime meetingAtUtc,
    String? spotName,
  }) async {
    final service = ref.read(meetingReminderServiceProvider);
    final result = await service.scheduleMeetingReminder(
      exchangeId: exchangeId,
      listingTitle: listingTitle,
      otherName: otherName,
      meetingAtUtc: meetingAtUtc,
      spotName: spotName,
    );
    if (result == ReminderScheduleResult.scheduled) {
      _persist({
        ...state,
        exchangeId: meetingAtUtc.toUtc().toIso8601String(),
      });
    }
    return result;
  }

  Future<void> disable(String exchangeId) async {
    await ref
        .read(meetingReminderServiceProvider)
        .cancelMeetingReminder(exchangeId);
    if (!state.containsKey(exchangeId)) return;
    final next = Map<String, String>.from(state)..remove(exchangeId);
    _persist(next);
  }
}

final meetingRemindersProvider =
    NotifierProvider<MeetingRemindersNotifier, Map<String, String>>(
  MeetingRemindersNotifier.new,
);
