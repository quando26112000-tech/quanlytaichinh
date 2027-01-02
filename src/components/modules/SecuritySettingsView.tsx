import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  Fingerprint,
  Globe,
  Hash,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Minus,
  Palette,
  PiggyBank,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Type,
  Wallet,
} from 'lucide-react';
import type {
  AppPreferences,
  ColorTemplateId,
  CurrencyCode,
  FontFamilyId,
  FontScaleId,
  Language,
  SecurityState,
  ThemeMode,
  UserProfile,
  WorkspaceData,
} from '../../types/finance';
import { SUPPORTED_CURRENCIES } from '../../utils/accounting';
import { resizeAvatarFileToDataUrl } from '../../utils/imageUpload';
import { evaluatePasswordStrength } from '../../utils/security';
import { Button, ConfirmDialog, InfoHint, InputField, Modal, SelectField, StatusLabel } from '../ui/Primitives';

const THEME_TEMPLATES: {
  id: ColorTemplateId;
  targetTheme: ThemeMode;
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
  bgHex: string;
  chromeHex: string;
  surfaceHex: string;
  borderHex: string;
  accentHex: string;
  expenseHex: string;
}[] = [
  {
    id: 'pure',
    targetTheme: 'light',
    nameVi: 'Chàm Indigo',
    nameEn: 'Classic Indigo',
    descVi: 'Sáng dịu hài hòa, tinh tế',
    descEn: 'Soft balanced indigo',
    bgHex: '#EEF1F6',
    chromeHex: '#F6F8FB',
    surfaceHex: '#FFFFFF',
    borderHex: '#D5DCE7',
    accentHex: '#3730A3',
    expenseHex: '#E86A58',
  },
  {
    id: 'mono',
    targetTheme: 'light',
    nameVi: 'Tối giản Đá',
    nameEn: 'Minimal Stone',
    descVi: 'Trung tính, thanh lịch tối giản',
    descEn: 'Clean neutral monochrome',
    bgHex: '#F0F1F4',
    chromeHex: '#F7F7F9',
    surfaceHex: '#FFFFFF',
    borderHex: '#D7D9E0',
    accentHex: '#18181B',
    expenseHex: '#71717A',
  },
  {
    id: 'warm_linen',
    targetTheme: 'light',
    nameVi: 'Kem Linen',
    nameEn: 'Warm Linen',
    descVi: 'Ấm áp nhẹ nhàng, sang trọng',
    descEn: 'Refined warm linen',
    bgHex: '#F4EFE9',
    chromeHex: '#FAF7F3',
    surfaceHex: '#FFFEFC',
    borderHex: '#DDD2C6',
    accentHex: '#B45309',
    expenseHex: '#DC2626',
  },
  {
    id: 'emerald_private',
    targetTheme: 'light',
    nameVi: 'Ngọc Lục Bảo',
    nameEn: 'Private Emerald',
    descVi: 'Phong cách ngân hàng cao cấp',
    descEn: 'Private banking emerald',
    bgHex: '#EAF2EE',
    chromeHex: '#F4F9F6',
    surfaceHex: '#FFFFFF',
    borderHex: '#CBDCD3',
    accentHex: '#047857',
    expenseHex: '#EA580C',
  },
  {
    id: 'executive_slate',
    targetTheme: 'light',
    nameVi: 'Xanh Đại Dương',
    nameEn: 'Executive Slate',
    descVi: 'Xanh mát dịu mắt, chuyên nghiệp',
    descEn: 'Calm slate blue',
    bgHex: '#EBF0F7',
    chromeHex: '#F4F7FC',
    surfaceHex: '#FFFFFF',
    borderHex: '#CCD7E6',
    accentHex: '#1D4ED8',
    expenseHex: '#F43F5E',
  },
  {
    id: 'amber_gold',
    targetTheme: 'light',
    nameVi: 'Tím Oải Hương',
    nameEn: 'Royal Lavender',
    descVi: 'Hiện đại, mềm mại tinh tế',
    descEn: 'Soft modern violet',
    bgHex: '#F0EDF6',
    chromeHex: '#F7F5FB',
    surfaceHex: '#FFFFFF',
    borderHex: '#D5CDE4',
    accentHex: '#7C3AED',
    expenseHex: '#EC4899',
  },
  {
    id: 'christmas',
    targetTheme: 'light',
    nameVi: 'Giáng sinh',
    nameEn: 'Christmas',
    descVi: 'Thông xanh & đỏ ấm áp',
    descEn: 'Pine green & warm berry',
    bgHex: '#F2ECE6',
    chromeHex: '#F8F4F0',
    surfaceHex: '#FFFEFC',
    borderHex: '#D9CEC2',
    accentHex: '#166534',
    expenseHex: '#B91C1C',
  },
  {
    id: 'tet',
    targetTheme: 'light',
    nameVi: 'Tết Đoàn Viên',
    nameEn: 'Lunar New Year',
    descVi: 'Đỏ son & kem vàng mai',
    descEn: 'Vermilion & warm apricot',
    bgHex: '#F6EFE4',
    chromeHex: '#FCF8F2',
    surfaceHex: '#FFFDF9',
    borderHex: '#E0D2BA',
    accentHex: '#B91C1C',
    expenseHex: '#D97706',
  },
  {
    id: 'dark_oled',
    targetTheme: 'dark',
    nameVi: 'Đen OLED',
    nameEn: 'Dark OLED',
    descVi: 'Tối sâu sang trọng, tiết kiệm pin',
    descEn: 'True obsidian dark mode',
    bgHex: '#000000',
    chromeHex: '#09090B',
    surfaceHex: '#111114',
    borderHex: '#27272A',
    accentHex: '#34D399',
    expenseHex: '#FB7185',
  },
];

const FONT_OPTIONS: {
  id: FontFamilyId;
  label: string;
  styleVi: string;
  cssFamily: string;
}[] = [
  { id: 'plus_jakarta', label: 'Plus Jakarta Sans', styleVi: 'Hiện đại', cssFamily: '"Plus Jakarta Sans", sans-serif' },
  { id: 'be_vietnam', label: 'Be Vietnam Pro', styleVi: 'Tiếng Việt đẹp', cssFamily: '"Be Vietnam Pro", sans-serif' },
  { id: 'dm_sans', label: 'DM Sans', styleVi: 'Tối giản', cssFamily: '"DM Sans", sans-serif' },
  { id: 'manrope', label: 'Manrope', styleVi: 'Thanh lịch', cssFamily: '"Manrope", sans-serif' },
  { id: 'ibm_plex', label: 'IBM Plex Sans', styleVi: 'Tài chính', cssFamily: '"IBM Plex Sans", sans-serif' },
  { id: 'lora', label: 'Lora (Serif)', styleVi: 'Cổ điển', cssFamily: '"Lora", Georgia, serif' },
];

const FONT_SCALE_OPTIONS: { id: FontScaleId; labelVi: string; labelEn: string; pct: string }[] = [
  { id: 'xs', labelVi: 'Rất nhỏ', labelEn: 'XS', pct: '85%' },
  { id: 'sm', labelVi: 'Nhỏ', labelEn: 'Small', pct: '92%' },
  { id: 'md', labelVi: 'Vừa', labelEn: 'Default', pct: '100%' },
  { id: 'lg', labelVi: 'Lớn', labelEn: 'Large', pct: '108%' },
  { id: 'xl', labelVi: 'Rất lớn', labelEn: 'XL', pct: '116%' },
];

interface SecuritySettingsViewProps {
  section: 'security' | 'settings';
  user: UserProfile;
  workspace: WorkspaceData;
  security: SecurityState;
  prefs: AppPreferences;
  isCloudAuth?: boolean;
  isAdmin?: boolean;
  onUpdateUser: (patch: Partial<UserProfile>) => void;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onUpdateWorkspace: (patch: Partial<WorkspaceData>) => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  onToggleMfa: (enabled: boolean) => void | Promise<void>;
  onStartMfaEnroll?: () => Promise<{ ok: boolean; factorId?: string; qrCode?: string; secret?: string; error?: string }>;
  onVerifyMfaEnroll?: (factorId: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSessionTimeout?: (minutes: number) => void;
  onToggleBiometric: (enabled: boolean) => void;
  onChangePassword?: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  onRevokeDevice: (deviceId: string) => void;
  onRequestAccountDeletion: () => void;
  onExportAllData: () => void;
  onExportTransactionsCsv?: () => void;
  onExportMultiYearCsv?: () => void;
  onSignOut?: () => void;
  onOpenSecurity?: () => void;
  onOpenAdmin?: () => void;
  onBackToSettings?: () => void;
  onResetWorkspaceData: () => void;
  recoveryCodesRemaining?: number;
  onGenerateRecoveryCodes?: () => Promise<string[]>;
  budgetAllocationSlot?: React.ReactNode;
  initialSettingsSection?: 'budgets' | null;
  onConsumeInitialSection?: () => void;
}

export const SecuritySettingsView: React.FC<SecuritySettingsViewProps> = ({
  section,
  user,
  workspace,
  security,
  prefs,
  isCloudAuth = false,
  isAdmin = false,
  onUpdateUser,
  onUpdatePrefs,
  onUpdateWorkspace,
  onDeleteWorkspace,
  onToggleMfa,
  onStartMfaEnroll,
  onVerifyMfaEnroll,
  onUpdateSessionTimeout,
  onToggleBiometric,
  onChangePassword,
  onRevokeDevice,
  onRequestAccountDeletion,
  onExportAllData,
  onExportTransactionsCsv,
  onExportMultiYearCsv,
  onSignOut,
  onOpenSecurity,
  onOpenAdmin,
  onBackToSettings,
  onResetWorkspaceData,
  recoveryCodesRemaining = 0,
  onGenerateRecoveryCodes,
  budgetAllocationSlot,
  initialSettingsSection = null,
  onConsumeInitialSection,
}) => {
  const isVi = prefs.language === 'vi';
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState('');
  const [mfaQrCode, setMfaQrCode] = useState('');
  const [mfaSecret, setMfaSecret] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaError, setMfaError] = useState('');
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [deleteAccountConfirm, setDeleteAccountConfirm] = useState(false);
  const [deleteWsConfirm, setDeleteWsConfirm] = useState(false);
  const [rcModalOpen, setRcModalOpen] = useState(false);
  const [rcGenerating, setRcGenerating] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [rcCopied, setRcCopied] = useState(false);

  // Buffered profile & workspace fields to prevent per-keystroke toast spam
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [draftUserName, setDraftUserName] = useState(user.name);
  const [draftUserPhone, setDraftUserPhone] = useState(user.phone);
  const [draftUserRoleTitle, setDraftUserRoleTitle] = useState(user.roleTitle || '');
  const [draftUserBio, setDraftUserBio] = useState(user.bio || '');
  const [draftAvatarUrl, setDraftAvatarUrl] = useState(user.avatarUrl || '');
  const [avatarError, setAvatarError] = useState('');
  const [draftWsName, setDraftWsName] = useState(workspace.name);
  const [draftWsCurrency, setDraftWsCurrency] = useState<CurrencyCode>(workspace.currency);
  const [profileError, setProfileError] = useState('');
  const [openInlinePanel, setOpenInlinePanel] = useState<
    null | 'profile' | 'theme' | 'font' | 'lang' | 'format' | 'workspace'
  >(null);
  const [secOpenPanel, setSecOpenPanel] = useState<null | 'devices' | 'history' | 'policy'>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('qltc_settings_collapsed_v1');
      if (raw) return JSON.parse(raw) as Record<string, boolean>;
    } catch {
      // Ignore storage issues
    }
    return { appearance: false, workspace: false, budgets: true, data: true, manage: true };
  });

  useEffect(() => {
    if (initialSettingsSection === 'budgets') {
      setCollapsedGroups((prev) => ({ ...prev, budgets: false }));
      onConsumeInitialSection?.();
    }
  }, [initialSettingsSection, onConsumeInitialSection]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('qltc_settings_collapsed_v1', JSON.stringify(next));
      } catch {
        // Ignore storage issues
      }
      return next;
    });
  };

  const toggleInlinePanel = (
    panel: 'profile' | 'theme' | 'font' | 'lang' | 'format' | 'workspace'
  ) => {
    setOpenInlinePanel((prev) => (prev === panel ? null : panel));
  };

  useEffect(() => {
    setDraftUserName(user.name);
    setDraftUserPhone(user.phone);
    setDraftUserRoleTitle(user.roleTitle || '');
    setDraftUserBio(user.bio || '');
    setDraftAvatarUrl(user.avatarUrl || '');
  }, [user.name, user.phone, user.roleTitle, user.bio, user.avatarUrl]);

  useEffect(() => {
    setDraftWsName(workspace.name);
    setDraftWsCurrency(workspace.currency);
  }, [workspace.id, workspace.name, workspace.currency]);

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const activeTemplate =
    prefs.theme === 'dark'
      ? THEME_TEMPLATES.find((t) => t.id === (prefs.colorTemplate === 'dark_oled' ? 'dark_oled' : prefs.colorTemplate || 'dark_oled')) || THEME_TEMPLATES[THEME_TEMPLATES.length - 1]
      : THEME_TEMPLATES.find((t) => t.id === (prefs.colorTemplate || 'pure') && t.targetTheme === 'light') || THEME_TEMPLATES[0];
  const activeFont = FONT_OPTIONS.find((f) => f.id === (prefs.fontFamily || 'plus_jakarta')) || FONT_OPTIONS[0];
  const scaleIdx = Math.max(0, FONT_SCALE_OPTIONS.findIndex((s) => s.id === (prefs.fontScale || 'md')));
  const activeScale = FONT_SCALE_OPTIONS[scaleIdx] || FONT_SCALE_OPTIONS[2];

  const loginHistory = security.loginHistory ?? [];

  const renderIconTile = (bgClass: string, icon: React.ReactNode) => (
    <span className={`w-7 h-7 rounded-[6px] flex items-center justify-center text-white shrink-0 shadow-xs ${bgClass}`}>
      {icon}
    </span>
  );

  const renderPillSwitch = (checked: boolean, onToggle: () => void, ariaLabel: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={`relative w-[46px] h-[28px] rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
        checked ? 'bg-[#34C759]' : 'bg-neutral-300 dark:bg-neutral-700'
      }`}
    >
      <span
        className={`block w-[22px] h-[22px] rounded-full bg-white shadow-sm transform transition-transform duration-200 absolute top-[3px] left-[3px] ${
          checked ? 'translate-x-[18px]' : 'translate-x-0'
        }`}
      />
    </button>
  );

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError('');
    const res = await resizeAvatarFileToDataUrl(file);
    if (!res.ok) {
      setAvatarError(res.error);
      return;
    }
    setDraftAvatarUrl(res.dataUrl);
    onUpdateUser({ avatarUrl: res.dataUrl });
  };

  if (section === 'security') {
    const openMfaSetup = async () => {
      setMfaError('');
      setTotpCode('');
      setMfaFactorId('');
      setMfaQrCode('');
      setMfaSecret('');
      setMfaModalOpen(true);
      if (isCloudAuth && onStartMfaEnroll) {
        setMfaLoading(true);
        const res = await onStartMfaEnroll();
        setMfaLoading(false);
        if (res.ok && res.factorId) {
          setMfaFactorId(res.factorId);
          setMfaQrCode(res.qrCode || '');
          setMfaSecret(res.secret || '');
        } else {
          setMfaError(res.error || (isVi ? 'Không thể khởi tạo MFA.' : 'Could not start MFA setup.'));
        }
      }
    };

    return (
      <div className="max-w-2xl mx-auto space-y-5 pb-6">
        <div className="px-1 space-y-1.5">
          {onBackToSettings && (
            <button
              type="button"
              onClick={onBackToSettings}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {isVi ? 'Cài đặt' : 'Settings'}
            </button>
          )}
          <h1 className="text-2xl sm:text-[26px] font-bold text-neutral-950 dark:text-white tracking-tight">
            {isVi ? 'Bảo mật' : 'Security'}
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
            {isVi
              ? 'Bật tắt nhanh sinh trắc học, xác thực 2 lớp và quản lý thiết bị.'
              : 'Quickly toggle biometrics, 2FA, password policy, and devices.'}
          </p>
        </div>

        {/* Group 1: Xác thực & Mở khóa (Sliding Pill Switches) */}
        <div className="space-y-1.5">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Xác thực & Mở khóa' : 'Authentication & Unlock'}
          </p>
          <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-neutral-200/70 dark:border-neutral-800/80 overflow-hidden">
            {/* Biometric Switch Row */}
            <div className="w-full px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#10B981]', <Fingerprint className="w-4 h-4" />)}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                    {isVi ? 'Mở khóa sinh trắc học (Face ID / Vân tay)' : 'Biometric Unlock'}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                    {security.biometricEnabled
                      ? isVi ? 'Đang kích hoạt mở khóa nhanh' : 'Quick unlock enabled'
                      : isVi ? 'Đang tắt' : 'Currently off'}
                  </p>
                </div>
              </div>
              {renderPillSwitch(
                Boolean(security.biometricEnabled),
                () => onToggleBiometric(!security.biometricEnabled),
                isVi ? 'Bật tắt mở khóa sinh trắc học' : 'Toggle biometric unlock'
              )}
            </div>

            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />

            {/* MFA / 2FA Switch Row */}
            <div className="w-full px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#2563EB]', <ShieldCheck className="w-4 h-4" />)}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                    {isVi ? 'Xác thực 2 lớp (MFA / 2FA)' : 'Two-Factor Auth (MFA)'}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                    {security.mfaEnabled
                      ? isVi ? 'Đang bảo vệ bằng mã OTP 6 số' : 'Protected with 6-digit OTP'
                      : isVi ? 'Chưa bật' : 'Not enabled'}
                  </p>
                </div>
              </div>
              {renderPillSwitch(
                Boolean(security.mfaEnabled),
                () => {
                  if (security.mfaEnabled) {
                    void onToggleMfa(false);
                  } else {
                    void openMfaSetup();
                  }
                },
                isVi ? 'Bật tắt xác thực 2 lớp MFA' : 'Toggle MFA'
              )}
            </div>

            {onGenerateRecoveryCodes && (
              <>
                <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
                <button
                  type="button"
                  disabled={rcGenerating}
                  onClick={async () => {
                    setRcGenerating(true);
                    setRcCopied(false);
                    try {
                      const codes = await onGenerateRecoveryCodes();
                      setGeneratedCodes(codes);
                      setRcModalOpen(true);
                    } finally {
                      setRcGenerating(false);
                    }
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left disabled:opacity-60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIconTile('bg-[#6366F1]', <KeyRound className="w-4 h-4" />)}
                    <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                      {isVi ? 'Mã khôi phục dự phòng' : 'Backup Recovery Codes'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                      {isVi ? `${recoveryCodesRemaining} mã còn` : `${recoveryCodesRemaining} left`}
                    </span>
                    <ChevronRight className="w-4 h-4 text-neutral-400" />
                  </div>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Group 2: Mật khẩu & Thiết bị */}
        <div className="space-y-1.5">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Mật khẩu & Thiết bị' : 'Password & Devices'}
          </p>
          <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-neutral-200/70 dark:border-neutral-800/80 overflow-hidden">
            {/* Change Password */}
            <button
              type="button"
              onClick={() => {
                setCurrPwd('');
                setNewPwd('');
                setConfirmPwd('');
                setPwdError('');
                setPwdModalOpen(true);
              }}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#0EA5E9]', <Lock className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Đổi mật khẩu đăng nhập' : 'Change Password'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 hidden sm:inline">
                  {security.lastPasswordChange}
                </span>
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              </div>
            </button>

            {onUpdateSessionTimeout && (
              <>
                <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
                <button
                  type="button"
                  onClick={() => setSecOpenPanel((p) => (p === 'policy' ? null : 'policy'))}
                  aria-expanded={secOpenPanel === 'policy'}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIconTile('bg-[#F59E0B]', <RefreshCw className="w-4 h-4" />)}
                    <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                      {isVi ? 'Tự động khóa phiên' : 'Auto-lock Timeout'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                      {security.sessionTimeoutMinutes} {isVi ? 'phút' : 'min'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-neutral-400 transition-transform ${
                        secOpenPanel === 'policy' ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>
                {secOpenPanel === 'policy' && (
                  <div className="px-4 py-3 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.025] border-t border-neutral-100 dark:border-neutral-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[5, 15, 30, 60].map((mins) => {
                      const active = security.sessionTimeoutMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onUpdateSessionTimeout(mins)}
                          className={`py-2 px-3 rounded-[8px] border text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--app-accent)] bg-[var(--app-surface)] dark:bg-white/[0.08] text-[var(--app-accent)]'
                              : 'border-neutral-200/70 dark:border-neutral-800 bg-[var(--app-surface)]/70 dark:bg-black/40 text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          {mins} {isVi ? 'phút' : 'min'}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />

            {/* Trusted Devices Inline Accordion */}
            <button
              type="button"
              onClick={() => setSecOpenPanel((p) => (p === 'devices' ? null : 'devices'))}
              aria-expanded={secOpenPanel === 'devices'}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#64748B]', <Laptop className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Thiết bị tin cậy' : 'Trusted Devices'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                  {security.devices.length}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 transition-transform ${
                    secOpenPanel === 'devices' ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>
            {secOpenPanel === 'devices' && (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80 border-t border-neutral-100 dark:border-neutral-800/80 bg-[var(--app-surface-muted)]/35 dark:bg-white/[0.02]">
                {security.devices.map((dev) => (
                  <div key={dev.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {dev.platform.includes('Web') ? (
                        <Laptop className="w-4 h-4 text-neutral-500 shrink-0" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-neutral-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-neutral-900 dark:text-white truncate">
                          {dev.deviceName}
                        </p>
                        <p className="text-[11px] text-neutral-500 truncate">
                          {dev.location} · {dev.lastActive}
                        </p>
                      </div>
                    </div>
                    {dev.current ? (
                      <StatusLabel tone="success" label={isVi ? 'Thiết bị này' : 'Current'} />
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => setRevokeTarget(dev.id)}>
                        {isVi ? 'Thu hồi' : 'Revoke'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />

            {/* Login History Inline Accordion */}
            <button
              type="button"
              onClick={() => setSecOpenPanel((p) => (p === 'history' ? null : 'history'))}
              aria-expanded={secOpenPanel === 'history'}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#0D9488]', <ShieldCheck className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Lịch sử đăng nhập' : 'Login History'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                  {loginHistory.length}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 transition-transform ${
                    secOpenPanel === 'history' ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>
            {secOpenPanel === 'history' && (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80 border-t border-neutral-100 dark:border-neutral-800/80 bg-[var(--app-surface-muted)]/35 dark:bg-white/[0.02] max-h-72 overflow-y-auto">
                {loginHistory.map((item) => (
                  <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-neutral-900 dark:text-white truncate">{item.device}</p>
                      <p className="text-[11px] text-neutral-500 font-mono truncate">
                        {item.timestamp} · {item.method}
                      </p>
                    </div>
                    <StatusLabel
                      tone={item.status === 'success' ? 'success' : 'danger'}
                      label={item.status === 'success' ? (isVi ? 'Hợp lệ' : 'Verified') : isVi ? 'Chặn' : 'Blocked'}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Group 3: Dữ liệu & Tài khoản */}
        <div className="space-y-1.5">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {isVi ? 'Dữ liệu & Tài khoản' : 'Data & Account'}
          </p>
          <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] overflow-hidden">
            <button
              type="button"
              onClick={onExportAllData}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#4F46E5]', <Download className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Xuất dữ liệu cá nhân (JSON)' : 'Export Data (JSON)'}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
            <button
              type="button"
              disabled={security.deletionRequested}
              onClick={() => setDeleteAccountConfirm(true)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-red-50/60 dark:hover:bg-red-950/25 transition-colors cursor-pointer text-left disabled:opacity-50"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#EF4444]', <Trash2 className="w-4 h-4" />)}
                <span className="text-sm font-medium text-red-600 dark:text-red-400 truncate">
                  {security.deletionRequested
                    ? isVi ? 'Đã gửi yêu cầu xóa (chờ 30 ngày)' : 'Deletion requested'
                    : isVi ? 'Yêu cầu xóa tài khoản' : 'Request Account Deletion'}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-red-400/80 shrink-0" />
            </button>
          </div>
        </div>

        {/* Enable MFA Modal */}
        <Modal
          open={mfaModalOpen}
          onClose={() => setMfaModalOpen(false)}
          title={isVi ? 'Kích hoạt Xác thực 2 lớp (TOTP)' : 'Set Up Two-Factor Authentication'}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setMfaModalOpen(false)}>{isVi ? 'Hủy' : 'Cancel'}</Button>
              {isCloudAuth && (
                <Button
                  variant="primary"
                  disabled={mfaLoading || !mfaFactorId}
                  onClick={async () => {
                    if (!/^\d{6}$/.test(totpCode.trim())) {
                      setMfaError(isVi ? 'Mã xác thực phải gồm đúng 6 chữ số.' : 'Please enter a valid 6-digit code.');
                      return;
                    }
                    if (!onVerifyMfaEnroll) return;
                    setMfaLoading(true);
                    const res = await onVerifyMfaEnroll(mfaFactorId, totpCode.trim());
                    setMfaLoading(false);
                    if (!res.ok) {
                      setMfaError(res.error || (isVi ? 'Mã OTP không đúng.' : 'Invalid OTP code.'));
                      return;
                    }
                    setMfaModalOpen(false);
                    setTotpCode('');
                    setMfaError('');
                  }}
                >
                  {mfaLoading ? (isVi ? 'Đang xác thực...' : 'Verifying...') : isVi ? 'Xác nhận kích hoạt' : 'Verify & Enable'}
                </Button>
              )}
            </>
          }
        >
          {!isCloudAuth ? (
            <div className="space-y-3 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              <p>
                {isVi
                  ? 'Xác thực 2 lớp (TOTP qua Google Authenticator / Authy) yêu cầu kết nối đồng bộ đám mây Supabase để xác minh mã ở phía máy chủ.'
                  : 'Server-verified TOTP 2FA requires Supabase Cloud Auth to be configured.'}
              </p>
              <p className="text-neutral-500">
                {isVi
                  ? 'Sau khi cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY, bạn có thể quét mã QR 2FA thật tại đây.'
                  : 'Once Supabase environment variables are configured, you can scan a real 2FA QR code here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 text-center space-y-2.5">
                {mfaLoading && !mfaQrCode ? (
                  <p className="text-neutral-500 py-4">{isVi ? 'Đang tạo mã QR bảo mật...' : 'Generating secure QR...'}</p>
                ) : mfaQrCode ? (
                  <>
                    <img
                      src={mfaQrCode}
                      alt={isVi ? 'Mã QR xác thực 2 lớp' : '2FA TOTP QR Code'}
                      className="w-36 h-36 mx-auto rounded-lg bg-white p-1.5"
                    />
                    <p className="text-[11px] text-neutral-500">
                      {isVi ? 'Quét bằng Google Authenticator hoặc Authy' : 'Scan with Google Authenticator or Authy'}
                    </p>
                    {mfaSecret && (
                      <p className="font-mono text-[11px] break-all text-neutral-700 dark:text-neutral-300 select-all">
                        {mfaSecret}
                      </p>
                    )}
                  </>
                ) : (
                  <KeyRound className="w-8 h-8 text-neutral-400 mx-auto" />
                )}
              </div>
              <InputField
                label={isVi ? 'Nhập mã 6 số từ ứng dụng xác thực' : 'Enter 6-digit authenticator code'}
                value={totpCode}
                onChange={(e) => {
                  setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (mfaError) setMfaError('');
                }}
                placeholder="123456"
                inputMode="numeric"
                error={mfaError}
              />
            </div>
          )}
        </Modal>

        {/* Change Password Modal */}
        <Modal
          open={pwdModalOpen}
          onClose={() => !pwdSaving && setPwdModalOpen(false)}
          title={isVi ? 'Đổi mật khẩu bảo mật' : 'Change Login Password'}
          size="sm"
          footer={
            <>
              <Button variant="outline" disabled={pwdSaving} onClick={() => setPwdModalOpen(false)}>
                {isVi ? 'Hủy' : 'Cancel'}
              </Button>
              <Button variant="primary" type="submit" form="pwd-change-form" disabled={pwdSaving}>
                {pwdSaving ? (isVi ? 'Đang cập nhật...' : 'Updating...') : isVi ? 'Cập nhật mật khẩu' : 'Update Password'}
              </Button>
            </>
          }
        >
          <form
            id="pwd-change-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (pwdSaving) return;
              if (!currPwd) {
                setPwdError(isVi ? 'Vui lòng nhập mật khẩu hiện tại.' : 'Current password is required.');
                return;
              }
              const strength = evaluatePasswordStrength(newPwd);
              if (!strength.valid) {
                setPwdError(
                  isVi
                    ? 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, chữ số và không dễ đoán.'
                    : 'New password must be 8+ chars with uppercase, lowercase, and a number.'
                );
                return;
              }
              if (newPwd !== confirmPwd) {
                setPwdError(isVi ? 'Mật khẩu xác nhận không khớp.' : 'Password confirmation does not match.');
                return;
              }
              if (onChangePassword) {
                setPwdSaving(true);
                const res = await onChangePassword(currPwd, newPwd);
                setPwdSaving(false);
                if (!res.ok) {
                  setPwdError(res.error || (isVi ? 'Mật khẩu hiện tại không đúng.' : 'Current password is incorrect.'));
                  return;
                }
              }
              setCurrPwd('');
              setNewPwd('');
              setConfirmPwd('');
              setPwdError('');
              setPwdModalOpen(false);
            }}
            className="space-y-4"
          >
            <InputField
              label={isVi ? 'Mật khẩu hiện tại *' : 'Current Password *'}
              type="password"
              value={currPwd}
              onChange={(e) => {
                setCurrPwd(e.target.value);
                if (pwdError) setPwdError('');
              }}
              autoComplete="current-password"
            />
            <InputField
              label={isVi ? 'Mật khẩu mới (≥ 8 ký tự, hoa/thường/số) *' : 'New Password (8+ chars, upper/lower/digit) *'}
              type="password"
              value={newPwd}
              onChange={(e) => {
                setNewPwd(e.target.value);
                if (pwdError) setPwdError('');
              }}
              autoComplete="new-password"
            />
            <InputField
              label={isVi ? 'Xác nhận mật khẩu mới *' : 'Confirm New Password *'}
              type="password"
              value={confirmPwd}
              onChange={(e) => {
                setConfirmPwd(e.target.value);
                if (pwdError) setPwdError('');
              }}
              error={pwdError}
              autoComplete="new-password"
            />
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(revokeTarget)}
          onClose={() => setRevokeTarget(null)}
          onConfirm={() => {
            if (revokeTarget) onRevokeDevice(revokeTarget);
          }}
          title={isVi ? 'Thu hồi phiên đăng nhập thiết bị' : 'Revoke Device Session'}
          description={
            isVi
              ? 'Thiết bị này sẽ bị đăng xuất ngay lập tức và yêu cầu xác thực MFA khi đăng nhập lại.'
              : 'This device will be signed out immediately and require MFA on next login.'
          }
          confirmLabel={isVi ? 'Thu hồi ngay' : 'Revoke Session'}
          destructive
        />

        <ConfirmDialog
          open={deleteAccountConfirm}
          onClose={() => setDeleteAccountConfirm(false)}
          onConfirm={onRequestAccountDeletion}
          title={isVi ? 'Xác nhận yêu cầu xóa tài khoản' : 'Confirm Account Deletion Request'}
          description={
            isVi
              ? 'Để bảo vệ dữ liệu tài chính, tài khoản sẽ vào giai đoạn chờ 30 ngày trước khi xóa vĩnh viễn.'
              : 'Your account will enter a 30-day grace period before permanent data erasure.'
          }
          confirmLabel={isVi ? 'Gửi yêu cầu xóa' : 'Submit Deletion Request'}
          destructive
        />

        <Modal
          open={rcModalOpen}
          onClose={() => {
            setRcModalOpen(false);
            setGeneratedCodes([]);
          }}
          title={isVi ? 'Lưu lại 8 mã khôi phục dự phòng' : 'Save Your Backup Recovery Codes'}
          subtitle={
            isVi
              ? 'Mỗi mã chỉ dùng được 1 lần và sẽ KHÔNG hiển thị lại sau khi đóng.'
              : 'Each code works once and will not be shown again.'
          }
          size="sm"
          footer={
            <>
              <Button
                variant="outline"
                icon={<Copy className="w-3.5 h-3.5" />}
                onClick={() => {
                  void navigator.clipboard?.writeText(generatedCodes.join('\n'));
                  setRcCopied(true);
                }}
              >
                {rcCopied ? (isVi ? 'Đã sao chép!' : 'Copied!') : isVi ? 'Sao chép tất cả' : 'Copy All'}
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setRcModalOpen(false);
                  setGeneratedCodes([]);
                }}
              >
                {isVi ? 'Tôi đã lưu an toàn' : 'I saved them'}
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-2.5">
            {generatedCodes.map((code) => (
              <div
                key={code}
                className="px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-bg)] dark:bg-black text-center font-mono text-sm font-semibold tracking-wider text-neutral-950 dark:text-white select-all"
              >
                {code}
              </div>
            ))}
          </div>
        </Modal>
      </div>
    );
  }

  // iPhone / iOS Inset Grouped Settings View
  const userInitials = (user.name || user.email || 'U')
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  const langLabel = prefs.language === 'vi' ? 'Tiếng Việt' : 'English';
  const formatLabel = prefs.numberFormat === 'vi-VN' ? '1.000.000 ₫' : '1,000,000 ₫';

  return (
    <div className="max-w-[672px] mx-auto space-y-5 pb-6">
      <div className="px-1">
        <h1 className="text-2xl sm:text-[26px] font-bold text-neutral-950 dark:text-white tracking-tight">
          {isVi ? 'Cài đặt' : 'Settings'}
        </h1>
        <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
          {isVi ? 'Nhấn vào từng mục để xổ tùy chỉnh trực tiếp bên dưới.' : 'Tap any row to expand settings inline.'}
        </p>
      </div>

      {/* Personal Profile Card with Avatar Photo Upload & Inline Accordion */}
      <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] overflow-hidden">
        <button
          type="button"
          onClick={() => {
            setProfileError('');
            setAvatarError('');
            setDraftUserName(user.name);
            setDraftUserPhone(user.phone);
            setDraftUserRoleTitle(user.roleTitle || '');
            setDraftUserBio(user.bio || '');
            setDraftAvatarUrl(user.avatarUrl || '');
            toggleInlinePanel('profile');
          }}
          aria-expanded={openInlinePanel === 'profile'}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name || 'Avatar'}
                className="w-12 h-12 rounded-[10px] object-cover shrink-0 border border-black/10 dark:border-white/10"
              />
            ) : (
              <div className="w-12 h-12 rounded-[10px] bg-[var(--app-accent)] text-[var(--app-accent-fg)] flex items-center justify-center text-base font-bold shrink-0">
                {userInitials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-base font-semibold text-neutral-950 dark:text-white truncate">
                {user.name || (isVi ? 'Chưa đặt tên' : 'Unnamed')}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                {user.roleTitle ? `${user.roleTitle} · ${user.email}` : user.email}
              </p>
              {(user.phone || user.bio) && (
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate mt-0.5">
                  {[user.phone, user.bio].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-neutral-400 shrink-0 transition-transform duration-200 ${
              openInlinePanel === 'profile' ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>

        {openInlinePanel === 'profile' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftUserName.trim()) {
                setProfileError(isVi ? 'Họ tên không được để trống.' : 'Name is required.');
                return;
              }
              setProfileError('');
              onUpdateUser({
                name: draftUserName.trim(),
                phone: draftUserPhone.trim(),
                roleTitle: draftUserRoleTitle.trim() || undefined,
                bio: draftUserBio.trim() || undefined,
                avatarUrl: draftAvatarUrl || undefined,
              });
              setOpenInlinePanel(null);
            }}
            className="px-4 py-4 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.025] border-t border-neutral-200/60 dark:border-neutral-800 space-y-3.5"
          >
            {/* Avatar Photo Upload */}
            <div className="flex flex-wrap items-center gap-3">
              {draftAvatarUrl ? (
                <img
                  src={draftAvatarUrl}
                  alt={draftUserName || 'Avatar'}
                  className="w-14 h-14 rounded-[10px] object-cover border border-black/10 dark:border-white/15 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-[10px] bg-[var(--app-accent)] text-[var(--app-accent-fg)] flex items-center justify-center text-lg font-bold shrink-0">
                  {userInitials}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={<Camera className="w-3.5 h-3.5" />}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {isVi ? 'Tải ảnh đại diện' : 'Upload Photo'}
                </Button>
                {draftAvatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraftAvatarUrl('');
                      onUpdateUser({ avatarUrl: undefined });
                    }}
                  >
                    {isVi ? 'Xóa ảnh' : 'Remove'}
                  </Button>
                )}
              </div>
            </div>
            {avatarError && <p className="text-xs text-rose-600 dark:text-rose-400">{avatarError}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                label={isVi ? 'Họ tên *' : 'Full Name *'}
                value={draftUserName}
                onChange={(e) => {
                  setDraftUserName(e.target.value);
                  if (profileError) setProfileError('');
                }}
                error={profileError}
              />
              <InputField
                label={isVi ? 'Số điện thoại' : 'Phone'}
                type="tel"
                value={draftUserPhone}
                onChange={(e) => setDraftUserPhone(e.target.value)}
                placeholder="0901 234 567"
              />
              <InputField
                label={isVi ? 'Nghề nghiệp / Vai trò' : 'Role / Occupation'}
                value={draftUserRoleTitle}
                onChange={(e) => setDraftUserRoleTitle(e.target.value)}
                placeholder={isVi ? 'VD: Kỹ sư, Kinh doanh tự do...' : 'e.g. Designer, Freelancer'}
              />
              <InputField
                label={isVi ? 'Ghi chú ngắn' : 'Short Bio'}
                value={draftUserBio}
                onChange={(e) => setDraftUserBio(e.target.value)}
                placeholder={isVi ? 'Mục tiêu tài chính 2026...' : '2026 savings goal...'}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpenInlinePanel(null)}>
                {isVi ? 'Đóng' : 'Close'}
              </Button>
              <Button type="submit" variant="primary" size="sm">
                {isVi ? 'Lưu hồ sơ' : 'Save Profile'}
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Group 1: Giao diện & Cá nhân hóa (Collapsible + Inline Accordions) */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => toggleGroup('appearance')}
          aria-expanded={!collapsedGroups.appearance}
          className="w-full px-2 py-1 flex items-center justify-between gap-2 text-left cursor-pointer group"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-neutral-200 transition-colors">
            {isVi ? 'Giao diện & Cá nhân hóa' : 'Appearance & Personalization'}
          </span>
          <span className="flex items-center gap-1.5 min-w-0">
            {collapsedGroups.appearance && (
              <span className="text-[11px] text-neutral-400 truncate max-w-[180px]">
                {isVi ? activeTemplate.nameVi : activeTemplate.nameEn} · {activeScale.pct}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 shrink-0 ${
                collapsedGroups.appearance ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </span>
        </button>

        {!collapsedGroups.appearance && (
          <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] overflow-hidden">
            {/* Cỡ chữ — pinned at top with strict fixed px dimensions so buttons never shift across font scales */}
            <div className="w-full h-[52px] px-[16px] flex items-center justify-between gap-[12px]">
              <div className="flex items-center gap-[12px] min-w-0">
                <span className="w-[28px] h-[28px] rounded-[6px] flex items-center justify-center text-white shrink-0 shadow-xs bg-[#2563EB]">
                  <Type className="w-[16px] h-[16px]" />
                </span>
                <span className="block text-[14px] leading-[20px] font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Cỡ chữ' : 'Text Size'}
                </span>
              </div>
              <div className="flex items-center gap-[4px] shrink-0 bg-neutral-100 dark:bg-neutral-900 rounded-[8px] p-[3px]">
                <button
                  type="button"
                  aria-label={isVi ? 'Giảm cỡ chữ' : 'Decrease text size'}
                  disabled={scaleIdx <= 0}
                  onClick={() => {
                    const prev = FONT_SCALE_OPTIONS[Math.max(0, scaleIdx - 1)];
                    onUpdatePrefs({ fontScale: prev.id });
                  }}
                  className="h-[28px] w-[32px] rounded-[6px] flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Minus className="w-[14px] h-[14px]" />
                </button>
                <button
                  type="button"
                  aria-label={isVi ? 'Đặt lại cỡ chữ mặc định' : 'Reset text size'}
                  onClick={() => onUpdatePrefs({ fontScale: 'md' })}
                  className="h-[28px] w-[50px] rounded-[6px] text-[12px] font-mono font-semibold text-neutral-900 dark:text-white text-center cursor-pointer tabular-nums"
                >
                  {activeScale.pct}
                </button>
                <button
                  type="button"
                  aria-label={isVi ? 'Tăng cỡ chữ' : 'Increase text size'}
                  disabled={scaleIdx >= FONT_SCALE_OPTIONS.length - 1}
                  onClick={() => {
                    const next = FONT_SCALE_OPTIONS[Math.min(FONT_SCALE_OPTIONS.length - 1, scaleIdx + 1)];
                    onUpdatePrefs({ fontScale: next.id });
                  }}
                  className="h-[28px] w-[32px] rounded-[6px] flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Plus className="w-[14px] h-[14px]" />
                </button>
              </div>
            </div>

            <div className="ml-[56px] border-t border-neutral-100 dark:border-neutral-800/70" />

            {/* Chủ đề giao diện (Unified Theme Preset Selector) */}
            <button
              type="button"
              onClick={() => toggleInlinePanel('theme')}
              aria-expanded={openInlinePanel === 'theme'}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#6366F1]', <Palette className="w-4 h-4" />)}
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-neutral-950 dark:text-white truncate">
                    {isVi ? 'Chủ đề giao diện' : 'Theme'}
                  </span>
                  <span className="block text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                    {isVi ? 'Màu nền, thẻ & điểm nhấn đồng bộ' : 'Unified canvas, surface & accent palette'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="w-5 h-3.5 rounded-[4px] border flex items-center justify-center gap-0.5 px-0.5"
                  style={{
                    backgroundColor: activeTemplate.bgHex,
                    borderColor: activeTemplate.borderHex,
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeTemplate.accentHex }} />
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: activeTemplate.surfaceHex }} />
                </span>
                <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                  {isVi ? activeTemplate.nameVi : activeTemplate.nameEn}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 transition-transform duration-200 ${
                    openInlinePanel === 'theme' ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </div>
            </button>
            {openInlinePanel === 'theme' && (
              <div className="px-4 py-3.5 bg-[var(--app-surface-muted)]/45 dark:bg-white/[0.025] border-t border-[var(--app-border-subtle)] dark:border-neutral-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {THEME_TEMPLATES.map((tpl) => {
                  const active = activeTemplate.id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        onUpdatePrefs({
                          colorTemplate: tpl.id,
                          theme: tpl.targetTheme,
                        })
                      }
                      aria-pressed={active}
                      className={`group p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                        active
                          ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]/25 bg-[var(--app-surface)] dark:bg-white/[0.06] shadow-xs'
                          : 'border-[var(--app-border)] dark:border-neutral-800 bg-[var(--app-surface)]/80 dark:bg-black/40 hover:border-neutral-400/70'
                      }`}
                    >
                      {/* Mini UI Layout Preview */}
                      <div
                        className="w-full h-14 rounded-lg border overflow-hidden flex"
                        style={{ backgroundColor: tpl.bgHex, borderColor: tpl.borderHex }}
                      >
                        {/* Mini sidebar */}
                        <div
                          className="w-5 h-full border-r flex flex-col items-center pt-1.5 gap-1 shrink-0"
                          style={{ backgroundColor: tpl.chromeHex, borderColor: tpl.borderHex }}
                        >
                          <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: tpl.accentHex }} />
                          <span className="w-2.5 h-1 rounded-full opacity-35" style={{ backgroundColor: tpl.accentHex }} />
                          <span className="w-2.5 h-1 rounded-full opacity-25" style={{ backgroundColor: tpl.expenseHex }} />
                        </div>
                        {/* Mini content area */}
                        <div className="flex-1 p-1.5 flex flex-col gap-1 justify-between">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="h-2.5 w-10 rounded-[3px]"
                              style={{ backgroundColor: tpl.surfaceHex, border: `1px solid ${tpl.borderHex}` }}
                            />
                            <span className="w-3.5 h-2 rounded-full" style={{ backgroundColor: tpl.accentHex }} />
                          </div>
                          <div className="grid grid-cols-2 gap-1 flex-1">
                            <div
                              className="rounded-[4px] p-1 flex flex-col justify-end gap-0.5"
                              style={{ backgroundColor: tpl.surfaceHex, border: `1px solid ${tpl.borderHex}` }}
                            >
                              <span className="w-4/5 h-1 rounded-full" style={{ backgroundColor: tpl.accentHex }} />
                              <span className="w-1/2 h-1 rounded-full opacity-40" style={{ backgroundColor: tpl.accentHex }} />
                            </div>
                            <div
                              className="rounded-[4px] p-1 flex flex-col justify-end gap-0.5"
                              style={{ backgroundColor: tpl.surfaceHex, border: `1px solid ${tpl.borderHex}` }}
                            >
                              <span className="w-3/5 h-1 rounded-full" style={{ backgroundColor: tpl.expenseHex }} />
                              <span className="w-2/5 h-1 rounded-full opacity-40" style={{ backgroundColor: tpl.expenseHex }} />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="min-w-0">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white truncate">
                            {isVi ? tpl.nameVi : tpl.nameEn}
                          </span>
                          <span className="block text-[10px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                            {isVi ? tpl.descVi : tpl.descEn}
                          </span>
                        </div>
                        {active && (
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-white"
                            style={{ backgroundColor: tpl.targetTheme === 'dark' ? '#10B981' : tpl.accentHex }}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="ml-14 border-t border-[var(--app-border-subtle)] dark:border-neutral-800/70" />

            {/* Kiểu chữ */}
            <button
              type="button"
              onClick={() => toggleInlinePanel('font')}
              aria-expanded={openInlinePanel === 'font'}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#64748B]', <Type className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Kiểu chữ' : 'Font'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 max-w-[55%]">
                <span
                  className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 truncate"
                  style={{ fontFamily: activeFont.cssFamily }}
                >
                  {activeFont.label}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 shrink-0 transition-transform duration-200 ${
                    openInlinePanel === 'font' ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </div>
            </button>
            {openInlinePanel === 'font' && (
              <div className="px-4 py-3 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.025] border-t border-neutral-100 dark:border-neutral-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FONT_OPTIONS.map((font) => {
                  const active = (prefs.fontFamily || 'plus_jakarta') === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ fontFamily: font.id })}
                      aria-pressed={active}
                      style={{ fontFamily: font.cssFamily }}
                      className={`px-3 py-2 rounded-[8px] border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--app-accent)] bg-[var(--app-surface)] dark:bg-white/[0.08]'
                          : 'border-neutral-200/70 dark:border-neutral-800 bg-[var(--app-surface)]/70 dark:bg-black/40 hover:border-neutral-400'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-neutral-950 dark:text-white truncate">
                          {font.label}
                        </span>
                        <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                          {font.styleVi} · 15.300.000 ₫
                        </span>
                      </span>
                      {active && <Check className="w-4 h-4 text-[var(--app-accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />

            {/* Ngôn ngữ */}
            <button
              type="button"
              onClick={() => toggleInlinePanel('lang')}
              aria-expanded={openInlinePanel === 'lang'}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#10B981]', <Globe className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Ngôn ngữ' : 'Language'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">{langLabel}</span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 transition-transform duration-200 ${
                    openInlinePanel === 'lang' ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </div>
            </button>
            {openInlinePanel === 'lang' && (
              <div className="px-4 py-3 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.025] border-t border-neutral-100 dark:border-neutral-800/80 grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'vi', title: 'Tiếng Việt', desc: 'Vietnamese' },
                    { id: 'en', title: 'English', desc: 'Tiếng Anh' },
                  ] as const
                ).map((opt) => {
                  const active = prefs.language === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ language: opt.id as Language })}
                      className={`p-2.5 rounded-[8px] border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--app-accent)] bg-[var(--app-surface)] dark:bg-white/[0.08]'
                          : 'border-neutral-200/70 dark:border-neutral-800 bg-[var(--app-surface)]/70 dark:bg-black/40 hover:border-neutral-400'
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-semibold text-neutral-950 dark:text-white">{opt.title}</span>
                        <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">{opt.desc}</span>
                      </span>
                      {active && <Check className="w-4 h-4 text-[var(--app-accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />

            {/* Định dạng số */}
            <button
              type="button"
              onClick={() => toggleInlinePanel('format')}
              aria-expanded={openInlinePanel === 'format'}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#F59E0B]', <Hash className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Định dạng số' : 'Number Format'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs sm:text-sm font-mono text-neutral-500 dark:text-neutral-400">{formatLabel}</span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 transition-transform duration-200 ${
                    openInlinePanel === 'format' ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </div>
            </button>
            {openInlinePanel === 'format' && (
              <div className="px-4 py-3 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.025] border-t border-neutral-100 dark:border-neutral-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    { id: 'vi-VN', title: '15.300.000 ₫', desc: isVi ? 'Kiểu Việt Nam (dấu chấm)' : 'Vietnamese format' },
                    { id: 'en-US', title: '15,300,000 ₫', desc: isVi ? 'Kiểu Quốc tế (dấu phẩy)' : 'International format' },
                  ] as const
                ).map((opt) => {
                  const active = prefs.numberFormat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ numberFormat: opt.id })}
                      className={`p-2.5 rounded-[8px] border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--app-accent)] bg-[var(--app-surface)] dark:bg-white/[0.08]'
                          : 'border-neutral-200/70 dark:border-neutral-800 bg-[var(--app-surface)]/70 dark:bg-black/40 hover:border-neutral-400'
                      }`}
                    >
                      <span>
                        <span className="block text-sm font-mono font-semibold text-neutral-950 dark:text-white">{opt.title}</span>
                        <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">{opt.desc}</span>
                      </span>
                      {active && <Check className="w-4 h-4 text-[var(--app-accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Group 2: Không gian & Bảo mật (Collapsible + Inline Workspace Accordion) */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => toggleGroup('workspace')}
          aria-expanded={!collapsedGroups.workspace}
          className="w-full px-2 py-1 flex items-center justify-between gap-2 text-left cursor-pointer group"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-neutral-200 transition-colors">
            {isVi ? 'Không gian & Bảo mật' : 'Workspace & Security'}
          </span>
          <span className="flex items-center gap-1.5 min-w-0">
            {collapsedGroups.workspace && (
              <span className="text-[11px] text-neutral-400 truncate max-w-[160px]">
                {workspace.currency} · {security.mfaEnabled ? 'MFA ✓' : 'MFA'}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 shrink-0 ${
                collapsedGroups.workspace ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </span>
        </button>

        {!collapsedGroups.workspace && (
          <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                setProfileError('');
                setDraftWsName(workspace.name);
                setDraftWsCurrency(workspace.currency);
                toggleInlinePanel('workspace');
              }}
              aria-expanded={openInlinePanel === 'workspace'}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 shrink-0">
                {renderIconTile('bg-[#0284C7]', <Wallet className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white whitespace-nowrap">
                  {isVi ? 'Không gian' : 'Workspace'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0 justify-end">
                <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 truncate">
                  {workspace.name} · {workspace.currency}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 shrink-0 transition-transform duration-200 ${
                    openInlinePanel === 'workspace' ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </div>
            </button>
            {openInlinePanel === 'workspace' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draftWsName.trim()) {
                    setProfileError(isVi ? 'Tên không gian không được để trống.' : 'Workspace Name is required.');
                    return;
                  }
                  setProfileError('');
                  onUpdateWorkspace({ name: draftWsName.trim(), currency: draftWsCurrency });
                  setOpenInlinePanel(null);
                }}
                className="px-4 py-3.5 bg-[var(--app-surface-muted)]/40 dark:bg-white/[0.025] border-t border-neutral-100 dark:border-neutral-800/80 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InputField
                    label={isVi ? 'Tên không gian *' : 'Workspace Name *'}
                    value={draftWsName}
                    onChange={(e) => {
                      setDraftWsName(e.target.value);
                      if (profileError) setProfileError('');
                    }}
                    error={profileError}
                  />
                  <SelectField
                    label={isVi ? 'Tiền tệ mặc định' : 'Default Currency'}
                    value={draftWsCurrency}
                    onChange={(e) => setDraftWsCurrency(e.target.value as CurrencyCode)}
                    options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setOpenInlinePanel(null)}>
                    {isVi ? 'Đóng' : 'Close'}
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    {isVi ? 'Lưu không gian' : 'Save Workspace'}
                  </Button>
                </div>
              </form>
            )}

            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />

            <div className="w-full px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#EA580C]', <Building2 className="w-4 h-4" />)}
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                    {isVi ? 'Phân hệ Doanh nghiệp' : 'Business Mode'}
                  </span>
                  <InfoHint
                    text={
                      isVi
                        ? 'Bật khi bạn cần Hóa đơn AR/AP, Phê duyệt chi, Nhân sự và Nhật ký kiểm toán.'
                        : 'Enable Invoices, Approvals, Team, Documents, and Audit Logs.'
                    }
                  />
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.enableBusinessAddon}
                aria-label={isVi ? 'Bật tắt phân hệ Doanh nghiệp' : 'Toggle Business Mode'}
                onClick={() => onUpdatePrefs({ enableBusinessAddon: !prefs.enableBusinessAddon })}
                className={`relative w-[46px] h-[28px] rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
                  prefs.enableBusinessAddon ? 'bg-[#34C759]' : 'bg-neutral-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  className={`block w-[22px] h-[22px] rounded-full bg-white shadow-sm transform transition-transform duration-200 absolute top-[3px] left-[3px] ${
                    prefs.enableBusinessAddon ? 'translate-x-[18px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {onOpenSecurity && (
              <>
                <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
                <button
                  type="button"
                  onClick={onOpenSecurity}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIconTile('bg-[#16A34A]', <ShieldCheck className="w-4 h-4" />)}
                    <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                      {isVi ? 'Bảo mật & Mật khẩu' : 'Security & Password'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                      {security.mfaEnabled ? (isVi ? 'MFA bật' : 'MFA On') : isVi ? 'MFA tắt' : 'MFA Off'}
                    </span>
                    <ChevronRight className="w-4 h-4 text-neutral-400" />
                  </div>
                </button>
              </>
            )}

            {isAdmin && onOpenAdmin && (
              <>
                <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIconTile('bg-[#7C3AED]', <Lock className="w-4 h-4" />)}
                    <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                      {isVi ? 'Quản trị Admin' : 'Admin Console'}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Group 2.5: Phân bổ lương & Ngân sách */}
      {budgetAllocationSlot && (
        <div id="settings-salary-allocation" className="space-y-1.5">
          <button
            type="button"
            onClick={() => toggleGroup('budgets')}
            aria-expanded={!collapsedGroups.budgets}
            className="w-full px-2 py-1 flex items-center justify-between gap-2 text-left cursor-pointer group"
          >
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-neutral-200 transition-colors">
              <PiggyBank className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {isVi ? 'Phân bổ lương & Ngân sách' : 'Salary Allocation & Budgets'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 shrink-0 ${
                collapsedGroups.budgets ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </button>
          {!collapsedGroups.budgets && (
            <div className="rounded-[12px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] p-3 sm:p-4">
              {budgetAllocationSlot}
            </div>
          )}
        </div>
      )}

      {/* Group 3: Dữ liệu & Sao lưu (Collapsible) */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => toggleGroup('data')}
          aria-expanded={!collapsedGroups.data}
          className="w-full px-2 py-1 flex items-center justify-between gap-2 text-left cursor-pointer group"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-neutral-200 transition-colors">
            {isVi ? 'Dữ liệu & Sao lưu' : 'Data & Backup'}
          </span>
          <span className="flex items-center gap-1.5 min-w-0">
            {collapsedGroups.data && (
              <span className="text-[11px] text-neutral-400">{isVi ? 'CSV, JSON' : 'CSV, JSON'}</span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 shrink-0 ${
                collapsedGroups.data ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </span>
        </button>
        {!collapsedGroups.data && (
          <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] overflow-hidden">
            {onExportTransactionsCsv && (
              <>
                <button
                  type="button"
                  onClick={onExportTransactionsCsv}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIconTile('bg-[#0D9488]', <FileSpreadsheet className="w-4 h-4" />)}
                    <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                      {isVi ? 'Xuất CSV Thu & Chi' : 'Export Ledger CSV'}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>
                <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
              </>
            )}
            {onExportMultiYearCsv && (
              <>
                <button
                  type="button"
                  onClick={onExportMultiYearCsv}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIconTile('bg-[#0284C7]', <FileSpreadsheet className="w-4 h-4" />)}
                    <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                      {isVi ? 'Xuất CSV Các năm' : 'Export Multi-Year CSV'}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>
                <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
              </>
            )}
            <button
              type="button"
              onClick={onExportAllData}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#4F46E5]', <Download className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {isVi ? 'Sao lưu toàn bộ (JSON)' : 'Full Backup (JSON)'}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
          </div>
        )}
      </div>

      {/* Group 4: Quản lý dữ liệu (Collapsible) */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => toggleGroup('manage')}
          aria-expanded={!collapsedGroups.manage}
          className="w-full px-2 py-1 flex items-center justify-between gap-2 text-left cursor-pointer group"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-neutral-200 transition-colors">
            {isVi ? 'Quản lý' : 'Manage'}
          </span>
          <span className="flex items-center gap-1.5 min-w-0">
            {collapsedGroups.manage && (
              <span className="text-[11px] text-neutral-400">{isVi ? 'Làm mới, Xóa sổ' : 'Reset, Delete'}</span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 shrink-0 ${
                collapsedGroups.manage ? '-rotate-90' : 'rotate-0'
              }`}
            />
          </span>
        </button>
        {!collapsedGroups.manage && (
          <div className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] overflow-hidden">
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--app-surface-muted)]/45 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#71717A]', <RefreshCw className="w-4 h-4" />)}
                <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                  {isVi ? 'Làm mới sổ về trống' : 'Reset Workspace to Empty'}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
            <div className="ml-14 border-t border-neutral-100 dark:border-neutral-800/70" />
            <button
              type="button"
              onClick={() => setDeleteWsConfirm(true)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-red-50/60 dark:hover:bg-red-950/25 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                {renderIconTile('bg-[#EF4444]', <Trash2 className="w-4 h-4" />)}
                <span className="text-sm font-medium text-red-600 dark:text-red-400 truncate">
                  {isVi ? 'Xóa không gian hiện tại' : 'Delete Current Workspace'}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-red-400/80 shrink-0" />
            </button>
          </div>
        )}
      </div>

      {/* Standalone Sign Out Row */}
      {onSignOut && (
        <button
          type="button"
          onClick={onSignOut}
          className="w-full rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0B0B0B] border border-[var(--app-border)] shadow-[var(--app-card-shadow)] px-4 py-3.5 flex items-center justify-center gap-2 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50/60 dark:hover:bg-red-950/25 active:scale-[0.99] transition-all cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{isVi ? 'Đăng xuất' : 'Sign Out'}</span>
        </button>
      )}

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={onResetWorkspaceData}
        title={isVi ? 'Xác nhận làm mới dữ liệu về trống' : 'Confirm Clean Workspace Reset'}
        description={
          isVi
            ? 'Toàn bộ giao dịch, ngân sách và tài sản trong tài khoản hiện tại sẽ được xóa về trạng thái trống ban đầu.'
            : 'All transactions, budgets, and assets in this account will be cleared back to a fresh empty workspace.'
        }
        confirmLabel={isVi ? 'Xóa & Làm mới' : 'Reset to Empty'}
        destructive
      />

      <ConfirmDialog
        open={deleteWsConfirm}
        onClose={() => setDeleteWsConfirm(false)}
        onConfirm={() => onDeleteWorkspace(workspace.id)}
        title={isVi ? 'Xác nhận xóa không gian làm việc' : 'Confirm Workspace Deletion'}
        description={
          isVi
            ? `Bạn có chắc muốn xóa "${workspace.name}"? Hành động này không thể hoàn tác nếu có nhiều hơn 1 không gian.`
            : `Delete "${workspace.name}"? At least one workspace must remain active.`
        }
        confirmLabel={isVi ? 'Xóa không gian' : 'Delete Workspace'}
        destructive
      />
    </div>
  );
};
