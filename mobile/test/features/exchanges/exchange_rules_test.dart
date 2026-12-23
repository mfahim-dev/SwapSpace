import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_model.dart';
import 'package:swapspace_mobile/features/exchanges/exchange_rules.dart';

ExchangeModel _sampleExchange({
  String status = ExchangeStatus.accepted,
  String mode = 'swap',
  ContactShare? requesterContact,
  ContactShare? ownerContact,
  DateTime? endedAt,
}) {
  final now = DateTime.utc(2026, 12, 20, 10, 0);
  return ExchangeModel(
    id: 'ex-1',
    listingId: 'l-1',
    listingTitle: 'Calculus Textbook',
    listingType: 'item',
    listingCategorySlug: 'textbooks',
    listingCategoryName: 'Textbooks',
    requesterId: 'u-req',
    requesterName: 'Ali',
    ownerId: 'u-own',
    ownerName: 'Sara',
    participants: const ['u-req', 'u-own'],
    mode: mode,
    note: 'Need it for calculus quiz next week.',
    status: status,
    requesterContact: requesterContact,
    ownerContact: ownerContact,
    endedAt: endedAt,
    createdAt: now,
    updatedAt: now,
  );
}

void main() {
  group('normalizePakistanWhatsApp', () {
    test('normalizes valid local and international Pakistani numbers', () {
      expect(normalizePakistanWhatsApp('0312 3456789'), '+923123456789');
      expect(normalizePakistanWhatsApp('0312-3456789'), '+923123456789');
      expect(normalizePakistanWhatsApp('+92 312 3456789'), '+923123456789');
      expect(normalizePakistanWhatsApp('923123456789'), '+923123456789');
      expect(normalizePakistanWhatsApp('00923001112233'), '+923001112233');
    });

    test('rejects invalid numbers', () {
      expect(normalizePakistanWhatsApp(''), isNull);
      expect(normalizePakistanWhatsApp('02123456789'), isNull);
      expect(normalizePakistanWhatsApp('0312345'), isNull);
      expect(normalizePakistanWhatsApp('+14155550100'), isNull);
    });

    test('formats E.164 and builds wa.me link', () {
      expect(formatWhatsAppDisplay('+923123456789'), '+92 312 3456789');
      expect(whatsAppUrl('+923123456789'), 'https://wa.me/923123456789');
    });
  });

  group('normalizeInstagramHandle', () {
    test('strips @ and validates allowed characters', () {
      expect(normalizeInstagramHandle('@ali.dev_99'), 'ali.dev_99');
      expect(normalizeInstagramHandle('sara_k'), 'sara_k');
      expect(normalizeInstagramHandle('@'), isNull);
      expect(normalizeInstagramHandle('bad handle!'), isNull);
      expect(normalizeInstagramHandle('a' * 31), isNull);
    });
  });

  group('validateReturnDueOn', () {
    final now = DateTime.utc(2026, 12, 23, 9, 0); // 2026-12-23 14:00 PKT

    test('accepts tomorrow up to 120 days ahead', () {
      expect(validateReturnDueOn('2026-12-24', now: now), isNull);
      expect(validateReturnDueOn('2027-01-15', now: now), isNull);
    });

    test('rejects today, past, or too far ahead', () {
      expect(validateReturnDueOn('2026-12-23', now: now), isNotNull);
      expect(validateReturnDueOn('2026-12-20', now: now), isNotNull);
      expect(validateReturnDueOn('2027-06-01', now: now), isNotNull);
    });
  });

  group('validateMeetingMoment', () {
    final now = DateTime.utc(2026, 12, 23, 5, 0); // 10:00 PKT

    test('accepts valid campus daylight time', () {
      final tomorrowNoonPkt = DateTime.parse('2026-12-24T12:00:00+05:00');
      expect(
        validateMeetingMoment(
          tomorrowNoonPkt,
          format: MeetingFormat.inPerson,
          now: now,
        ),
        isNull,
      );
    });

    test('rejects late night in-person meeting', () {
      final lateNightPkt = DateTime.parse('2026-12-24T22:00:00+05:00');
      expect(
        validateMeetingMoment(
          lateNightPkt,
          format: MeetingFormat.inPerson,
          now: now,
        ),
        isNotNull,
      );
    });

    test('allows null time for online_arranged', () {
      expect(
        validateMeetingMoment(
          null,
          format: MeetingFormat.onlineArranged,
          now: now,
        ),
        isNull,
      );
    });
  });

  group('Mutual reveal & contact window', () {
    final shareA = ContactShare(
      whatsappE164: '+923123456789',
      sharedAt: DateTime.utc(2026, 12, 20, 11, 0),
    );
    final shareB = ContactShare(
      instagramHandle: 'sara_k',
      sharedAt: DateTime.utc(2026, 12, 20, 11, 5),
    );

    test('hides contacts until both sides have shared', () {
      final onlyOne = _sampleExchange(requesterContact: shareA);
      expect(onlyOne.canSeeOtherContact('u-req'), isFalse);
      expect(onlyOne.canSeeOtherContact('u-own'), isFalse);

      final both = _sampleExchange(
        requesterContact: shareA,
        ownerContact: shareB,
      );
      expect(both.canSeeOtherContact('u-req'), isTrue);
      expect(both.canSeeOtherContact('u-own'), isTrue);
    });

    test('hides contacts after 7 days post-completion or when cancelled', () {
      final completed = _sampleExchange(
        status: ExchangeStatus.completed,
        requesterContact: shareA,
        ownerContact: shareB,
        endedAt: DateTime.utc(2026, 12, 10, 10, 0),
      );
      expect(
        isContactWindowOpen(
          completed,
          now: DateTime.utc(2026, 12, 16, 10, 0),
        ),
        isTrue,
      );
      expect(
        isContactWindowOpen(
          completed,
          now: DateTime.utc(2026, 12, 18, 10, 0),
        ),
        isFalse,
      );

      final cancelled = _sampleExchange(
        status: ExchangeStatus.cancelled,
        requesterContact: shareA,
        ownerContact: shareB,
      );
      expect(isContactWindowOpen(cancelled), isFalse);
    });
  });
}
