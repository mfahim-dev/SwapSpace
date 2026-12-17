/// Mirrors `HealthReport` in `api/src/services/health.service.ts`.
enum DatabaseStatus {
  connected,
  unreachable,
  notConfigured;

  static DatabaseStatus fromApi(String? value) {
    return switch (value) {
      'connected' => DatabaseStatus.connected,
      'unreachable' => DatabaseStatus.unreachable,
      _ => DatabaseStatus.notConfigured,
    };
  }

  String get label {
    return switch (this) {
      DatabaseStatus.connected => 'Connected',
      DatabaseStatus.unreachable => 'Unreachable',
      DatabaseStatus.notConfigured => 'Not configured',
    };
  }
}

final class HealthReport {
  const HealthReport({
    required this.status,
    required this.database,
    required this.uptimeSeconds,
    required this.timestamp,
  });

  factory HealthReport.fromJson(Map<String, dynamic> json) {
    return HealthReport(
      status: json['status'] == 'ok' ? 'ok' : 'degraded',
      database: DatabaseStatus.fromApi(json['database'] as String?),
      uptimeSeconds: (json['uptimeSeconds'] as num?)?.toInt() ?? 0,
      timestamp: DateTime.tryParse(json['timestamp'] as String? ?? '') ??
          DateTime.now().toUtc(),
    );
  }

  final String status;
  final DatabaseStatus database;
  final int uptimeSeconds;
  final DateTime timestamp;

  bool get isOk => status == 'ok';
}
