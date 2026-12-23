import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/network/api_error.dart';
import '../../core/router/app_routes.dart';
import '../../core/theme/swap_colors.dart';
import '../../core/theme/swap_typography.dart';
import '../../core/utils/display_email.dart';
import '../../core/widgets/swap_brand_mark.dart';
import '../../core/widgets/swap_notice.dart';
import '../profile/profile_repository.dart';
import 'auth_provider.dart';
import 'mobile_otp_repository.dart';

/// Strict email verification gate shown after sign-up (or sign-in while
/// unverified). Sends a branded 6-digit SwapSpace code via the Express API
/// and unlocks the app once the student verifies their campus inbox.
class VerifyEmailScreen extends ConsumerStatefulWidget {
  const VerifyEmailScreen({super.key});

  @override
  ConsumerState<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends ConsumerState<VerifyEmailScreen> {
  final _codeController = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  String? _challengeToken;
  bool _autoSendTriggered = false;
  bool _sending = false;
  bool _verifying = false;
  String? _error;
  String? _statusMessage;
  int _cooldownSeconds = 0;
  Timer? _cooldownTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        _maybeAutoSend();
      }
    });
  }

  /// Only auto-send an OTP once `myProfileProvider` has finished loading and
  /// confirmed the student is actually unverified. Prevents sending unwanted
  /// OTP emails to already-verified returning students during cold start.
  void _maybeAutoSend() {
    if (_autoSendTriggered || !mounted) return;
    final user = ref.read(currentAuthUserProvider);
    if (user == null || user.emailVerified) return;
    if (ref.read(sessionVerifiedUidsProvider).contains(user.uid)) return;

    final profileAsync = ref.read(myProfileProvider);
    if (profileAsync.isLoading) return;
    if (profileAsync.valueOrNull?.emailVerified == true) return;

    _autoSendTriggered = true;
    unawaited(_sendCode());
  }

  @override
  void dispose() {
    _cooldownTimer?.cancel();
    _codeController.dispose();
    super.dispose();
  }

  void _startCooldown(int seconds) {
    _cooldownTimer?.cancel();
    setState(() => _cooldownSeconds = seconds);
    _cooldownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      if (_cooldownSeconds <= 1) {
        timer.cancel();
        setState(() => _cooldownSeconds = 0);
      } else {
        setState(() => _cooldownSeconds -= 1);
      }
    });
  }

  Future<void> _sendCode() async {
    final user = ref.read(currentAuthUserProvider);
    if (user == null || _sending || _cooldownSeconds > 0) return;

    setState(() {
      _sending = true;
      _error = null;
    });

    try {
      final challenge = await ref.read(mobileOtpRepositoryProvider).sendCode(
            email: user.email,
            displayName: user.displayName,
          );
      if (!mounted) return;
      setState(() {
        _challengeToken = challenge.challengeToken;
        _statusMessage = 'We sent a 6-digit code to ${displayEmail(user.email)}.';
      });
      _startCooldown(challenge.retryAfterSeconds);
    } on ApiError catch (e) {
      if (!mounted) return;
      final retryAfter = (e.details is Map<String, dynamic>)
          ? ((e.details as Map<String, dynamic>)['retryAfterSeconds'] as num?)
              ?.toInt()
          : null;
      if (retryAfter != null && retryAfter > 0) {
        _startCooldown(retryAfter);
      }
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error =
            'Could not send your verification code right now. Check your connection and try again.',
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _verify() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final user = ref.read(currentAuthUserProvider);
    if (user == null || _verifying) return;

    final token = _challengeToken;
    if (token == null || token.isEmpty) {
      setState(
        () => _error = 'Tap "Resend code" first so we can send a fresh 6-digit code.',
      );
      return;
    }

    setState(() {
      _verifying = true;
      _error = null;
    });

    try {
      await ref.read(mobileOtpRepositoryProvider).verifyCode(
            email: user.email,
            code: _codeController.text.trim(),
            challengeToken: token,
          );
      await ref.read(profileRepositoryProvider).markEmailVerified(user.uid);
      ref.read(sessionVerifiedUidsProvider.notifier).update(
            (uids) => {...uids, user.uid},
          );
      if (!mounted) return;
      unawaited(HapticFeedback.mediumImpact());
      context.goNamed(AppRoutes.home);
    } on ApiError catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not verify the code right now. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _verifying = false);
    }
  }

  Future<void> _signOut() async {
    await ref.read(authRepositoryProvider).signOut();
    if (mounted) {
      context.goNamed(AppRoutes.welcome);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final textTheme = Theme.of(context).textTheme;
    final user = ref.watch(currentAuthUserProvider);
    final profileAsync = ref.watch(myProfileProvider);
    final formattedEmail =
        user != null ? displayEmail(user.email) : 'your campus email';

    ref.listen(myProfileProvider, (_, next) {
      if (!next.isLoading) {
        WidgetsBinding.instance.addPostFrameCallback((_) => _maybeAutoSend());
      }
    });

    final waitingForProfile = user != null &&
        !user.emailVerified &&
        profileAsync.isLoading;

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: const SwapBrandMark(height: 24),
        actions: [
          TextButton(
            onPressed: _verifying ? null : _signOut,
            child: const Text('Log out'),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: SafeArea(
        child: waitingForProfile
            ? Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    CircularProgressIndicator(color: c.primary),
                    const SizedBox(height: 16),
                    Text(
                      'Checking your verification status…',
                      style: textTheme.bodyMedium?.copyWith(color: c.textMuted),
                    ),
                  ],
                ),
              )
            : Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Align(
                          alignment: Alignment.centerLeft,
                          child: Container(
                            width: 48,
                            height: 48,
                            decoration: BoxDecoration(
                              color: c.primarySoft,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Icon(
                              LucideIcons.mailCheck,
                              size: 24,
                              color: c.primary,
                            ),
                          ),
                        ),
                        const SizedBox(height: 18),
                        Text(
                          'Verify your campus email',
                          style: textTheme.headlineMedium,
                        ),
                        const SizedBox(height: 8),
                        Text.rich(
                          TextSpan(
                            style: textTheme.bodyMedium?.copyWith(
                              color: c.textMuted,
                            ),
                            children: [
                              const TextSpan(
                                text:
                                    'Enter the 6-digit SwapSpace code sent to ',
                              ),
                              TextSpan(
                                text: formattedEmail,
                                style: TextStyle(
                                  color: c.text,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const TextSpan(
                                text:
                                    ' to unlock browsing, posting, and exchanges.',
                              ),
                            ],
                          ),
                        ),
                        if (_error != null) ...[
                          const SizedBox(height: 16),
                          SwapNotice(
                            tone: SwapNoticeTone.danger,
                            message: _error!,
                          ),
                        ] else if (_statusMessage != null) ...[
                          const SizedBox(height: 16),
                          SwapNotice(
                            tone: SwapNoticeTone.info,
                            message: _statusMessage!,
                          ),
                        ],
                        const SizedBox(height: 20),
                        Text(
                          '6-digit verification code',
                          style: SwapTypography.microLabel(c.textMuted),
                        ),
                        const SizedBox(height: 8),
                        TextFormField(
                          controller: _codeController,
                          keyboardType: TextInputType.number,
                          textAlign: TextAlign.center,
                          autofillHints: const [AutofillHints.oneTimeCode],
                          inputFormatters: [
                            FilteringTextInputFormatter.digitsOnly,
                            LengthLimitingTextInputFormatter(6),
                          ],
                          style: TextStyle(
                            fontFamily: SwapTypography.monoFamily,
                            fontSize: 28,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 10,
                            color: c.text,
                          ),
                          decoration: const InputDecoration(
                            hintText: '000000',
                            counterText: '',
                          ),
                          validator: (value) {
                            final digits = (value ?? '').trim();
                            if (digits.length != 6) {
                              return 'Enter all 6 digits from your email.';
                            }
                            return null;
                          },
                          onFieldSubmitted: (_) => _verify(),
                        ),
                        const SizedBox(height: 20),
                        FilledButton(
                          onPressed: _verifying ? null : _verify,
                          child: _verifying
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Text('Verify email'),
                        ),
                        const SizedBox(height: 12),
                        OutlinedButton(
                          onPressed:
                              (_sending || _verifying || _cooldownSeconds > 0)
                                  ? null
                                  : _sendCode,
                          child: _sending
                              ? const Text('Sending code...')
                              : Text(
                                  _cooldownSeconds > 0
                                      ? 'Resend code in ${_cooldownSeconds}s'
                                      : 'Resend 6-digit code',
                                ),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          'Check Spam/Junk if it does not arrive within a minute. Codes expire after 10 minutes.',
                          textAlign: TextAlign.center,
                          style: textTheme.bodySmall?.copyWith(
                            color: c.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
