import 'package:flutter_test/flutter_test.dart';
import 'package:swapspace_mobile/core/utils/display_email.dart';

void main() {
  test('uppercases COMSATS registration numbers and lowercases domain', () {
    expect(
      displayEmail('sp24-bcs-084@CUIATD.EDU.PK'),
      'SP24-BCS-084@cuiatd.edu.pk',
    );
    expect(
      displayEmail('fa22-bse-012@cuiatd.edu.pk'),
      'FA22-BSE-012@cuiatd.edu.pk',
    );
  });

  test('leaves non-registration emails untouched', () {
    expect(
      displayEmail('ali.khan@cuiatd.edu.pk'),
      'ali.khan@cuiatd.edu.pk',
    );
  });

  test('extracts formatted local part via emailName', () {
    expect(emailName('sp24-bcs-084@cuiatd.edu.pk'), 'SP24-BCS-084');
    expect(emailName('ali.khan@cuiatd.edu.pk'), 'ali.khan');
  });
}
