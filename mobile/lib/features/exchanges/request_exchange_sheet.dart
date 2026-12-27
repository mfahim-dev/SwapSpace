import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/utils/campus_time.dart';
import '../../core/utils/display_email.dart';
import '../../core/widgets/first_time_hint.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_provider.dart';
import '../listings/listing_model.dart';
import '../listings/listing_repository.dart';
import '../meta/listing_meta_model.dart';
import '../meta/listing_meta_repository.dart';
import '../profile/profile_repository.dart';
import 'exchange_options_model.dart';
import 'exchange_options_repository.dart';
import 'exchange_repository.dart';
import 'exchange_rules.dart';

/// Opens a modal bottom sheet to propose an exchange on [listing].
/// Returns the created exchange ID if submitted, or `null` if dismissed.
Future<String?> showRequestExchangeSheet(
  BuildContext context, {
  required Listing listing,
}) {
  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _RequestExchangeSheet(listing: listing),
  );
}

class _RequestExchangeSheet extends ConsumerStatefulWidget {
  const _RequestExchangeSheet({required this.listing});

  final Listing listing;

  @override
  ConsumerState<_RequestExchangeSheet> createState() =>
      _RequestExchangeSheetState();
}

class _RequestExchangeSheetState extends ConsumerState<_RequestExchangeSheet> {
  final _formKey = GlobalKey<FormState>();
  final _noteController = TextEditingController();

  late String _selectedMode;
  String? _offeredListingId;
  String? _returnDueOn;
  String? _error;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _selectedMode = widget.listing.exchangeModes.isNotEmpty
        ? widget.listing.exchangeModes.first
        : 'swap';
  }

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _pickReturnDate(int maxDays) async {
    final today = campusToday();
    final minIso = addDays(today, 1);
    final maxIso = addDays(today, maxDays);
    final minDate = DateTime.parse(minIso);
    final maxDate = DateTime.parse(maxIso);
    final initial = _returnDueOn != null
        ? DateTime.parse(_returnDueOn!)
        : DateTime.parse(addDays(today, 7));

    final picked = await showDatePicker(
      context: context,
      initialDate: initial.isAfter(maxDate)
          ? maxDate
          : (initial.isBefore(minDate) ? minDate : initial),
      firstDate: minDate,
      lastDate: maxDate,
      helpText: 'Select return date',
    );
    if (picked == null || !mounted) return;
    final iso =
        '${picked.year}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
    setState(() {
      _returnDueOn = iso;
      _error = null;
    });
  }

  Future<void> _submit(
    ExchangeOptionsBundle options,
    List<Listing> myActiveListings,
  ) async {
    setState(() => _error = null);
    if (!(_formKey.currentState?.validate() ?? false)) return;

    final authUser = ref.read(currentAuthUserProvider);
    final profile = ref.read(myProfileProvider).valueOrNull;
    if (authUser == null) return;

    if (profile == null || !profile.isComplete) {
      setState(() {
        _error = 'Finish setting up your profile before sending a request.';
      });
      return;
    }

    Listing? offered;
    if (_selectedMode == 'swap') {
      if (_offeredListingId == null) {
        setState(() {
          _error = 'Choose one of your active listings to offer in return.';
        });
        return;
      }
      offered = myActiveListings.cast<Listing?>().firstWhere(
        (l) => l?.id == _offeredListingId,
        orElse: () => null,
      );
      if (offered == null) {
        setState(() {
          _error = 'Select a valid active listing to swap.';
        });
        return;
      }
    } else if (_selectedMode == 'skill_exchange' && _offeredListingId != null) {
      offered = myActiveListings.cast<Listing?>().firstWhere(
        (l) => l?.id == _offeredListingId,
        orElse: () => null,
      );
    }

    if (_selectedMode == 'lend') {
      final dateErr = validateReturnDueOn(
        _returnDueOn,
        maxDays: options.limits.lendMaxDays,
      );
      if (dateErr != null) {
        setState(() => _error = dateErr);
        return;
      }
    }

    setState(() => _submitting = true);
    try {
      final requesterName = profile.effectiveName.isNotEmpty
          ? profile.effectiveName
          : (authUser.displayName ?? emailName(authUser.email));

      final created = await ref.read(exchangeRepositoryProvider).proposeExchange(
        listing: widget.listing,
        requesterId: authUser.uid,
        requesterName: requesterName,
        mode: _selectedMode,
        note: _noteController.text.trim(),
        offeredListingId: offered?.id,
        offeredListingTitle: offered?.title,
        returnDueOn: _selectedMode == 'lend' ? _returnDueOn : null,
      );
      if (!mounted) return;
      Navigator.of(context).pop(created.id);
    } on ExchangeException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not send request. Check your connection and try again.';
      });
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final meta =
        ref.watch(listingMetaProvider).valueOrNull ?? ListingMetaBundle.fallback;
    final options =
        ref.watch(exchangeOptionsProvider).valueOrNull ??
        ExchangeOptionsBundle.fallback;
    final myListings = ref.watch(myListingsProvider).valueOrNull ?? const [];
    final myActiveListings = myListings
        .where((l) => l.isActive && l.id != widget.listing.id)
        .toList(growable: false);

    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: c.borderStrong,
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text('Request exchange', style: textTheme.headlineMedium),
              const SizedBox(height: 4),
              Text(
                '${widget.listing.title} · by ${widget.listing.ownerName}',
                style: textTheme.bodySmall,
              ),
              FirstTimeHint(
                id: 'request',
                title: 'Your first request?',
                message:
                    'Sending it doesn’t commit you to anything. If ${widget.listing.ownerName} accepts, you’ll agree on a campus spot and time together, and you can still cancel before handover.',
                margin: const EdgeInsets.only(top: 14),
              ),
              const SizedBox(height: 18),
              if (widget.listing.exchangeModes.length > 1) ...[
                Text('Exchange mode', style: textTheme.titleSmall),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final mode in widget.listing.exchangeModes)
                      ChoiceChip(
                        label: Text(meta.labelForMode(mode)),
                        selected: _selectedMode == mode,
                        onSelected: (selected) {
                          if (!selected) return;
                          setState(() {
                            _selectedMode = mode;
                            _offeredListingId = null;
                            _returnDueOn = null;
                            _error = null;
                          });
                        },
                      ),
                  ],
                ),
                const SizedBox(height: 16),
              ] else ...[
                Text(
                  'Mode: ${meta.labelForMode(_selectedMode)}',
                  style: textTheme.titleSmall,
                ),
                const SizedBox(height: 14),
              ],
              if (_selectedMode == 'swap' ||
                  _selectedMode == 'skill_exchange') ...[
                Text(
                  _selectedMode == 'swap'
                      ? 'Offer one of your listings in return'
                      : 'Offer a skill listing in return (optional)',
                  style: textTheme.titleSmall,
                ),
                const SizedBox(height: 8),
                if (myActiveListings.isEmpty)
                  SwapNotice(
                    tone: SwapNoticeTone.info,
                    message: _selectedMode == 'swap'
                        ? 'You need at least one active listing to propose a swap.'
                        : 'You have no active listings yet — you can still explain what you can teach in your note.',
                    action: TextButton(
                      onPressed: () {
                        Navigator.of(context).pop();
                        context.pushNamed(AppRoutes.newListing);
                      },
                      child: const Text('Post a listing'),
                    ),
                  )
                else
                  DropdownButtonFormField<String?>(
                    initialValue: _offeredListingId,
                    decoration: InputDecoration(
                      hintText: _selectedMode == 'swap'
                          ? 'Choose your listing'
                          : 'None (describe in note)',
                    ),
                    items: [
                      if (_selectedMode == 'skill_exchange')
                        const DropdownMenuItem<String?>(
                          value: null,
                          child: Text('None — describe in note'),
                        ),
                      for (final item in myActiveListings)
                        DropdownMenuItem<String?>(
                          value: item.id,
                          child: Text(
                            item.title,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                    ],
                    onChanged: (val) => setState(() => _offeredListingId = val),
                  ),
                const SizedBox(height: 16),
              ],
              if (_selectedMode == 'lend') ...[
                Text('Proposed return date', style: textTheme.titleSmall),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () =>
                      _pickReturnDate(options.limits.lendMaxDays),
                  icon: const Icon(LucideIcons.calendar, size: 18),
                  label: Text(
                    _returnDueOn != null
                        ? formatCampusDateLong(_returnDueOn!)
                        : 'Pick return date',
                  ),
                ),
                const SizedBox(height: 16),
              ],
              Text('Note to ${widget.listing.ownerName}', style: textTheme.titleSmall),
              const SizedBox(height: 8),
              TextFormField(
                controller: _noteController,
                maxLines: 4,
                maxLength: options.limits.noteMax,
                textInputAction: TextInputAction.newline,
                decoration: InputDecoration(
                  hintText: widget.listing.type == 'skill'
                      ? 'What help do you need and when are you free on campus?'
                      : 'Say briefly what you need and when you can meet on campus.',
                ),
                validator: (value) {
                  final trimmed = (value ?? '').trim();
                  if (trimmed.length < options.limits.noteMin) {
                    return 'Write at least ${options.limits.noteMin} characters so they know what you have in mind.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              const SwapNotice(
                tone: SwapNoticeTone.info,
                icon: LucideIcons.shieldCheck,
                message:
                    'Your contact details stay private until the owner accepts and you both choose to share.',
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                SwapNotice(tone: SwapNoticeTone.danger, message: _error!),
              ],
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: _submitting
                      ? null
                      : () => _submit(options, myActiveListings),
                  icon: _submitting
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Icon(LucideIcons.send, size: 18),
                  label: Text(_submitting ? 'Sending…' : 'Send request'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
