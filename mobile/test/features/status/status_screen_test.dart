import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/network/api_error.dart';
import 'package:swapspace_mobile/core/theme/swap_theme.dart';
import 'package:swapspace_mobile/features/status/health_model.dart';
import 'package:swapspace_mobile/features/status/health_repository.dart';
import 'package:swapspace_mobile/features/status/status_screen.dart';

class _StubHealthRepository implements HealthRepository {
  _StubHealthRepository(this._onFetch);

  final Future<HealthReport> Function() _onFetch;

  @override
  Future<HealthReport> fetchHealth() => _onFetch();
}

Widget _wrap(HealthRepository repo) {
  return ProviderScope(
    overrides: [
      healthRepositoryProvider.overrideWithValue(repo),
    ],
    child: MaterialApp(
      theme: SwapTheme.light(),
      darkTheme: SwapTheme.dark(),
      home: const StatusScreen(),
    ),
  );
}

void main() {
  testWidgets('shows loading state while waiting for /health', (tester) async {
    final completer = Completer<HealthReport>();
    await tester.pumpWidget(_wrap(_StubHealthRepository(() => completer.future)));

    expect(find.text('Checking server status…'), findsOneWidget);

    completer.complete(
      HealthReport(
        status: 'ok',
        database: DatabaseStatus.connected,
        uptimeSeconds: 120,
        timestamp: DateTime.utc(2026, 11, 16, 10, 0),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('All systems working'), findsOneWidget);
  });

  testWidgets('renders healthy 200 report', (tester) async {
    await tester.pumpWidget(
      _wrap(
        _StubHealthRepository(
          () async => HealthReport(
            status: 'ok',
            database: DatabaseStatus.connected,
            uptimeSeconds: 3660,
            timestamp: DateTime.utc(2026, 11, 16, 10, 0),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('All systems working'), findsOneWidget);
    expect(find.text('Connected'), findsOneWidget);
    expect(find.text('1h 1m'), findsOneWidget);
  });

  testWidgets('renders degraded 503 report cleanly', (tester) async {
    await tester.pumpWidget(
      _wrap(
        _StubHealthRepository(
          () async => HealthReport(
            status: 'degraded',
            database: DatabaseStatus.unreachable,
            uptimeSeconds: 45,
            timestamp: DateTime.utc(2026, 11, 16, 10, 0),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Degraded'), findsOneWidget);
    expect(find.text('Unreachable'), findsOneWidget);
  });

  testWidgets('shows offline error state and retries on tap', (tester) async {
    var attempts = 0;
    await tester.pumpWidget(
      _wrap(
        _StubHealthRepository(() async {
          attempts += 1;
          if (attempts == 1) throw ApiError.network();
          return HealthReport(
            status: 'ok',
            database: DatabaseStatus.connected,
            uptimeSeconds: 10,
            timestamp: DateTime.utc(2026, 11, 16, 10, 0),
          );
        }),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text("Can't reach SwapSpace"), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();

    expect(attempts, 2);
    expect(find.text('All systems working'), findsOneWidget);
  });
}
