import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

/// Picks and compresses an item photo from camera or gallery.
///
/// Wrapped behind a provider so widget tests can supply synthetic image bytes
/// without mocking platform channels.
abstract interface class ItemPhotoPicker {
  Future<Uint8List?> pick(ImageSource source);
}

class DeviceItemPhotoPicker implements ItemPhotoPicker {
  const DeviceItemPhotoPicker();

  @override
  Future<Uint8List?> pick(ImageSource source) async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: source,
      maxWidth: 960,
      maxHeight: 960,
      imageQuality: 72,
    );
    if (picked == null) return null;
    return picked.readAsBytes();
  }
}

final itemPhotoPickerProvider = Provider<ItemPhotoPicker>(
  (ref) => const DeviceItemPhotoPicker(),
);
