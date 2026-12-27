import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/widgets/swap_empty_state.dart';
import '../../core/widgets/swap_notice.dart';
import '../auth/auth_error_messages.dart';
import '../auth/auth_provider.dart';
import '../exchanges/exchange_model.dart';
import '../exchanges/exchange_repository.dart';

/// Self-service account deletion screen (`/profile/delete`), mirroring
/// `docs/account-deletion.md`:
/// - Active (`accepted` / `in_progress`) exchanges block deletion until finished
///   or cancelled.
/// - Pending requests are withdrawn/declined automatically.
/// - Requires current password re-authentication before deleting.
class DeleteAccountScreen extends ConsumerStatefulWidget {
  const DeleteAccountScreen({super.key});

  @override
  ConsumerState<DeleteAccountScreen> createState() =>
      _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends ConsumerState<DeleteAccountScreen> {
  final _formKey = GlobalKey<FormState>();
  final _passwordController = TextEditingController();
  bool _understood = false;
  bool _obscure = true;
  bool _deleting = false;
  String? _error;

  @override
  void dispose() {
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_deleting) return;
    setState(() => _error = null);
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (!_understood) {
      setState(
        () => _error =
            'Tick the confirmation box to confirm permanent account deletion.',
      );
      return;
    }

    setState(() => _deleting = true);
    try {
      await ref
          .read(authRepositoryProvider)
          .deleteAccount(password: _passwordController.text);
      if (mounted) {
        GoRouter.maybeOf(context)?.goNamed(AppRoutes.welcome);
      }
    } on AuthFailure catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'Could not delete your account right now. Check your connection and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _deleting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final authUser = ref.watch(currentAuthUserProvider);
    final exchangesAsync = ref.watch(myExchangesProvider);

    if (authUser == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Delete account')),
        body: const Padding(
          padding: EdgeInsets.all(20),
          child: SwapEmptyState(
            icon: LucideIcons.userX,
            title: 'Sign in required',
            message: 'Sign in with your campus account to manage deletion.',
          ),
        ),
      );
    }

    final exchanges = exchangesAsync.valueOrNull ?? const <ExchangeModel>[];
    final blockers = exchanges
        .where(
          (ex) =>
              ex.status == ExchangeStatus.accepted ||
              ex.status == ExchangeStatus.inProgress,
        )
        .toList(growable: false);
    final pendingCount = exchanges
        .where((ex) => ex.status == ExchangeStatus.pending)
        .length;

    return Scaffold(
      backgroundColor: c.bgAlt,
      appBar: AppBar(title: const Text('Delete account')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
              children: [
                Text(
                  'ACCOUNT DELETION',
                  style: SwapTypography.microLabel(c.dangerText),
                ),
                const SizedBox(height: 6),
                Text(
                  'Delete your SwapSpace account',
                  style: textTheme.headlineLarge,
                ),
                const SizedBox(height: 16),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(
                              LucideIcons.triangleAlert,
                              size: 18,
                              color: c.dangerText,
                            ),
                            const SizedBox(width: 8),
                            Text('What happens', style: textTheme.titleLarge),
                          ],
                        ),
                        const SizedBox(height: 12),
                        const _Bullet(
                          'Your profile, photo, bio, study details, saved notes, and private contacts are permanently erased.',
                        ),
                        const _Bullet(
                          'All your active listings are archived (with photos removed) and open needs are closed.',
                        ),
                        _Bullet(
                          pendingCount > 0
                              ? 'Your $pendingCount pending exchange request${pendingCount == 1 ? '' : 's'} will be withdrawn or declined automatically.'
                              : 'Any pending exchange requests are withdrawn or declined automatically.',
                        ),
                        const _Bullet(
                          'Your sign-in account is permanently removed and cannot be recovered.',
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                if (exchangesAsync.isLoading) ...[
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: CircularProgressIndicator(color: c.primary),
                    ),
                  ),
                ] else if (blockers.isNotEmpty) ...[
                  SwapNotice(
                    tone: SwapNoticeTone.danger,
                    title: 'Finish or cancel active exchanges first',
                    message:
                        'You have ${blockers.length} active exchange${blockers.length == 1 ? '' : 's'}. Complete or cancel them before deleting your account so your campus partner isn’t left stranded.',
                  ),
                  const SizedBox(height: 12),
                  Card(
                    child: Column(
                      children: [
                        for (var i = 0; i < blockers.length; i++) ...[
                          if (i > 0) Divider(height: 1, color: c.border),
                          ListTile(
                            title: Text(blockers[i].listingTitle),
                            subtitle: Text(
                              'With ${blockers[i].otherNameFor(authUser.uid)} · ${blockers[i].status == ExchangeStatus.inProgress ? 'In progress' : 'Accepted'}',
                            ),
                            trailing: Icon(
                              LucideIcons.chevronRight,
                              size: 18,
                              color: c.textMuted,
                            ),
                            onTap: () => context.pushNamed(
                              AppRoutes.exchangeDetail,
                              pathParameters: {'id': blockers[i].id},
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ] else ...[
                  if (_error != null) ...[
                    SwapNotice(tone: SwapNoticeTone.danger, message: _error!),
                    const SizedBox(height: 16),
                  ],
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Form(
                        key: _formKey,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Confirm your password',
                              style: textTheme.titleLarge,
                            ),
                            const SizedBox(height: 6),
                            Text(
                              'Enter your current password to verify it’s really you.',
                              style: textTheme.bodySmall,
                            ),
                            const SizedBox(height: 14),
                            TextFormField(
                              controller: _passwordController,
                              obscureText: _obscure,
                              autofillHints: const [AutofillHints.password],
                              decoration: InputDecoration(
                                labelText: 'Current password',
                                suffixIcon: IconButton(
                                  tooltip: _obscure
                                      ? 'Show password'
                                      : 'Hide password',
                                  onPressed: () =>
                                      setState(() => _obscure = !_obscure),
                                  icon: Icon(
                                    _obscure
                                        ? LucideIcons.eye
                                        : LucideIcons.eyeOff,
                                    size: 18,
                                  ),
                                ),
                              ),
                              validator: (val) {
                                if (val == null || val.isEmpty) {
                                  return 'Enter your password to continue.';
                                }
                                return null;
                              },
                            ),
                            const SizedBox(height: 12),
                            CheckboxListTile(
                              contentPadding: EdgeInsets.zero,
                              controlAffinity: ListTileControlAffinity.leading,
                              value: _understood,
                              onChanged: (v) =>
                                  setState(() => _understood = v ?? false),
                              title: const Text(
                                'I understand this permanently deletes my account and cannot be undone.',
                              ),
                            ),
                            const SizedBox(height: 16),
                            SizedBox(
                              width: double.infinity,
                              child: FilledButton.icon(
                                style: FilledButton.styleFrom(
                                  backgroundColor: c.dangerText,
                                  foregroundColor: Colors.white,
                                ),
                                onPressed: _deleting ? null : _submit,
                                icon: _deleting
                                    ? const SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: Colors.white,
                                        ),
                                      )
                                    : const Icon(LucideIcons.trash2, size: 18),
                                label: const Text('Delete my account'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Bullet extends StatelessWidget {
  const _Bullet(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Icon(LucideIcons.circleDot, size: 8, color: c.textMuted),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(text, style: Theme.of(context).textTheme.bodyMedium),
          ),
        ],
      ),
    );
  }
}
