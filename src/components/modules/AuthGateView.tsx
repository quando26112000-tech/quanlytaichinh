import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  FileText,
  Globe,
  ImagePlus,
  KeyRound,
  MailCheck,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { AuthAccountRecord, CurrencyCode, Language, ThemeMode } from '../../types/finance';
import { SUPPORTED_CURRENCIES } from '../../utils/accounting';
import {
  MAX_AVATAR_BYTES,
  SUPPORTED_TIMEZONES,
  detectDefaultTimezone,
  isSafeAvatarUrl,
  parseAuthIdentifier,
  validateRegistrationInput,
  type RegistrationFieldKey,
  type RegistrationPayload,
} from '../../utils/authValidation';
import { evaluatePasswordStrength, isValidEmail } from '../../utils/security';
import type { SupabaseConfigStatus } from '../../utils/supabaseConfig';
import { AppLogo } from '../ui/AppLogo';
import { Button, InputField, Modal, SelectField } from '../ui/Primitives';

export interface SignInResult {
  ok: boolean;
  error?: string;
  lockSeconds?: number;
  mfaRequired?: { factorId: string };
  needsVerification?: boolean;
  otpDestination?: string;
}

export interface SignUpResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Partial<Record<RegistrationFieldKey, string>>;
  needsEmailConfirmation?: boolean;
  needsOtpVerification?: boolean;
  otpDestination?: string;
  otpPreviewCode?: string;
  otpExpiresInSeconds?: number;
}

interface AuthGateViewProps {
  accounts: AuthAccountRecord[];
  isCloudAuth: boolean;
  cloudStatus?: SupabaseConfigStatus;
  language: Language;
  theme: ThemeMode;
  recoveryMode?: boolean;
  recoveryError?: string;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onSignIn: (identifier: string, password: string) => Promise<SignInResult>;
  onVerifyMfaSignIn?: (factorId: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  onSignUp: (payload: RegistrationPayload) => Promise<SignUpResult>;
  onVerifySignupOtp?: (identifier: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  onResendSignupOtp?: (
    identifier: string
  ) => Promise<{ ok: boolean; error?: string; otpPreviewCode?: string; otpExpiresInSeconds?: number }>;
  onResendConfirmation?: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onRequestPasswordReset?: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onVerifyRecoveryOtp?: (email: string, token: string) => Promise<{ ok: boolean; error?: string }>;
  onRecoverWithBackupCode?: (
    email: string,
    backupCode: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onCompletePasswordRecovery?: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  onCancelRecovery?: () => void;
}

type ForgotMethod = 'email' | 'otp' | 'backup';

const ALLOWED_AVATAR_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  accounts,
  isCloudAuth,
  cloudStatus,
  language,
  theme,
  recoveryMode = false,
  recoveryError = '',
  onToggleLanguage,
  onToggleTheme,
  onSignIn,
  onVerifyMfaSignIn,
  onSignUp,
  onVerifySignupOtp,
  onResendSignupOtp,
  onResendConfirmation,
  onRequestPasswordReset,
  onVerifyRecoveryOtp,
  onRecoverWithBackupCode,
  onCompletePasswordRecovery,
  onCancelRecovery,
}) => {
  const isVi = language === 'vi';
  const [mode, setMode] = useState<
    'signin' | 'signup' | 'forgot' | 'verify_notice' | 'verify_otp' | 'mfa' | 'recovery'
  >(recoveryMode ? 'recovery' : 'signin');
  const [forgotMethod, setForgotMethod] = useState<ForgotMethod>(isCloudAuth ? 'email' : 'backup');

  // Login / Signup fields
  const [displayName, setDisplayName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarMode, setAvatarMode] = useState<'upload' | 'url'>('upload');
  const [profileLang, setProfileLang] = useState<Language>(language);
  const [timezone, setTimezone] = useState<string>(() => detectDefaultTimezone());
  const [currency, setCurrency] = useState<CurrencyCode>('VND');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  // OTP & Recovery fields
  const [otpCode, setOtpCode] = useState('');
  const [signupOtpCode, setSignupOtpCode] = useState('');
  const [otpPreviewCode, setOtpPreviewCode] = useState('');
  const [otpExpiresSec, setOtpExpiresSec] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [backupCode, setBackupCode] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(recoveryError || '');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<RegistrationFieldKey, string>>>({});
  const [notice, setNotice] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);
  const [pendingIdentifier, setPendingIdentifier] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProfileLang(language);
  }, [language]);

  useEffect(() => {
    if (recoveryMode) {
      setMode('recovery');
      setPassword('');
      setConfirmPassword('');
      setError('');
      setFieldErrors({});
      setNotice('');
    }
  }, [recoveryMode]);

  useEffect(() => {
    if (recoveryError) {
      setMode('forgot');
      setForgotMethod(isCloudAuth ? 'otp' : 'backup');
      setError(recoveryError);
    }
  }, [recoveryError, isCloudAuth]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockSeconds]);

  useEffect(() => {
    if (otpExpiresSec <= 0) return;
    const id = window.setInterval(() => {
      setOtpExpiresSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [otpExpiresSec]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldownSec]);

  const pwdStrength = evaluatePasswordStrength(password);

  const clearFieldError = (key: RegistrationFieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (error) setError('');
  };

  const switchMode = (next: 'signin' | 'signup' | 'forgot') => {
    setMode(next);
    setPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setSignupOtpCode('');
    setOtpPreviewCode('');
    setBackupCode('');
    setError('');
    setFieldErrors({});
    setNotice('');
    if (next === 'forgot') {
      setForgotMethod(isCloudAuth ? 'email' : 'backup');
    }
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_AVATAR_MIMES.has(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        avatarUrl: isVi
          ? 'Chỉ hỗ trợ ảnh định dạng PNG, JPEG hoặc WebP.'
          : 'Only PNG, JPEG, or WebP images are supported.',
      }));
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setFieldErrors((prev) => ({
        ...prev,
        avatarUrl: isVi
          ? 'Kích thước ảnh đại diện tối đa 1 MB.'
          : 'Avatar image must be 1 MB or smaller.',
      }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result && isSafeAvatarUrl(result)) {
        setAvatarUrl(result);
        clearFieldError('avatarUrl');
      } else {
        setFieldErrors((prev) => ({
          ...prev,
          avatarUrl: isVi ? 'Không thể đọc tệp ảnh này.' : 'Unable to read image file.',
        }));
      }
    };
    reader.onerror = () => {
      setFieldErrors((prev) => ({
        ...prev,
        avatarUrl: isVi ? 'Lỗi tải tệp ảnh.' : 'Failed to load image file.',
      }));
    };
    reader.readAsDataURL(file);
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderStrengthMeter = () => {
    const score = pwdStrength.score;
    const barColors = [
      'bg-neutral-200 dark:bg-neutral-800',
      'bg-red-500',
      'bg-amber-500',
      'bg-sky-500',
      'bg-emerald-500',
    ];
    const labelsVi = ['Rất yếu', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'];
    const labelsEn = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
    const reqs = [
      { ok: pwdStrength.checks.minLength, label: isVi ? '≥ 8 ký tự' : '8+ chars' },
      {
        ok: pwdStrength.checks.hasUpper && pwdStrength.checks.hasLower,
        label: isVi ? 'Chữ hoa & thường' : 'Upper & lower',
      },
      { ok: pwdStrength.checks.hasDigit, label: isVi ? 'Có chữ số' : 'Number' },
      { ok: pwdStrength.checks.hasSymbol, label: isVi ? 'Ký tự đặc biệt (!@#)' : 'Special symbol' },
      { ok: pwdStrength.checks.notCommon, label: isVi ? 'Không dễ đoán' : 'Non-common' },
    ];

    return (
      <div className="space-y-2 pt-1">
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
                score >= lvl ? barColors[score] : 'bg-neutral-200 dark:bg-neutral-800'
              }`}
            />
          ))}
          <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 pl-1">
            {isVi ? labelsVi[score] : labelsEn[score]}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1">
          {reqs.map((req) => (
            <span
              key={req.label}
              className={`text-[11px] inline-flex items-center gap-1 ${
                req.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400 dark:text-neutral-500'
              }`}
            >
              <Check className={`w-3 h-3 shrink-0 ${req.ok ? 'opacity-100' : 'opacity-30'}`} />
              <span>{req.label}</span>
            </span>
          ))}
        </div>
      </div>
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setNotice('');

    if (mode === 'forgot') {
      if (!isValidEmail(identifier)) {
        setError(isVi ? 'Vui lòng nhập email hợp lệ.' : 'Please enter a valid email.');
        return;
      }

      if (forgotMethod === 'email') {
        if (!onRequestPasswordReset) return;
        setSubmitting(true);
        const res = await onRequestPasswordReset(identifier.trim());
        setSubmitting(false);
        if (!res.ok) {
          setError(res.error || (isVi ? 'Không thể gửi email khôi phục.' : 'Could not send reset email.'));
          return;
        }
        setNotice(
          isVi
            ? 'Đã gửi yêu cầu khôi phục. Bạn có thể bấm link trong Gmail hoặc chuyển sang tab "Mã OTP 6 số".'
            : 'Reset email sent. Open the link or switch to the 6-digit OTP tab.'
        );
        return;
      }

      if (forgotMethod === 'otp') {
        if (!/^\d{6,8}$/.test(otpCode.trim())) {
          setError(
            isVi
              ? 'Vui lòng nhập đúng mã xác thực 6–8 số trong email.'
              : 'Enter the 6–8 digit code from your email.'
          );
          return;
        }
        if (!onVerifyRecoveryOtp) return;
        setSubmitting(true);
        const res = await onVerifyRecoveryOtp(identifier.trim(), otpCode.trim());
        setSubmitting(false);
        if (!res.ok) {
          setError(res.error || (isVi ? 'Mã OTP không đúng hoặc đã hết hạn.' : 'Invalid or expired OTP code.'));
          return;
        }
        setPassword('');
        setConfirmPassword('');
        setMode('recovery');
        return;
      }

      if (!backupCode.trim() || backupCode.replace(/[^A-Za-z0-9]/g, '').length < 8) {
        setError(
          isVi
            ? 'Vui lòng nhập đúng mã khôi phục dự phòng (8 ký tự, VD: ABCD-2345).'
            : 'Enter a valid 8-character backup recovery code.'
        );
        return;
      }
      if (!pwdStrength.valid) {
        setError(
          isVi
            ? 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.'
            : 'New password needs 8+ chars with upper, lower, digit, and special character.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(isVi ? 'Mật khẩu xác nhận không khớp.' : 'Passwords do not match.');
        return;
      }
      if (!onRecoverWithBackupCode) {
        setError(
          isVi
            ? 'Chế độ đám mây hỗ trợ khôi phục qua Link email hoặc Mã OTP 6 số.'
            : 'Cloud mode uses email link or 6-digit OTP recovery.'
        );
        return;
      }
      setSubmitting(true);
      const res = await onRecoverWithBackupCode(identifier.trim(), backupCode.trim(), password);
      setSubmitting(false);
      if (!res.ok) {
        setError(
          res.error ||
            (isVi
              ? 'Email hoặc mã khôi phục dự phòng không chính xác (hoặc đã được sử dụng).'
              : 'Invalid or already-used recovery code.')
        );
        return;
      }
      setNotice(isVi ? 'Đặt lại mật khẩu thành công! Đang đăng nhập...' : 'Password reset succeeded! Signing in...');
      return;
    }

    if (mode === 'verify_otp') {
      if (!/^\d{6}$/.test(signupOtpCode.trim())) {
        setError(isVi ? 'Vui lòng nhập đủ 6 chữ số OTP.' : 'Enter the 6-digit OTP code.');
        return;
      }
      if (!onVerifySignupOtp) return;
      setSubmitting(true);
      const res = await onVerifySignupOtp(pendingIdentifier || identifier.trim(), signupOtpCode.trim());
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error || (isVi ? 'Mã xác thực OTP không đúng hoặc đã hết hạn.' : 'Invalid or expired OTP.'));
      }
      return;
    }

    if (mode === 'mfa') {
      if (!/^\d{6}$/.test(mfaCode.trim())) {
        setError(isVi ? 'Vui lòng nhập đúng mã xác thực 6 chữ số.' : 'Enter a valid 6-digit code.');
        return;
      }
      if (!onVerifyMfaSignIn || !mfaFactorId) return;
      setSubmitting(true);
      const res = await onVerifyMfaSignIn(mfaFactorId, mfaCode.trim());
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error || (isVi ? 'Mã xác thực 2 lớp không đúng.' : 'Invalid 2FA code.'));
      }
      return;
    }

    if (mode === 'recovery') {
      if (!pwdStrength.valid) {
        setError(
          isVi
            ? 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.'
            : 'Password must include 8+ chars, upper, lower, digit, and symbol.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(isVi ? 'Mật khẩu xác nhận không khớp.' : 'Passwords do not match.');
        return;
      }
      if (!onCompletePasswordRecovery) return;
      setSubmitting(true);
      const res = await onCompletePasswordRecovery(password);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error || (isVi ? 'Không thể đặt lại mật khẩu.' : 'Could not update password.'));
      }
      return;
    }

    if (mode === 'signin') {
      if (lockSeconds > 0) {
        setError(
          isVi
            ? `Tài khoản tạm khóa do nhập sai nhiều lần. Thử lại sau ${lockSeconds} giây.`
            : `Too many failed attempts. Retry in ${lockSeconds}s.`
        );
        return;
      }
      const parsedId = parseAuthIdentifier(identifier);
      if (!parsedId.valid) {
        setError((isVi ? parsedId.errorVi : parsedId.errorEn) || '');
        return;
      }
      if (!password) {
        setError(isVi ? 'Vui lòng nhập mật khẩu.' : 'Please enter your password.');
        return;
      }
      setSubmitting(true);
      const res = await onSignIn(parsedId.normalized, password);
      setSubmitting(false);
      if (res.mfaRequired) {
        setMfaFactorId(res.mfaRequired.factorId);
        setMfaCode('');
        setMode('mfa');
        return;
      }
      if (res.needsVerification) {
        setPendingIdentifier(res.otpDestination || parsedId.normalized);
        setMode('verify_notice');
        return;
      }
      if (!res.ok) {
        if (res.lockSeconds && res.lockSeconds > 0) {
          setLockSeconds(res.lockSeconds);
        }
        setError(res.error || (isVi ? 'Thông tin đăng nhập hoặc mật khẩu không đúng.' : 'Invalid credentials.'));
      }
      return;
    }

    // Strict Sign Up validation
    const payload: RegistrationPayload = {
      displayName,
      identifier,
      password,
      confirmPassword,
      avatarUrl,
      language: profileLang,
      timezone,
      currency,
      acceptedTerms,
    };
    const check = validateRegistrationInput(payload, isVi);
    if (!check.valid) {
      setFieldErrors(check.fieldErrors);
      setError(check.firstError || (isVi ? 'Vui lòng kiểm tra lại thông tin đăng ký.' : 'Please review your form.'));
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const res = await onSignUp(payload);
    setSubmitting(false);
    if (!res.ok) {
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      setError(res.error || (isVi ? 'Không thể tạo tài khoản.' : 'Could not create account.'));
      return;
    }
    if (res.needsOtpVerification) {
      setPendingIdentifier(res.otpDestination || check.normalizedIdentifier);
      setOtpPreviewCode(res.otpPreviewCode || '');
      setOtpExpiresSec(res.otpExpiresInSeconds || 300);
      setResendCooldownSec(60);
      setSignupOtpCode('');
      setError('');
      setNotice('');
      setMode('verify_otp');
      return;
    }
    if (res.needsEmailConfirmation) {
      setPendingIdentifier(res.otpDestination || check.normalizedIdentifier);
      setMode('verify_notice');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--app-bg)] dark:bg-black text-neutral-950 dark:text-white flex flex-col justify-between px-4 py-6 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 overflow-x-hidden">
      {/* Top Minimalist Bar */}
      <div className="max-w-lg w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <AppLogo size="md" />
          <span className="text-sm font-semibold tracking-tight">Quản lý tài chính</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={isVi ? 'Chuyển sang Tiếng Anh' : 'Switch to Vietnamese'}
            className="h-9 px-2.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#0D0E12] text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-900 active:scale-95 transition-[transform,background-color] flex items-center gap-1.5 cursor-pointer shadow-[var(--app-card-shadow)]"
          >
            <Globe className="w-3.5 h-3.5" />
            {isVi ? 'VI' : 'EN'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? (isVi ? 'Nền sáng' : 'Light mode') : isVi ? 'Đen thuần' : 'Pure black'}
            className="h-9 w-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#0D0E12] text-neutral-700 dark:text-neutral-300 hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-900 active:scale-95 transition-[transform,background-color] flex items-center justify-center cursor-pointer shadow-[var(--app-card-shadow)]"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Auth Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-lg w-full mx-auto my-6 space-y-4"
      >
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            {mode === 'signin'
              ? isVi
                ? 'Đăng nhập tài khoản'
                : 'Sign in'
              : mode === 'signup'
              ? isVi
                ? 'Tạo tài khoản mới'
                : 'Create account'
              : mode === 'verify_otp'
              ? isVi
                ? 'Xác thực mã OTP'
                : 'Verify OTP code'
              : mode === 'forgot'
              ? isVi
                ? 'Khôi phục mật khẩu'
                : 'Reset password'
              : mode === 'mfa'
              ? isVi
                ? 'Xác thực 2 lớp (2FA)'
                : 'Two-factor authentication'
              : mode === 'recovery'
              ? isVi
                ? 'Đặt mật khẩu mới'
                : 'Set new password'
              : isVi
              ? 'Xác nhận tài khoản'
              : 'Confirm your account'}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {isCloudAuth
              ? isVi
                ? 'Đồng bộ tức thời trên điện thoại & máy tính · Xác thực OTP & tùy chọn bảo mật 2 lớp (2FA).'
                : 'Synced across phone & desktop · OTP verification and optional 2FA.'
              : isVi
              ? 'Sổ tài chính trống sạch, mật khẩu & mã khôi phục được bảo vệ PBKDF2 ngay trên thiết bị.'
              : 'Clean ledger workspace · Protected password & OTP verification on this browser.'}
          </p>
        </div>

        {cloudStatus && (
          <div
            role="status"
            className={`rounded-lg px-3.5 py-2.5 text-[11px] leading-relaxed border flex items-start gap-2.5 ${
              cloudStatus.configured
                ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full mt-1 shrink-0 ${
                cloudStatus.configured ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span>{isVi ? cloudStatus.messageVi : cloudStatus.messageEn}</span>
          </div>
        )}

        <div className="bg-[var(--app-surface)] dark:bg-[#0A0A0A] border border-[var(--app-border)] rounded-xl p-5 sm:p-6 shadow-[var(--app-card-shadow)] space-y-5">
          {(mode === 'signin' || mode === 'signup') && (
            <div className="grid grid-cols-2 p-[3px] h-10 rounded-lg bg-[var(--app-surface-muted)] dark:bg-neutral-900 border border-[var(--app-border-subtle)] text-xs relative">
              {(['signin', 'signup'] as const).map((tab) => {
                const active = mode === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => switchMode(tab)}
                    className={`relative h-full rounded-md font-medium transition-colors cursor-pointer z-10 ${
                      active ? 'text-neutral-950 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-md bg-[var(--app-surface)] dark:bg-black shadow-xs -z-10"
                      />
                    )}
                    {tab === 'signin'
                      ? isVi
                        ? 'Đăng nhập'
                        : 'Sign In'
                      : isVi
                      ? 'Đăng ký'
                      : 'Sign Up'}
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'verify_notice' ? (
            <div className="space-y-4 text-center py-2">
              <div className="w-11 h-11 rounded-lg bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center mx-auto">
                <MailCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                  {isVi ? 'Kiểm tra hộp thư của bạn' : 'Check your inbox'}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed break-all">
                  {isVi
                    ? `Chúng tôi đã gửi email xác nhận đến ${pendingIdentifier || identifier}. Sau khi xác thực, bạn có thể đăng nhập trên mọi thiết bị.`
                    : `We sent verification instructions to ${pendingIdentifier || identifier}.`}
                </p>
              </div>
              {error && (
                <p role="alert" className="text-xs text-[#DC2626] dark:text-[#F87171]">
                  {error}
                </p>
              )}
              {notice && <p className="text-xs text-emerald-600 dark:text-emerald-400">{notice}</p>}
              <div className="flex flex-col gap-2 pt-1">
                {onResendConfirmation && (
                  <Button
                    variant="outline"
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      setError('');
                      setNotice('');
                      const res = await onResendConfirmation(pendingIdentifier || identifier);
                      setSubmitting(false);
                      if (res.ok) {
                        setNotice(isVi ? 'Đã gửi lại email xác nhận.' : 'Confirmation email resent.');
                      } else {
                        setError(res.error || (isVi ? 'Chưa thể gửi lại email.' : 'Could not resend email.'));
                      }
                    }}
                  >
                    {isVi ? 'Gửi lại email xác nhận' : 'Resend confirmation email'}
                  </Button>
                )}
                <Button variant="primary" type="button" onClick={() => switchMode('signin')}>
                  {isVi ? 'Quay lại đăng nhập' : 'Back to Sign In'}
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {mode === 'verify_otp' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Quay lại chỉnh sửa đăng ký' : 'Back to sign up'}</span>
                  </button>

                  <div className="rounded-lg border border-[var(--app-border-subtle)] bg-[var(--app-surface-muted)] dark:bg-neutral-900/70 p-3.5 space-y-2">
                    <div className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-200">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <p className="font-medium">
                          {isVi
                            ? 'Nhập mã OTP 6 chữ số đã gửi tới email:'
                            : 'Enter the 6-digit OTP sent to your email:'}
                        </p>
                        <p className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 break-all">
                          {pendingIdentifier}
                        </p>
                      </div>
                    </div>

                    {otpPreviewCode && (
                      <div className="rounded-md bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-900/60 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 space-y-0.5">
                        <p className="font-medium">
                          {isVi
                            ? 'Chế độ trình duyệt (chưa nối cổng Email) — Mã xác thực tạm thời:'
                            : 'Browser preview mode — Temporary email verification code:'}
                        </p>
                        <p className="font-mono text-sm font-bold tracking-[0.25em]">{otpPreviewCode}</p>
                      </div>
                    )}
                  </div>

                  <InputField
                    label={isVi ? 'Mã xác thực OTP (6 chữ số) *' : '6-digit OTP Code *'}
                    value={signupOtpCode}
                    onChange={(e) => {
                      setSignupOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (error) setError('');
                    }}
                    placeholder="123456"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="font-mono tracking-[0.25em] text-center"
                    autoFocus
                  />

                  <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span>
                      {otpExpiresSec > 0
                        ? isVi
                          ? `Hiệu lực còn: ${formatCountdown(otpExpiresSec)}`
                          : `Expires in: ${formatCountdown(otpExpiresSec)}`
                        : isVi
                        ? 'Mã OTP đã hết hạn — hãy gửi lại.'
                        : 'OTP expired — please resend.'}
                    </span>
                    {onResendSignupOtp && (
                      <button
                        type="button"
                        disabled={submitting || resendCooldownSec > 0}
                        onClick={async () => {
                          setSubmitting(true);
                          setError('');
                          setNotice('');
                          const r = await onResendSignupOtp(pendingIdentifier);
                          setSubmitting(false);
                          if (!r.ok) {
                            setError(r.error || (isVi ? 'Không thể gửi lại mã OTP.' : 'Could not resend OTP.'));
                            return;
                          }
                          if (r.otpPreviewCode) setOtpPreviewCode(r.otpPreviewCode);
                          setOtpExpiresSec(r.otpExpiresInSeconds || 300);
                          setResendCooldownSec(60);
                          setSignupOtpCode('');
                          setNotice(isVi ? 'Đã tạo & gửi mã OTP mới.' : 'A new OTP has been sent.');
                        }}
                        className="inline-flex items-center gap-1 font-medium text-[var(--app-accent)] hover:underline disabled:opacity-45 disabled:no-underline cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {resendCooldownSec > 0
                          ? isVi
                            ? `Gửi lại (${resendCooldownSec}s)`
                            : `Resend (${resendCooldownSec}s)`
                          : isVi
                          ? 'Gửi lại mã OTP'
                          : 'Resend OTP'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {mode === 'forgot' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Quay lại đăng nhập' : 'Back to sign in'}</span>
                  </button>

                  <div className={`grid ${isCloudAuth ? 'grid-cols-2' : 'grid-cols-1'} p-[3px] min-h-[38px] rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs`}>
                    {isCloudAuth ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotMethod('email');
                            setError('');
                            setNotice('');
                          }}
                          className={`h-8 rounded-md font-medium transition-colors cursor-pointer ${
                            forgotMethod === 'email'
                              ? 'bg-[var(--app-surface)] dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {isVi ? 'Link qua Email' : 'Email Link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotMethod('otp');
                            setError('');
                            setNotice('');
                          }}
                          className={`h-8 rounded-md font-medium transition-colors cursor-pointer ${
                            forgotMethod === 'otp'
                              ? 'bg-[var(--app-surface)] dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {isVi ? 'Mã OTP 6 số' : '6-Digit OTP'}
                        </button>
                      </>
                    ) : (
                      <div className="h-8 rounded-md bg-[var(--app-surface)] dark:bg-black text-neutral-950 dark:text-white font-medium flex items-center justify-center shadow-xs">
                        {isVi ? 'Mã khôi phục dự phòng (8 ký tự)' : '8-character Backup Code'}
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {isCloudAuth
                      ? forgotMethod === 'email'
                        ? isVi
                          ? 'Hệ thống gửi liên kết đặt lại mật khẩu về email. Bạn cũng có thể chuyển sang tab "Mã OTP 6 số".'
                          : 'We email a reset link, or you can enter the numeric code in the OTP tab.'
                        : isVi
                        ? 'Nhập mã xác thực 6–8 chữ số từ email khôi phục vừa nhận để đặt lại mật khẩu.'
                        : 'Enter the 6–8 digit code from your recovery email.'
                      : isVi
                      ? 'Nhập 1 trong 8 mã khôi phục dự phòng đã lưu trong mục Bảo mật để đặt lại mật khẩu.'
                      : 'Enter one of your one-time backup recovery codes saved in Security settings.'}
                  </p>
                </div>
              )}

              {mode === 'mfa' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-[var(--app-surface-muted)]/70 dark:bg-neutral-900 flex items-center gap-2.5 text-xs text-neutral-600 dark:text-neutral-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {isVi
                        ? 'Nhập mã 6 chữ số từ ứng dụng xác thực (Google Authenticator / Authy).'
                        : 'Enter the 6-digit code from your authenticator app.'}
                    </span>
                  </div>
                  <InputField
                    label={isVi ? 'Mã xác thực 6 chữ số *' : '6-digit verification code *'}
                    value={mfaCode}
                    onChange={(e) => {
                      setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (error) setError('');
                    }}
                    placeholder="123456"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                </div>
              )}

              {/* Sign-Up Structured Sections */}
              {mode === 'signup' && (
                <div className="space-y-4">
                  {/* Section 1: Login Credentials */}
                  <div className="rounded-lg border border-[var(--app-border-subtle)] bg-[var(--app-surface-muted)]/85 dark:bg-neutral-900/50 p-3.5 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      {isVi ? '1. Thông tin đăng nhập' : '1. Login Credentials'}
                    </p>
                    <InputField
                      label="Email *"
                      type="email"
                      inputMode="email"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        clearFieldError('identifier');
                      }}
                      placeholder="name@gmail.com"
                      autoComplete="email"
                      error={fieldErrors.identifier}
                    />
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        {isVi ? 'Mật khẩu *' : 'Password *'}
                      </label>
                      <div className="relative">
                        <input
                          type={showPwd ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            clearFieldError('password');
                          }}
                          placeholder={isVi ? '≥ 8 ký tự, hoa, thường, số, !@#' : '8+ chars, upper, lower, digit, !@#'}
                          autoComplete="new-password"
                          className={`w-full min-h-[44px] sm:min-h-[42px] pl-3.5 pr-11 text-[16px] sm:text-sm rounded-lg border bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 transition-[border-color,box-shadow] ${
                            fieldErrors.password
                              ? 'border-red-500 focus:ring-red-500/40'
                              : 'border-[var(--app-border)] focus:ring-neutral-900 dark:focus:ring-white/60'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          aria-label={showPwd ? (isVi ? 'Ẩn mật khẩu' : 'Hide password') : isVi ? 'Hiện mật khẩu' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                        >
                          {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">{fieldErrors.password}</p>
                      )}
                      {password.length > 0 && renderStrengthMeter()}
                    </div>
                    <InputField
                      label={isVi ? 'Xác nhận mật khẩu *' : 'Confirm password *'}
                      type={showPwd ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearFieldError('confirmPassword');
                      }}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      error={fieldErrors.confirmPassword}
                    />
                  </div>

                  {/* Section 2: Personal Profile */}
                  <div className="rounded-lg border border-[var(--app-border-subtle)] bg-[var(--app-surface-muted)]/85 dark:bg-neutral-900/50 p-3.5 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      {isVi ? '2. Hồ sơ cá nhân' : '2. Profile'}
                    </p>
                    <InputField
                      label={isVi ? 'Tên hiển thị *' : 'Display name *'}
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        clearFieldError('displayName');
                      }}
                      placeholder={isVi ? 'VD: Nguyễn Minh Quân' : 'e.g. Alex Nguyen'}
                      autoComplete="name"
                      error={fieldErrors.displayName}
                    />

                    {/* Optional Avatar Picker */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                          {isVi ? 'Ảnh đại diện (tùy chọn)' : 'Avatar (optional)'}
                        </span>
                        <div className="flex items-center gap-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setAvatarMode('upload')}
                            className={`px-2 py-0.5 rounded cursor-pointer ${
                              avatarMode === 'upload'
                                ? 'bg-neutral-900 text-white dark:bg-white dark:text-black font-medium'
                                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                            }`}
                          >
                            {isVi ? 'Tải ảnh' : 'Upload'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAvatarMode('url')}
                            className={`px-2 py-0.5 rounded cursor-pointer ${
                              avatarMode === 'url'
                                ? 'bg-neutral-900 text-white dark:bg-white dark:text-black font-medium'
                                : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                            }`}
                          >
                            URL
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212] flex items-center justify-center overflow-hidden shrink-0">
                          {avatarUrl && isSafeAvatarUrl(avatarUrl) ? (
                            <img src={avatarUrl} alt="Avatar preview" className="w-full h-full object-cover" />
                          ) : (
                            <ImagePlus className="w-4 h-4 text-neutral-400" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          {avatarMode === 'upload' ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={handleAvatarFileChange}
                              />
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="h-9 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212] text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer"
                              >
                                {isVi ? 'Chọn ảnh PNG/JPG/WebP' : 'Choose PNG/JPG/WebP'}
                              </button>
                              {avatarUrl && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAvatarUrl('');
                                    clearFieldError('avatarUrl');
                                  }}
                                  className="h-9 px-2 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  {isVi ? 'Xóa' : 'Remove'}
                                </button>
                              )}
                            </div>
                          ) : (
                            <input
                              type="url"
                              value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                              onChange={(e) => {
                                setAvatarUrl(e.target.value);
                                clearFieldError('avatarUrl');
                              }}
                              placeholder="https://example.com/avatar.jpg"
                              className="w-full h-9 px-3 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white/60"
                            />
                          )}
                          <p className="text-[10px] text-neutral-400 mt-1">
                            {isVi ? 'Tối đa 1 MB (PNG, JPEG, WebP) hoặc đường dẫn HTTPS.' : 'Max 1 MB (PNG, JPEG, WebP) or HTTPS URL.'}
                          </p>
                        </div>
                      </div>
                      {fieldErrors.avatarUrl && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">{fieldErrors.avatarUrl}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <SelectField
                        label={isVi ? 'Ngôn ngữ' : 'Language'}
                        value={profileLang}
                        onChange={(e) => {
                          setProfileLang(e.target.value as Language);
                          clearFieldError('language');
                        }}
                        options={[
                          { value: 'vi', label: 'Tiếng Việt' },
                          { value: 'en', label: 'English' },
                        ]}
                      />
                      <SelectField
                        label={isVi ? 'Múi giờ' : 'Timezone'}
                        value={timezone}
                        onChange={(e) => {
                          setTimezone(e.target.value);
                          clearFieldError('timezone');
                        }}
                        options={SUPPORTED_TIMEZONES.map((tz) => ({
                          value: tz.value,
                          label: isVi ? tz.labelVi : tz.labelEn,
                        }))}
                      />
                    </div>

                    <SelectField
                      label={isVi ? 'Tiền tệ chính' : 'Primary Currency'}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                      options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
                    />
                  </div>

                  {/* Section 3: Verification Note & Legal Consent */}
                  <div className="rounded-lg border border-[var(--app-border-subtle)] bg-[var(--app-surface-muted)]/85 dark:bg-neutral-900/50 p-3.5 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      {isVi ? '3. Xác minh & Điều khoản' : '3. Verification & Legal'}
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed flex items-start gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {isVi
                          ? 'Bước tiếp theo sẽ xác thực mã OTP 6 chữ số gửi qua email. Sau khi đăng nhập, bạn có thể bật xác thực 2 yếu tố (2FA) trong mục Cài đặt → Bảo mật.'
                          : 'Next step verifies a 6-digit email OTP. You can enable 2FA anytime in Settings → Security.'}
                      </span>
                    </p>
                    <label className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          clearFieldError('acceptedTerms');
                        }}
                        className="mt-0.5 w-4 h-4 rounded border-neutral-300 dark:border-neutral-600 accent-[var(--app-accent)] shrink-0 cursor-pointer"
                      />
                      <span className="leading-relaxed">
                        {isVi ? 'Tôi đồng ý với ' : 'I agree to the '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalModal('terms');
                          }}
                          className="font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                        >
                          {isVi ? 'Điều khoản dịch vụ' : 'Terms of Service'}
                        </button>
                        {isVi ? ' và ' : ' & '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalModal('privacy');
                          }}
                          className="font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                        >
                          {isVi ? 'Chính sách bảo mật' : 'Privacy Policy'}
                        </button>
                        .
                      </span>
                    </label>
                    {fieldErrors.acceptedTerms && (
                      <p className="text-[11px] text-red-600 dark:text-red-400">{fieldErrors.acceptedTerms}</p>
                    )}
                  </div>
                </div>
              )}

              {(mode === 'signin' || mode === 'forgot') && (
                <InputField
                  label="Email *"
                  type="email"
                  inputMode="email"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="name@gmail.com"
                  autoComplete="email"
                />
              )}

              {mode === 'forgot' && forgotMethod === 'otp' && (
                <InputField
                  label={isVi ? 'Mã OTP từ email *' : 'Email OTP Code *'}
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8));
                    if (error) setError('');
                  }}
                  placeholder="123456"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              )}

              {mode === 'forgot' && forgotMethod === 'backup' && (
                <InputField
                  label={isVi ? 'Mã khôi phục dự phòng (8 ký tự) *' : 'Backup Recovery Code *'}
                  value={backupCode}
                  onChange={(e) => {
                    const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9);
                    setBackupCode(cleaned);
                    if (error) setError('');
                  }}
                  placeholder="ABCD-2345"
                  autoComplete="off"
                  className="font-mono tracking-wider uppercase"
                />
              )}

              {(mode === 'signin' ||
                mode === 'recovery' ||
                (mode === 'forgot' && forgotMethod === 'backup')) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      {mode === 'recovery' || (mode === 'forgot' && forgotMethod === 'backup')
                        ? isVi
                          ? 'Mật khẩu mới *'
                          : 'New Password *'
                        : isVi
                        ? 'Mật khẩu *'
                        : 'Password *'}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-[11px] font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white cursor-pointer"
                      >
                        {isVi ? 'Quên mật khẩu?' : 'Forgot password?'}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder={
                        mode === 'signin'
                          ? isVi
                            ? 'Nhập mật khẩu'
                            : 'Enter your password'
                          : isVi
                          ? '≥ 8 ký tự, hoa, thường, số, !@#'
                          : '8+ chars, upper, lower, digit, !@#'
                      }
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      className="w-full min-h-[44px] sm:min-h-[42px] pl-3.5 pr-11 text-[16px] sm:text-sm rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white/60 transition-[border-color,box-shadow]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label={showPwd ? (isVi ? 'Ẩn mật khẩu' : 'Hide password') : isVi ? 'Hiện mật khẩu' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {(mode === 'recovery' || (mode === 'forgot' && forgotMethod === 'backup')) &&
                    password.length > 0 &&
                    renderStrengthMeter()}
                </div>
              )}

              {(mode === 'recovery' || (mode === 'forgot' && forgotMethod === 'backup')) && (
                <InputField
                  label={isVi ? 'Xác nhận mật khẩu *' : 'Confirm Password *'}
                  type={showPwd ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              )}

              {error && (
                <div role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200/80 dark:border-red-900/60 px-3 py-2 space-y-1">
                  <p className="text-xs text-[#DC2626] dark:text-[#F87171] leading-relaxed">{error}</p>
                  {mode === 'signup' &&
                    (error.toLowerCase().includes('đã có tài khoản') ||
                      error.toLowerCase().includes('đã được đăng ký') ||
                      error.toLowerCase().includes('already registered')) && (
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className="text-xs font-medium text-neutral-950 dark:text-white underline underline-offset-2 cursor-pointer"
                      >
                        {isVi ? 'Chuyển sang Đăng nhập →' : 'Switch to Sign In →'}
                      </button>
                    )}
                </div>
              )}

              {notice && (
                <p role="status" className="text-xs text-emerald-600 dark:text-emerald-400 leading-relaxed">
                  {notice}
                </p>
              )}

              <Button
                variant="primary"
                type="submit"
                disabled={submitting || (mode === 'signin' && lockSeconds > 0)}
                className="w-full h-11"
                icon={
                  mode === 'signup' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : mode === 'mfa' || mode === 'recovery' || mode === 'forgot' || mode === 'verify_otp' ? (
                    <KeyRound className="w-4 h-4" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )
                }
              >
                {submitting
                  ? isVi
                    ? 'Đang xử lý...'
                    : 'Processing...'
                  : mode === 'signin'
                  ? lockSeconds > 0
                    ? isVi
                      ? `Thử lại sau ${lockSeconds}s`
                      : `Retry in ${lockSeconds}s`
                    : isVi
                    ? 'Đăng nhập'
                    : 'Sign In'
                  : mode === 'signup'
                  ? isVi
                    ? 'Đăng ký & Nhận mã xác thực'
                    : 'Sign Up & Verify'
                  : mode === 'verify_otp'
                  ? isVi
                    ? 'Xác thực & Kích hoạt tài khoản'
                    : 'Verify & Activate'
                  : mode === 'forgot'
                  ? forgotMethod === 'email'
                    ? isVi
                      ? 'Gửi liên kết khôi phục'
                      : 'Send reset link'
                    : forgotMethod === 'otp'
                    ? isVi
                      ? 'Xác nhận mã OTP'
                      : 'Verify OTP'
                    : isVi
                    ? 'Đặt lại mật khẩu bằng mã dự phòng'
                    : 'Reset with backup code'
                  : mode === 'mfa'
                  ? isVi
                    ? 'Xác nhận mã 2FA'
                    : 'Verify code'
                  : isVi
                  ? 'Lưu mật khẩu mới'
                  : 'Save new password'}
              </Button>

              {mode === 'mfa' && (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="w-full text-center text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                >
                  {isVi ? 'Quay lại đăng nhập' : 'Back to Sign In'}
                </button>
              )}

              {mode === 'recovery' && onCancelRecovery && (
                <button
                  type="button"
                  onClick={() => {
                    onCancelRecovery();
                    switchMode('signin');
                  }}
                  className="w-full text-center text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                >
                  {isVi ? 'Hủy & quay lại đăng nhập' : 'Cancel & back to Sign In'}
                </button>
              )}
            </form>
          )}

          {/* Local-only device switcher */}
          {!isCloudAuth && accounts.length > 0 && (mode === 'signin' || mode === 'signup') && (
            <div className="pt-4 border-t border-[var(--app-border-subtle)] space-y-2">
              <p className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                {isVi ? 'Tài khoản cục bộ trên thiết bị này' : 'Local accounts on this browser'}
              </p>
              <div className="space-y-1.5">
                {accounts
                  .filter((acc) => Boolean(acc.email))
                  .map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        setMode('signin');
                        setIdentifier(acc.email);
                        setPassword('');
                        setError('');
                      }}
                      className="w-full px-3 py-2.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-chrome)]/60 dark:bg-neutral-900/40 hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-900/70 active:scale-[0.985] transition-[transform,background-color] flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {acc.avatarUrl && isSafeAvatarUrl(acc.avatarUrl) ? (
                          <img
                            src={acc.avatarUrl}
                            alt={acc.name}
                            className="w-8 h-8 rounded-lg object-cover shrink-0 border border-black/10 dark:border-white/15"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-[var(--app-accent)] text-[var(--app-accent-fg)] flex items-center justify-center text-xs font-semibold shrink-0">
                            {acc.avatarInitials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                            {acc.name}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                            {acc.email}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 shrink-0">
                        {isVi ? 'Chọn →' : 'Select →'}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Inline Legal Terms & Privacy Modal */}
      <Modal
        open={Boolean(legalModal)}
        onClose={() => setLegalModal(null)}
        title={
          legalModal === 'privacy'
            ? isVi
              ? 'Chính sách bảo mật'
              : 'Privacy Policy'
            : isVi
            ? 'Điều khoản dịch vụ'
            : 'Terms of Service'
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setLegalModal(null)}>
              {isVi ? 'Đóng' : 'Close'}
            </Button>
            {mode === 'signup' && (
              <Button
                variant="primary"
                onClick={() => {
                  setAcceptedTerms(true);
                  clearFieldError('acceptedTerms');
                  setLegalModal(null);
                }}
              >
                {isVi ? 'Tôi đồng ý' : 'I agree'}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-3 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
          <div className="flex items-center gap-2 text-neutral-900 dark:text-white font-medium">
            <FileText className="w-4 h-4 text-[var(--app-accent)]" />
            <span>
              {isVi ? 'Phiên bản hiệu lực: 12/2026' : 'Effective version: 2026-12'}
            </span>
          </div>
          {legalModal === 'privacy' ? (
            <>
              <p>
                {isVi
                  ? '1. Dữ liệu thu thập: Tên hiển thị, Email dùng để định danh & xác thực tài khoản, múi giờ/ngôn ngữ hiển thị, ảnh đại diện (tùy chọn) và dữ liệu sổ thu chi do chính bạn nhập.'
                  : '1. Data collected: Display name, email address for account identity and OTP verification, language/timezone preferences, optional avatar, and ledger data you enter.'}
              </p>
              <p>
                {isVi
                  ? '2. Lưu trữ & Bảo vệ: Mật khẩu và mã khôi phục luôn được băm an toàn (PBKDF2 / Supabase Auth). Khi kết nối đám mây, dữ liệu mỗi tài khoản được cô lập riêng theo quyền sở hữu.'
                  : '2. Storage & Protection: Passwords and recovery codes are hashed securely. In cloud mode, each account’s records are strictly isolated.'}
              </p>
              <p>
                {isVi
                  ? '3. Quyền của bạn: Bạn có toàn quyền xuất file CSV, chỉnh sửa hồ sơ hoặc xóa dữ liệu giao dịch bất cứ lúc nào trong ứng dụng.'
                  : '3. Your control: You may export CSV records, update your profile, or delete transactions anytime.'}
              </p>
            </>
          ) : (
            <>
              <p>
                {isVi
                  ? '1. Phạm vi sử dụng: Ứng dụng hỗ trợ ghi chép thu chi, phân bổ ngân sách, quản lý tài sản/công nợ và lập báo cáo tài chính cá nhân hoặc hộ kinh doanh.'
                  : '1. Scope: This application helps track income/expenses, monthly allocations, assets/loans, and financial reports.'}
              </p>
              <p>
                {isVi
                  ? '2. Trách nhiệm tài khoản: Người dùng chịu trách nhiệm bảo mật mật khẩu, mã OTP xác thực và các mã khôi phục dự phòng cá nhân.'
                  : '2. Account responsibility: Keep your password, OTP verification codes, and backup recovery codes confidential.'}
              </p>
              <p>
                {isVi
                  ? '3. Dữ liệu & Tuân thủ: Không tải lên nội dung độc hại hoặc ảnh giả mạo. Các số liệu kế toán hiển thị mang tính hỗ trợ quản lý; vui lòng đối chiếu chứng từ gốc khi quyết toán thuế.'
                  : '3. Compliance: Do not upload harmful content. Verify official receipts for statutory tax filings.'}
              </p>
            </>
          )}
        </div>
      </Modal>

      <p className="max-w-lg w-full mx-auto text-center text-[11px] text-neutral-400 dark:text-neutral-600">
        {isCloudAuth
          ? isVi
            ? 'Đồng bộ đám mây Supabase · Bảo vệ phiên đăng nhập & cô lập dữ liệu từng tài khoản'
            : 'Cloud Sync · Protected Auth & Row-Level Data Isolation'
          : isVi
          ? 'Chế độ lưu trữ trình duyệt · Mật khẩu PBKDF2 & xác thực OTP 6 chữ số'
          : 'Browser Storage Mode · PBKDF2 Hashing & 6-Digit OTP Verification'}
      </p>
    </div>
  );
};
