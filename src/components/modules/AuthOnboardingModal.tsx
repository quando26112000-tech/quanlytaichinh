import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  AccountingMode,
  CurrencyCode,
  Language,
  WorkspaceData,
  WorkspaceType,
} from '../../types/finance';
import { computeInitials, createCleanCoa } from '../../data/seedData';
import { getCurrentYearMonth, getTodayIsoDate } from '../../utils/accounting';
import { Button, DropdownSelect, InputField, Modal, SelectField } from '../ui/Primitives';
import { AppLogo } from '../ui/AppLogo';

type AuthScreen =
  | 'welcome'
  | 'signin'
  | 'signup'
  | 'verify_email'
  | 'forgot'
  | 'reset'
  | 'mfa'
  | 'biometric'
  | 'session_expired'
  | 'recovery'
  | 'logout_confirm';

interface AuthOnboardingModalProps {
  open: boolean;
  initialMode: 'auth' | 'onboarding';
  initialAuthScreen?: AuthScreen;
  language: Language;
  onClose: () => void;
  onCompleteAuth: (name: string, email: string) => void;
  onCompleteOnboarding: (workspace: WorkspaceData) => void;
  onSignOut?: () => void;
}

export const AuthOnboardingModal: React.FC<AuthOnboardingModalProps> = ({
  open,
  initialMode,
  initialAuthScreen = 'signin',
  language,
  onClose,
  onCompleteAuth,
  onCompleteOnboarding,
  onSignOut,
}) => {
  const isVi = language === 'vi';
  const [flowMode, setFlowMode] = useState<'auth' | 'onboarding'>(initialMode);
  const [authScreen, setAuthScreen] = useState<AuthScreen>(initialAuthScreen);

  // Auth form state
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [mfaInput, setMfaInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [onboardingError, setOnboardingError] = useState('');

  useEffect(() => {
    if (open) {
      setFlowMode(initialMode);
      setAuthScreen(initialAuthScreen);
      setAuthError('');
      setOnboardingError('');
      if (initialMode === 'onboarding') {
        setStep(1);
      }
    }
  }, [open, initialMode, initialAuthScreen]);

  // 10-step Onboarding Wizard state
  const [step, setStep] = useState(1);
  const [accountType, setAccountType] = useState<WorkspaceType>('personal');
  const [wsName, setWsName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('VND');
  const [country, setCountry] = useState('Việt Nam');
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh (UTC+7)');
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [initAccountName, setInitAccountName] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [accMode, setAccMode] = useState<AccountingMode>('basic');

  const pwdStrength =
    password.length >= 12 && /[A-Z]/.test(password) && /[0-9]/.test(password)
      ? { label: isVi ? 'Rất mạnh' : 'Strong', color: 'bg-[#16A34A]', width: 'w-full' }
      : password.length >= 8
      ? { label: isVi ? 'Trung bình' : 'Medium', color: 'bg-[#F59E0B]', width: 'w-2/3' }
      : { label: isVi ? 'Yếu' : 'Weak', color: 'bg-[#DC2626]', width: 'w-1/3' };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!email.includes('@')) {
      setAuthError(isVi ? 'Email không đúng định dạng.' : 'Invalid email format.');
      return;
    }
    if (password.length < 6) {
      setAuthError(isVi ? 'Mật khẩu tối thiểu 6 ký tự.' : 'Password must be at least 6 characters.');
      return;
    }
    if (authScreen === 'signup') {
      setAuthScreen('verify_email');
      return;
    }
    setAuthScreen('mfa');
  };

  const finishOnboarding = () => {
    const bal = Math.max(0, Number(openingBalance) || 0);
    const today = getTodayIsoDate();
    const ym = getCurrentYearMonth();
    const [yrStr, moStr] = ym.split('-');
    const lastDay = String(new Date(Number(yrStr), Number(moStr), 0).getDate()).padStart(2, '0');
    const resolvedName = fullName.trim() || (isVi ? 'Chủ sở hữu' : 'Owner');
    const newWs: WorkspaceData = {
      id: `ws-${Date.now()}`,
      name: wsName.trim() || (isVi ? 'Không gian mới' : 'New Workspace'),
      type: accountType,
      currency,
      country,
      timezone,
      accountingMode: accMode,
      fiscalYearStartMonth: 1,
      monthlyIncomePlan: 0,
      accounts: [
        {
          id: `acc-${Date.now()}`,
          name: initAccountName.trim() || (isVi ? 'Tài khoản chính' : 'Primary Account'),
          type: 'bank',
          institution: initAccountName.trim() || (isVi ? 'Ngân hàng' : 'Bank'),
          accountNumberMasked: '•••• 1001',
          currency,
          openingBalance: bal,
          currentBalance: bal,
          availableBalance: bal,
          ledgerAccountCode: '112',
          status: 'active',
          openedAt: today,
          lastReconciledAt: today,
        },
      ],
      transactions: [],
      recurringRules: [],
      budgets: [],
      goals: selectedGoals.map((g, i) => ({
        id: `gl-new-${Date.now()}-${i}`,
        name: g,
        targetAmount: 100_000_000,
        currentAmount: 0,
        targetDate: `${Number(yrStr) + 1}-12-31`,
        priority: 'medium',
      })),
      assets: [],
      loans: [],
      chartOfAccounts: createCleanCoa(accountType),
      periods: [
        {
          id: `per-${ym}`,
          label: `Tháng ${Number(moStr)}/${yrStr}`,
          startDate: `${ym}-01`,
          endDate: `${ym}-${lastDay}`,
          status: 'open',
        },
      ],
      journalEntries: [],
      invoices: [],
      team: [
        {
          id: `tm-${Date.now()}`,
          name: resolvedName,
          email: email.trim(),
          title: isVi ? 'Chủ sở hữu' : 'Owner',
          role: 'owner',
          department: isVi ? 'Quản lý' : 'Management',
          status: 'active',
          lastActiveAt: today,
          avatarInitials: computeInitials(resolvedName),
        },
      ],
      approvals: [],
      documents: [],
    };
    onCompleteOnboarding(newWs);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        flowMode === 'auth'
          ? isVi
            ? 'Xác thực Tài khoản & Bảo mật'
            : 'Authentication & Access'
          : isVi
          ? `Hướng dẫn Khởi tạo Không gian (${step}/10)`
          : `Guided Onboarding (${step}/10)`
      }
      size="lg"
    >
      {/* Switcher between Auth Screens and 10-Step Onboarding */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center gap-2">
          <Button
            variant={flowMode === 'auth' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setFlowMode('auth')}
          >
            {isVi ? 'Luồng Xác thực (Auth)' : 'Auth Screens'}
          </Button>
          <Button
            variant={flowMode === 'onboarding' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setFlowMode('onboarding')}
          >
            {isVi ? 'Khởi tạo 10 bước (Onboarding)' : '10-Step Onboarding'}
          </Button>
        </div>

        {flowMode === 'auth' && (
          <DropdownSelect
            size="sm"
            value={authScreen}
            onChange={(val) => setAuthScreen(val as AuthScreen)}
            ariaLabel="Select authentication screen state"
            options={[
              { value: 'welcome', label: isVi ? '1. Màn hình chào mừng' : '1. Welcome' },
              { value: 'signin', label: isVi ? '2. Đăng nhập' : '2. Sign In' },
              { value: 'signup', label: isVi ? '3. Đăng ký tài khoản' : '3. Sign Up' },
              { value: 'verify_email', label: isVi ? '4. Xác minh Email' : '4. Email Verification' },
              { value: 'forgot', label: isVi ? '5. Quên mật khẩu' : '5. Forgot Password' },
              { value: 'reset', label: isVi ? '6. Đặt lại mật khẩu' : '6. Reset Password' },
              { value: 'mfa', label: isVi ? '7. Xác thực 2 lớp (MFA)' : '7. MFA Challenge' },
              { value: 'biometric', label: isVi ? '8. Mở khóa sinh trắc học' : '8. Biometric Unlock' },
              { value: 'session_expired', label: isVi ? '9. Phiên hết hạn' : '9. Session Expired' },
              { value: 'recovery', label: isVi ? '10. Khôi phục tài khoản' : '10. Account Recovery' },
              { value: 'logout_confirm', label: isVi ? '11. Xác nhận đăng xuất' : '11. Logout Confirmation' },
            ]}
          />
        )}
      </div>

      {flowMode === 'auth' ? (
        <div className="max-w-md mx-auto py-2 space-y-4">
          {authScreen === 'welcome' && (
            <div className="text-center space-y-4 py-4">
              <AppLogo size="lg" className="mx-auto" />
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-white">
                {isVi ? 'Chào mừng đến với Quản lý tài chính' : 'Welcome to Quản lý tài chính'}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                {isVi
                  ? 'Hệ điều hành tài chính hợp nhất cho cá nhân, gia đình và kế toán doanh nghiệp chuẩn kép.'
                  : 'Unified financial operating system for individuals, families, and double-entry business accounting.'}
              </p>
              <div className="flex flex-col gap-2 pt-2">
                <Button variant="primary" onClick={() => setAuthScreen('signin')}>
                  {isVi ? 'Đăng nhập' : 'Sign In'}
                </Button>
                <Button variant="outline" onClick={() => setAuthScreen('signup')}>
                  {isVi ? 'Tạo tài khoản mới' : 'Create Account'}
                </Button>
              </div>
            </div>
          )}

          {(authScreen === 'signin' || authScreen === 'signup') && (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authScreen === 'signup' && (
                <InputField
                  label={isVi ? 'Họ và tên' : 'Full Name'}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              )}
              <InputField
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  {isVi ? 'Mật khẩu' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[42px] pl-3 pr-10 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121212]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {authScreen === 'signup' && (
                  <div className="space-y-1 pt-1">
                    <div className="h-1.5 w-full bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                      <div className={`h-full ${pwdStrength.color} ${pwdStrength.width} rounded-full`} />
                    </div>
                    <p className="text-[11px] text-neutral-500">
                      {isVi ? 'Độ mạnh mật khẩu:' : 'Strength:'} {pwdStrength.label}
                    </p>
                  </div>
                )}
              </div>

              {authError && <p className="text-xs text-[#DC2626]">{authError}</p>}

              <Button variant="primary" type="submit" className="w-full">
                {authScreen === 'signin' ? (isVi ? 'Đăng nhập an toàn' : 'Sign In') : isVi ? 'Đăng ký tài khoản' : 'Create Account'}
              </Button>

              <div className="grid grid-cols-3 gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => onCompleteAuth(fullName, email)}>Google</Button>
                <Button variant="outline" size="sm" onClick={() => onCompleteAuth(fullName, email)}>Apple</Button>
                <Button variant="outline" size="sm" onClick={() => onCompleteAuth(fullName, email)}>SSO</Button>
              </div>
            </form>
          )}

          {authScreen === 'verify_email' && (
            <div className="text-center space-y-4 py-3">
              <Mail className="w-10 h-10 text-neutral-900 dark:text-white mx-auto" />
              <h3 className="text-base font-semibold">{isVi ? 'Xác minh địa chỉ Email' : 'Verify Your Email'}</h3>
              <p className="text-xs text-neutral-500">
                {isVi ? `Đã gửi liên kết xác minh tới ${email}.` : `Verification link sent to ${email}.`}
              </p>
              <Button
                variant="primary"
                onClick={() => {
                  setFlowMode('onboarding');
                  setStep(1);
                }}
              >
                {isVi ? 'Đã xác minh → Tiếp tục Khởi tạo' : 'Verified → Start Onboarding'}
              </Button>
            </div>
          )}

          {authScreen === 'forgot' && (
            <div className="space-y-4">
              <InputField label={isVi ? 'Email khôi phục' : 'Recovery Email'} value={email} onChange={(e) => setEmail(e.target.value)} />
              <Button variant="primary" className="w-full" onClick={() => setAuthScreen('reset')}>
                {isVi ? 'Gửi mã đặt lại mật khẩu' : 'Send Reset Link'}
              </Button>
            </div>
          )}

          {authScreen === 'reset' && (
            <div className="space-y-4">
              <InputField label={isVi ? 'Mật khẩu mới' : 'New Password'} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button variant="primary" className="w-full" onClick={() => setAuthScreen('signin')}>
                {isVi ? 'Cập nhật mật khẩu & Đăng nhập' : 'Update & Sign In'}
              </Button>
            </div>
          )}

          {authScreen === 'mfa' && (
            <div className="space-y-4 text-center">
              <ShieldCheck className="w-10 h-10 text-[#16A34A] mx-auto" />
              <h3 className="text-base font-semibold">{isVi ? 'Xác thực 2 lớp (MFA)' : 'Two-Factor Verification'}</h3>
              <InputField
                label={isVi ? 'Mã OTP 6 chữ số' : '6-Digit TOTP Code'}
                value={mfaInput}
                onChange={(e) => {
                  setMfaInput(e.target.value);
                  if (authError) setAuthError('');
                }}
                error={authError}
              />
              <Button
                variant="primary"
                className="w-full"
                onClick={() => {
                  if (!/^\d{6}$/.test(mfaInput.trim())) {
                    setAuthError(isVi ? 'Vui lòng nhập đủ 6 chữ số OTP.' : 'Enter a valid 6-digit OTP code.');
                    return;
                  }
                  onCompleteAuth(fullName, email);
                  onClose();
                }}
              >
                {isVi ? 'Xác nhận & Vào không gian' : 'Verify & Enter'}
              </Button>
            </div>
          )}

          {authScreen === 'biometric' && (
            <div className="text-center space-y-4 py-4">
              <Fingerprint className="w-12 h-12 text-neutral-900 dark:text-white mx-auto" />
              <h3 className="text-base font-semibold">{isVi ? 'Mở khóa bằng Face ID / Vân tay' : 'Biometric Unlock'}</h3>
              <p className="text-xs text-neutral-500">
                {isVi ? 'Chạm cảm biến để mở khóa phiên làm việc an toàn.' : 'Verify biometrics to unlock your financial workspace.'}
              </p>
              <Button
                variant="primary"
                onClick={() => {
                  onCompleteAuth(fullName, email);
                  onClose();
                }}
              >
                {isVi ? 'Xác thực sinh trắc học' : 'Unlock with Biometrics'}
              </Button>
            </div>
          )}

          {authScreen === 'session_expired' && (
            <div className="text-center space-y-4 py-4">
              <Lock className="w-10 h-10 text-amber-500 mx-auto" />
              <h3 className="text-base font-semibold">{isVi ? 'Phiên làm việc đã hết hạn' : 'Session Expired'}</h3>
              <p className="text-xs text-neutral-500">
                {isVi ? 'Vì an toàn tài chính, hệ thống tự động khóa sau 30 phút không hoạt động.' : 'Session timed out after 30 minutes of inactivity.'}
              </p>
              <Button variant="primary" onClick={() => setAuthScreen('signin')}>
                {isVi ? 'Đăng nhập lại' : 'Sign In Again'}
              </Button>
            </div>
          )}

          {authScreen === 'recovery' && (
            <div className="text-center space-y-4 py-4">
              <ShieldAlert className="w-10 h-10 text-neutral-900 dark:text-white mx-auto" />
              <h3 className="text-base font-semibold">{isVi ? 'Khôi phục quyền truy cập tài khoản' : 'Account Recovery'}</h3>
              <p className="text-xs text-neutral-500">
                {isVi ? 'Sử dụng mã khôi phục dự phòng hoặc xác minh danh tính doanh nghiệp.' : 'Use a backup recovery code or enterprise admin verification.'}
              </p>
              <Button variant="outline" onClick={() => setAuthScreen('signin')}>
                {isVi ? 'Quay lại đăng nhập' : 'Back to Sign In'}
              </Button>
            </div>
          )}

          {authScreen === 'logout_confirm' && (
            <div className="text-center space-y-4 py-4">
              <LogOut className="w-10 h-10 text-[#DC2626] mx-auto" />
              <h3 className="text-base font-semibold">{isVi ? 'Xác nhận đăng xuất phiên làm việc?' : 'Confirm Sign Out?'}</h3>
              <p className="text-xs text-neutral-500 leading-relaxed">
                {isVi
                  ? 'Dữ liệu đã lưu cục bộ trên trình duyệt sẽ được giữ nguyên. Bạn sẽ cần xác thực lại để truy cập không gian làm việc.'
                  : 'Your locally saved state stays preserved. You will need to re-authenticate to unlock the workspace.'}
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <Button variant="outline" onClick={onClose}>
                  {isVi ? 'Ở lại phiên làm việc' : 'Stay Signed In'}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    onSignOut?.();
                    setAuthScreen('signin');
                  }}
                >
                  {isVi ? 'Đăng xuất ngay' : 'Sign Out'}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* 10-Step Guided Onboarding Wizard */
        <div className="space-y-5">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-neutral-500">
              <span>{isVi ? `Bước ${step} / 10` : `Step ${step} of 10`}</span>
              <span className="font-mono">{step * 10}%</span>
            </div>
            <div className="h-2 w-full bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
              <div className="h-full bg-neutral-950 dark:bg-white rounded-full transition-all" style={{ width: `${step * 10}%` }} />
            </div>
          </div>

          <div className="min-h-[180px] py-2">
            {step === 1 && (
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
                  {isVi ? 'Bước 1: Chào mừng đến với Quản lý tài chính' : 'Step 1: Welcome to Quản lý tài chính'}
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  {isVi
                    ? 'Chỉ mất 2 phút để thiết lập không gian tài chính chuẩn xác, tách biệt hoàn toàn giữa cá nhân, gia đình và doanh nghiệp.'
                    : 'Set up an isolated, accounting-grade workspace tailored to your personal, family, or business needs.'}
                </p>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">{isVi ? 'Bước 2: Chọn loại hình tài khoản' : 'Step 2: Select Account Type'}</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ['personal', isVi ? 'Cá nhân' : 'Personal'],
                      ['family', isVi ? 'Gia đình' : 'Family'],
                      ['freelancer', 'Freelancer'],
                      ['business', isVi ? 'Doanh nghiệp' : 'Business'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAccountType(val)}
                      className={`p-3 rounded-lg border text-left text-sm font-medium cursor-pointer ${
                        accountType === val
                          ? 'border-neutral-950 dark:border-white bg-neutral-900/10 dark:bg-white/10 text-neutral-900 dark:text-white'
                          : 'border-neutral-200 dark:border-neutral-700'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 3 && (
              <InputField
                label={isVi ? 'Bước 3: Đặt tên Không gian làm việc *' : 'Step 3: Workspace Name *'}
                value={wsName}
                onChange={(e) => {
                  setWsName(e.target.value);
                  if (onboardingError) setOnboardingError('');
                }}
                error={onboardingError}
              />
            )}

            {step === 4 && (
              <SelectField
                label={isVi ? 'Bước 4: Chọn đơn vị tiền tệ mặc định' : 'Step 4: Default Currency'}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                options={[
                  { value: 'VND', label: 'VND (₫ — Việt Nam Đồng)' },
                  { value: 'USD', label: 'USD ($ — US Dollar)' },
                  { value: 'EUR', label: 'EUR (€)' },
                ]}
              />
            )}

            {step === 5 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InputField label={isVi ? 'Bước 5: Quốc gia' : 'Step 5: Country'} value={country} onChange={(e) => setCountry(e.target.value)} />
                <InputField label={isVi ? 'Múi giờ' : 'Timezone'} value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              </div>
            )}

            {step === 6 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">{isVi ? 'Bước 6: Chọn mục tiêu tài chính' : 'Step 6: Choose Financial Goals'}</p>
                {['Quỹ dự phòng khẩn cấp', 'Quản lý dòng tiền', 'Kiểm soát ngân sách', 'Tối ưu thuế & Báo cáo'].map((g) => {
                  const checked = selectedGoals.includes(g);
                  return (
                    <label key={g} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedGoals((prev) => (checked ? prev.filter((x) => x !== g) : [...prev, g]))
                        }
                      />
                      <span>{g}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {step === 7 && (
              <InputField
                label={isVi ? 'Bước 7: Tạo tài khoản tài chính đầu tiên *' : 'Step 7: Initial Financial Account *'}
                value={initAccountName}
                onChange={(e) => {
                  setInitAccountName(e.target.value);
                  if (onboardingError) setOnboardingError('');
                }}
                error={onboardingError}
              />
            )}

            {step === 8 && (
              <InputField
                label={isVi ? `Bước 8: Nhập số dư đầu kỳ (${currency})` : `Step 8: Opening Balance (${currency})`}
                type="number"
                value={openingBalance}
                onChange={(e) => {
                  setOpeningBalance(e.target.value);
                  if (onboardingError) setOnboardingError('');
                }}
                error={onboardingError}
              />
            )}

            {step === 9 && (
              <div className="space-y-3">
                <p className="text-sm font-semibold">{isVi ? 'Bước 9: Chọn chế độ kế toán' : 'Step 9: Accounting Mode'}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAccMode('basic')}
                    className={`p-3.5 rounded-lg border text-left cursor-pointer ${
                      accMode === 'basic' ? 'border-neutral-950 dark:border-white bg-neutral-900/10 dark:bg-white/10' : 'border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <p className="text-sm font-semibold">{isVi ? 'Chế độ Cơ bản' : 'Basic Mode'}</p>
                    <p className="text-xs text-neutral-500 mt-1">{isVi ? 'Thu chi đơn giản, dễ dùng cho mọi người' : 'Simple income & expense terminology'}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccMode('advanced')}
                    className={`p-3.5 rounded-lg border text-left cursor-pointer ${
                      accMode === 'advanced' ? 'border-neutral-950 dark:border-white bg-neutral-900/10 dark:bg-white/10' : 'border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <p className="text-sm font-semibold">{isVi ? 'Kế toán Kép chuyên sâu' : 'Advanced Accounting'}</p>
                    <p className="text-xs text-neutral-500 mt-1">{isVi ? 'Đầy đủ Nợ/Có, Bảng cân đối thử, Khóa kỳ' : 'Full Debit/Credit, Trial Balance, Period Lock'}</p>
                  </button>
                </div>
              </div>
            )}

            {step === 10 && (
              <div className="text-center space-y-2 py-2">
                <CheckCircle2 className="w-10 h-10 text-[#16A34A] mx-auto" />
                <h3 className="text-base font-semibold">{isVi ? 'Bước 10: Sẵn sàng vận hành!' : 'Step 10: Ready to Launch!'}</h3>
                <p className="text-xs text-neutral-500">
                  {wsName} · {currency} · {accMode === 'advanced' ? 'Double-Entry' : 'Basic'}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button
              variant="outline"
              size="sm"
              disabled={step === 1}
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
              onClick={() => {
                setOnboardingError('');
                setStep((s) => Math.max(1, s - 1));
              }}
            >
              {isVi ? 'Quay lại' : 'Back'}
            </Button>

            <div className="flex items-center gap-2">
              {step >= 5 && step <= 8 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOnboardingError('');
                    setStep((s) => s + 1);
                  }}
                >
                  {isVi ? 'Bỏ qua' : 'Skip'}
                </Button>
              )}
              {step < 10 ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (step === 3 && !wsName.trim()) {
                      setOnboardingError(isVi ? 'Vui lòng nhập tên không gian làm việc.' : 'Workspace name is required.');
                      return;
                    }
                    if (step === 7 && !initAccountName.trim()) {
                      setOnboardingError(isVi ? 'Vui lòng nhập tên tài khoản ban đầu.' : 'Initial account name is required.');
                      return;
                    }
                    if (step === 8 && Number.isNaN(Number(openingBalance))) {
                      setOnboardingError(isVi ? 'Số dư đầu kỳ không hợp lệ.' : 'Invalid opening balance.');
                      return;
                    }
                    setOnboardingError('');
                    setStep((s) => s + 1);
                  }}
                >
                  {isVi ? 'Lưu & Tiếp tục' : 'Save & Continue'}
                </Button>
              ) : (
                <Button variant="success" size="sm" onClick={finishOnboarding}>
                  {isVi ? 'Hoàn tất & Mở Dashboard' : 'Finish & Open Dashboard'}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};
