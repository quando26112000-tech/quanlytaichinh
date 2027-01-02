import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Fingerprint,
  FolderOpen,
  History,
  Home,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  computeInitials,
  createCleanSecurityState,
  createCleanWorkspace,
  createStarterWorkspacesForAccount,
} from './data/seedData';
import { useT } from './i18n/translations';
import type {
  AccountingMode,
  ActiveModule,
  AppPreferences,
  AssetItem,
  AuditLogEntry,
  AuthAccountRecord,
  BudgetItem,
  ChartOfAccount,
  CurrencyCode,
  FinancialAccount,
  FinancialGoal,
  InvestmentHolding,
  InvoiceItem,
  JournalEntry,
  LoanItem,
  NotificationItem,
  SavingsDepositItem,
  SecurityState,
  TeamMember,
  TeamRole,
  Transaction,
  TransactionType,
  UserProfile,
  WorkspaceData,
  WorkspaceType,
} from './types/finance';
import {
  LOAN_FLOW_OPTIONS,
  LOAN_FLOW_TAG,
  type LoanFlowKind,
  PERSONAL_EXPENSE_CATEGORIES,
  PERSONAL_INCOME_CATEGORIES,
  SUPPORTED_CURRENCIES,
  addMonthsToIsoDate,
  applyTransactionToAccounts,
  buildMultiYearCsvRows,
  buildTransactionsCsvRows,
  calculateInvoiceTotals,
  convertCurrency,
  copyAllocationFromPreviousMonth,
  createJournalEntryFromTransaction,
  createReversalJournalEntry,
  formatCsvWithBom,
  formatCurrency,
  getCurrentYearMonth,
  getExchangeRate,
  getMonthBudgets,
  getMonthIncomePlan,
  getTodayIsoDate,
  isCountableExpense,
  isCountableIncome,
  postJournalEntry,
  resolveExpenseCoaCode,
  resolveOrCreateAccountsForWallets,
  reverseTransactionFromAccounts,
} from './utils/accounting';
import type { SmartCsvParseResult } from './utils/accounting';
import {
  extractLinkedLoanId,
  extractLinkedSavingsEvent,
  extractLinkedSavingsId,
  investmentIdTag,
  loanIdTag,
  savingsEventTag,
  savingsIdTag,
  type AccountDiscrepancy,
} from './utils/ledgerSync';
import { AccountingView } from './components/modules/AccountingView';
import { AccountsView } from './components/modules/AccountsView';
import { AdminConsoleView } from './components/modules/AdminConsoleView';
import { AnnualReportView } from './components/modules/AnnualReportView';
import { AssetsLiabilitiesView } from './components/modules/AssetsLiabilitiesView';
import { AuthGateView } from './components/modules/AuthGateView';
import { AuthOnboardingModal } from './components/modules/AuthOnboardingModal';
import { BudgetsPlanningView } from './components/modules/BudgetsPlanningView';
import { GovernanceView } from './components/modules/GovernanceView';
import { InvoicesView } from './components/modules/InvoicesView';
import { MultitaskDock } from './components/modules/MultitaskDock';
import { ReportsAnalyticsView } from './components/modules/ReportsAnalyticsView';
import { SecuritySettingsView } from './components/modules/SecuritySettingsView';
import { ShoppingCalculatorView } from './components/modules/ShoppingCalculatorView';
import { TransactionsView } from './components/modules/TransactionsView';
import { CreateWorkspaceModal } from './components/modules/WorkspaceCommandModals';
import { BankBadge } from './components/ui/BankBadge';
import { Button, InputField, Modal, MoneyInput, SelectField, ToastBanner } from './components/ui/Primitives';
import { AppLogo } from './components/ui/AppLogo';
import { formatNumericInput, parseNumericInput } from './utils/numberInput';
import {
  RAW_SCHEMA_SQL,
  deleteAllRelationalTransactions,
  deleteRelationalTransactions,
  ensureCloudProfile,
  exchangeRecoveryCode,
  fetchCloudAnnouncements,
  fetchCloudAuditLogs,
  fetchCloudLedger,
  fetchCloudRecoveryCodeCount,
  fetchRelationalTransactions,
  insertCloudAuditLog,
  isSupabaseConfigured,
  saveCloudLedger,
  saveCloudRecoveryCodes,
  subscribeToUserCloudChanges,
  supabase,
  supabaseConfigStatus,
  syncRelationalTransactions,
  verifyRecoveryOtp,
  verifyRecoveryTokenHash,
  type CloudAnnouncementRow,
} from './lib/supabase';
import {
  classifyAndTranslateAuthError,
  getFriendlyDatabaseErrorVi,
  isMissingSchemaError,
  isNetworkErrorMessage,
} from './utils/supabaseConfig';
import {
  TERMS_VERSION,
  generateNumericOtp,
  isSafeAvatarUrl,
  parseAuthIdentifier,
  validateRegistrationInput,
  type RegistrationPayload,
} from './utils/authValidation';
import {
  clearBiometricCredential,
  clearFailedLogins,
  detectBrowserDeviceLabel,
  evaluatePasswordStrength,
  generateRecoveryCodes,
  getAuthRedirectUrl,
  getLoginLockRemainingMs,
  hashPassword,
  hashRecoveryCodes,
  normalizeEmail,
  parseRecoveryUrlParams,
  recordFailedLogin,
  registerBiometricCredential,
  verifyAndConsumeRecoveryCode,
  verifyBiometricUnlock,
  verifyPasswordHash,
  type FailedLoginMap,
} from './utils/security';

const ACCOUNTS_STORAGE_KEY = 'vinaledger_accounts_v2';
const SESSION_STORAGE_KEY = 'vinaledger_session_v2';
const USER_STATE_PREFIX = 'vinaledger_state_u2_';
const GLOBAL_PREFS_KEY = 'vinaledger_prefs_v2';
const FAILED_LOGIN_STORAGE_KEY = 'vinaledger_login_guard_v1';

interface PersistedState {
  workspaces: WorkspaceData[];
  activeWorkspaceId: string;
  user: UserProfile;
  security: SecurityState;
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  prefs: AppPreferences;
}

const DEFAULT_PREFS: AppPreferences = {
  language: 'vi',
  theme: 'light',
  colorTemplate: 'pure',
  fontFamily: 'plus_jakarta',
  fontScale: 'md',
  sidebarCollapsed: false,
  numberFormat: 'vi-VN',
  dateFormat: 'DD/MM/YYYY',
  showDemoBanner: false,
  enableBusinessAddon: false,
  hideAmounts: false,
};

const VALID_MODULES: ActiveModule[] = [
  'transactions',
  'annual_report',
  'budgets',
  'shopping',
  'accounts',
  'assets_liabilities',
  'accounting',
  'invoices',
  'reports',
  'approvals',
  'team',
  'documents',
  'audit',
  'security',
  'admin',
  'settings',
];

function parseModuleFromHash(): ActiveModule {
  try {
    const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
    if (raw === 'overview') return 'annual_report';
    if (raw === 'budgets') return 'settings';
    if (VALID_MODULES.includes(raw as ActiveModule)) {
      return raw as ActiveModule;
    }
  } catch {
    // Ignore hash access errors
  }
  return 'transactions';
}

function loadFailedLogins(): FailedLoginMap {
  try {
    const raw = sessionStorage.getItem(FAILED_LOGIN_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as FailedLoginMap;
  } catch {
    return {};
  }
}

function saveFailedLogins(map: FailedLoginMap): void {
  try {
    sessionStorage.setItem(FAILED_LOGIN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage issues
  }
}

function loadAccounts(): AuthAccountRecord[] {
  if (isSupabaseConfigured) return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as (AuthAccountRecord & { password?: string })[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((a) => typeof a?.id === 'string' && typeof a?.email === 'string' && typeof a?.passwordHash === 'string' && a.passwordHash.startsWith('pbkdf2_v1$'))
      .map(({ password: _legacy, ...rest }) => rest);
  } catch {
    return [];
  }
}

function loadGlobalPrefs(): AppPreferences {
  try {
    const raw = localStorage.getItem(GLOBAL_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<AppPreferences>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

function loadInitialSession(accounts: AuthAccountRecord[]): string | null {
  if (isSupabaseConfigured) return null;
  try {
    const saved = localStorage.getItem(SESSION_STORAGE_KEY);
    if (saved && accounts.some((a) => a.id === saved)) {
      return saved;
    }
    return null;
  } catch {
    return null;
  }
}

function createStateForAccount(
  account: AuthAccountRecord,
  basePrefs?: AppPreferences,
  primaryCurrency: CurrencyCode = 'VND'
): PersistedState {
  const starterWorkspaces = createStarterWorkspacesForAccount(account).map((ws, idx) =>
    idx === 0
      ? {
          ...ws,
          currency: primaryCurrency,
          accounts: ws.accounts.map((acc) => ({ ...acc, currency: primaryCurrency })),
        }
      : ws
  );
  const sec = createCleanSecurityState();
  const nowStamp = `${getTodayIsoDate()} ${new Date().toTimeString().slice(0, 5)}`;
  return {
    workspaces: starterWorkspaces,
    activeWorkspaceId: starterWorkspaces[0].id,
    user: {
      name: account.name,
      email: account.email,
      phone: account.phone,
      avatarInitials: account.avatarInitials,
      avatarUrl: account.avatarUrl && isSafeAvatarUrl(account.avatarUrl) ? account.avatarUrl : undefined,
      plan: account.plan,
      timezone: account.timezone,
      emailVerified: account.emailVerified,
      phoneVerified: account.phoneVerified,
      termsAcceptedAt: account.termsAcceptedAt,
      termsVersion: account.termsVersion,
    },
    security: {
      ...sec,
      loginHistory: [
        {
          id: `lh-${Date.now()}`,
          timestamp: nowStamp,
          device: 'Trình duyệt hiện tại',
          location: 'Phiên làm việc hiện tại',
          method: 'Mật khẩu',
          status: 'success',
        },
      ],
    },
    auditLogs: [],
    notifications: [],
    prefs: {
      ...(basePrefs || DEFAULT_PREFS),
      ...(account.language ? { language: account.language } : {}),
      ...(account.timezone ? { timezone: account.timezone } : {}),
    },
  };
}

function createGuestPlaceholderState(fallbackPrefs?: AppPreferences): PersistedState {
  const blankAccount: AuthAccountRecord = {
    id: 'guest',
    name: 'Người dùng',
    email: '',
    passwordHash: '',
    phone: '',
    avatarInitials: 'VL',
    plan: 'personal_pro',
    seedTemplate: 'fresh',
  };
  return createStateForAccount(blankAccount, fallbackPrefs);
}

function loadUserState(account?: AuthAccountRecord, fallbackPrefs?: AppPreferences): PersistedState {
  if (!account) return createGuestPlaceholderState(fallbackPrefs);
  const defaultState = createStateForAccount(account, fallbackPrefs);
  try {
    const raw = localStorage.getItem(`${USER_STATE_PREFIX}${account.id}`);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed.workspaces || parsed.workspaces.length === 0) return defaultState;
    return {
      ...defaultState,
      ...parsed,
      prefs: { ...defaultState.prefs, ...(parsed.prefs || {}) },
    };
  } catch {
    return defaultState;
  }
}

export default function App() {
  const [accounts, setAccounts] = useState<AuthAccountRecord[]>(() => loadAccounts());
  const [activeUserId, setActiveUserId] = useState<string | null>(() => loadInitialSession(loadAccounts()));
  const [globalPrefs, setGlobalPrefs] = useState<AppPreferences>(() => loadGlobalPrefs());
  const [state, setState] = useState<PersistedState>(() => {
    const initialAccounts = loadAccounts();
    const initialId = loadInitialSession(initialAccounts);
    const activeAcc = initialAccounts.find((a) => a.id === initialId);
    return loadUserState(activeAcc, loadGlobalPrefs());
  });
  const [activeModule, setActiveModule] = useState<ActiveModule>(() => parseModuleFromHash());
  const [pendingSettingsSection, setPendingSettingsSection] = useState<'budgets' | null>(() => {
    try {
      return window.location.hash.replace(/^#\/?/, '').split('?')[0].trim() === 'budgets' ? 'budgets' : null;
    } catch {
      return null;
    }
  });
  const [dateRange, setDateRange] = useState<string>(() => getCurrentYearMonth());
  const [navHistory, setNavHistory] = useState<{ module: ActiveModule; dateRange: string }[]>([]);
  const [navForwardStack, setNavForwardStack] = useState<{ module: ActiveModule; dateRange: string }[]>([]);

  // Popovers, sheets, and modals
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const wsPopoverRef = useRef<HTMLDivElement>(null);
  const notifPopoverRef = useRef<HTMLDivElement>(null);
  const userPopoverRef = useRef<HTMLDivElement>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [tabletDrawerOpen, setTabletDrawerOpen] = useState(false);
  const [headerSearchQuery, setHeaderSearchQuery] = useState('');
  const [headerSearchFocused, setHeaderSearchFocused] = useState(false);
  const headerSearchRef = useRef<HTMLDivElement>(null);
  const headerSearchInputRef = useRef<HTMLInputElement>(null);
  const [createWsOpen, setCreateWsOpen] = useState(false);
  const [authModal, setAuthModal] = useState<{
    open: boolean;
    mode: 'auth' | 'onboarding';
    authScreen?: 'signin' | 'logout_confirm';
  }>({
    open: false,
    mode: 'auth',
    authScreen: 'signin',
  });
  const [quickTxModal, setQuickTxModal] = useState<{
    open: boolean;
    type: 'income' | 'expense' | 'transfer' | 'fx_exchange' | 'loan';
  }>({
    open: false,
    type: 'expense',
  });
  const [qLoanKind, setQLoanKind] = useState<LoanFlowKind>('lend');
  const [toast, setToast] = useState<{ id: string; message: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const [pendingLogin, setPendingLogin] = useState<
    | { kind: 'existing'; account: AuthAccountRecord }
    | { kind: 'signup'; name: string; email: string; passwordHash: string; currency: CurrencyCode }
    | null
  >(null);
  const [bootingCloud, setBootingCloud] = useState<boolean>(isSupabaseConfigured);
  const [recoveryMode, setRecoveryMode] = useState<boolean>(false);
  const [recoveryError, setRecoveryError] = useState<string>('');
  const [dockOpen, setDockOpen] = useState<boolean>(false);
  const [recentModules, setRecentModules] = useState<ActiveModule[]>(['transactions', 'annual_report', 'accounts']);
  const [syncingDb, setSyncingDb] = useState<boolean>(false);
  const [cloudRecoveryCount, setCloudRecoveryCount] = useState<number>(0);
  const [announcements, setAnnouncements] = useState<CloudAnnouncementRow[]>([]);
  const [cloudSyncState, setCloudSyncState] = useState<{
    status: 'idle' | 'syncing' | 'synced' | 'error';
    error?: string;
    needsSchemaSetup?: boolean;
    lastSyncedAt?: string;
  }>({ status: 'idle' });
  const [screenLocked, setScreenLocked] = useState<boolean>(false);
  const [unlockPwd, setUnlockPwd] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const loginTimerRef = useRef<number | null>(null);
  const cloudHydratedRef = useRef<boolean>(false);
  const cloudUserIdRef = useRef<string | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const skipNextCloudSaveRef = useRef<boolean>(false);
  const lastCloudVersionRef = useRef<number>(0);
  const latestCloudMetaRef = useRef<{ userId: string; name: string; email: string; state: PersistedState } | null>(null);
  const recoveryIntentRef = useRef<boolean>(false);
  const failedLoginsRef = useRef<FailedLoginMap>(loadFailedLogins());

  // Quick Transaction Modal fields
  const [qAmount, setQAmount] = useState('');
  const [qDate, setQDate] = useState(() => getTodayIsoDate());
  const [qCurrency, setQCurrency] = useState<CurrencyCode>('VND');
  const [qTargetCurrency, setQTargetCurrency] = useState<CurrencyCode>('USD');
  const [qFxRate, setQFxRate] = useState('25400');
  const [qDesc, setQDesc] = useState('');
  const [qCategory, setQCategory] = useState('Ăn uống & Thực phẩm');
  const [qCounterparty, setQCounterparty] = useState('');
  const [qSourceId, setQSourceId] = useState('');
  const [qDestId, setQDestId] = useState('');
  const [qQuickWalletOpen, setQQuickWalletOpen] = useState(false);
  const [qQuickWalletName, setQQuickWalletName] = useState('');
  const [qError, setQError] = useState('');
  const [qFeedback, setQFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const pendingSignupOtpRef = useRef<{
    identifier: string;
    kind: 'email';
    codeHash: string;
    expiresAt: number;
    attempts: number;
    resendAvailableAt: number;
    accountDraft: AuthAccountRecord;
    currency: CurrencyCode;
  } | null>(null);

  const t = useT(state.prefs.language);
  const isVi = state.prefs.language === 'vi';

  const activeWorkspace = useMemo(
    () => state.workspaces.find((w) => w.id === state.activeWorkspaceId) || state.workspaces[0],
    [state.workspaces, state.activeWorkspaceId]
  );

  const currentAccount = useMemo(
    () => accounts.find((a) => a.id === activeUserId) || null,
    [accounts, activeUserId]
  );

  // Sync theme, color template, font family, and font scale to <html> element
  useEffect(() => {
    const activeTheme = activeUserId ? state.prefs.theme : globalPrefs.theme;
    const activeTpl = activeUserId ? state.prefs.colorTemplate : globalPrefs.colorTemplate;
    const activeFont = activeUserId ? state.prefs.fontFamily : globalPrefs.fontFamily;
    const activeScale = activeUserId ? state.prefs.fontScale : globalPrefs.fontScale;
    const root = document.documentElement;
    if (activeTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-template', activeTpl || 'pure');
    root.setAttribute('data-font', activeFont || 'plus_jakarta');
    root.setAttribute('data-font-scale', activeScale || 'md');
    root.removeAttribute('data-surface-tone');
    root.removeAttribute('data-wallpaper');
  }, [
    activeUserId,
    state.prefs.theme,
    state.prefs.colorTemplate,
    state.prefs.fontFamily,
    state.prefs.fontScale,
    globalPrefs.theme,
    globalPrefs.colorTemplate,
    globalPrefs.fontFamily,
    globalPrefs.fontScale,
  ]);

  // Persist account list & active user state (local mode only; cloud mode keeps data in Supabase)
  useEffect(() => {
    if (isSupabaseConfigured) return;
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
    } catch {
      // Ignore storage quota issues
    }
  }, [accounts]);

  useEffect(() => {
    try {
      localStorage.setItem(GLOBAL_PREFS_KEY, JSON.stringify(globalPrefs));
    } catch {
      // Ignore
    }
  }, [globalPrefs]);

  const buildMirroredTxRows = (targetState: PersistedState) =>
    targetState.workspaces.flatMap((ws) =>
      ws.transactions.map((tx) => ({
        id: tx.id,
        workspace_id: ws.id,
        tx_date: tx.date,
        type:
          tx.type === 'income'
            ? ('INCOME' as const)
            : tx.type === 'transfer'
            ? ('TRANSFER' as const)
            : ('EXPENSE' as const),
        amount: tx.amount,
        currency: tx.currency || ws.currency || 'VND',
        category: tx.category || 'Khác',
        description: tx.description || '',
        counterparty: tx.counterparty || '',
        status: tx.status === 'reversed' ? ('VOID' as const) : ('POSTED' as const),
      }))
    );

  const persistCloudSnapshot = async (
    targetUserId: string,
    targetState: PersistedState
  ): Promise<{
    ok: boolean;
    error?: string;
    needsSchemaSetup?: boolean;
    ledgerOk?: boolean;
    txTableOk?: boolean;
    syncedTxCount?: number;
    totalTxCount?: number;
  }> => {
    setCloudSyncState((prev) => ({ ...prev, status: 'syncing', error: undefined }));
    const mirroredRows = buildMirroredTxRows(targetState);
    const [ledgerRes, relRes] = await Promise.all([
      saveCloudLedger(targetUserId, targetState.user.name, targetState.user.email, targetState),
      syncRelationalTransactions(targetUserId, mirroredRows),
    ]);

    if (ledgerRes.ok && typeof ledgerRes.version === 'number') {
      lastCloudVersionRef.current = Math.max(lastCloudVersionRef.current, ledgerRes.version);
    }

    if (!ledgerRes.ok && !relRes.ok) {
      const friendly = `Bảng user_ledgers: ${getFriendlyDatabaseErrorVi(ledgerRes.error || '', ledgerRes.code)} | Bảng transactions: ${getFriendlyDatabaseErrorVi(relRes.error || '', relRes.code)}`;
      const needsSchema =
        isMissingSchemaError(ledgerRes.error || '', ledgerRes.code) ||
        isMissingSchemaError(relRes.error || '', relRes.code);
      setCloudSyncState({
        status: 'error',
        error: friendly,
        needsSchemaSetup: needsSchema,
      });
      return {
        ok: false,
        error: friendly,
        needsSchemaSetup: needsSchema,
        ledgerOk: false,
        txTableOk: false,
        syncedTxCount: 0,
        totalTxCount: mirroredRows.length,
      };
    }

    if (!ledgerRes.ok) {
      const friendly = getFriendlyDatabaseErrorVi(ledgerRes.error || '', ledgerRes.code);
      const needsSchema = isMissingSchemaError(ledgerRes.error || '', ledgerRes.code);
      setCloudSyncState({
        status: 'error',
        error: friendly,
        needsSchemaSetup: needsSchema,
      });
      return {
        ok: false,
        error: friendly,
        needsSchemaSetup: needsSchema,
        ledgerOk: false,
        txTableOk: true,
        syncedTxCount: relRes.syncedCount ?? mirroredRows.length,
        totalTxCount: mirroredRows.length,
      };
    }

    if (!relRes.ok) {
      const friendly = getFriendlyDatabaseErrorVi(relRes.error || '', relRes.code);
      const needsSchema = isMissingSchemaError(relRes.error || '', relRes.code);
      setCloudSyncState({
        status: 'error',
        error: `Đã lưu sổ chính (user_ledgers) nhưng bảng transactions chưa nhận dữ liệu: ${friendly}`,
        needsSchemaSetup: needsSchema,
      });
      return {
        ok: false,
        error: `Đã lưu user_ledgers nhưng bảng transactions lỗi: ${friendly}`,
        needsSchemaSetup: needsSchema,
        ledgerOk: true,
        txTableOk: false,
        syncedTxCount: 0,
        totalTxCount: mirroredRows.length,
      };
    }

    const nowStamp = new Date().toTimeString().slice(0, 5);
    setCloudSyncState({
      status: 'synced',
      lastSyncedAt: nowStamp,
      error: undefined,
      needsSchemaSetup: false,
    });
    return {
      ok: true,
      ledgerOk: true,
      txTableOk: true,
      syncedTxCount: relRes.syncedCount ?? mirroredRows.length,
      totalTxCount: mirroredRows.length,
    };
  };

  useEffect(() => {
    if (isSupabaseConfigured) {
      if (!activeUserId || !cloudHydratedRef.current) return;
      latestCloudMetaRef.current = {
        userId: activeUserId,
        name: state.user.name,
        email: state.user.email,
        state,
      };
      // Skip echoing state right back to Supabase when we just hydrated or pulled from cloud
      if (skipNextCloudSaveRef.current) {
        skipNextCloudSaveRef.current = false;
        return;
      }
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
      cloudSaveTimerRef.current = window.setTimeout(() => {
        cloudSaveTimerRef.current = null;
        void persistCloudSnapshot(activeUserId, state);
      }, 650);
      return;
    }
    try {
      if (activeUserId) {
        localStorage.setItem(SESSION_STORAGE_KEY, activeUserId);
        localStorage.setItem(`${USER_STATE_PREFIX}${activeUserId}`, JSON.stringify(state));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota issues in private browsing
    }
  }, [activeUserId, state]);

  // Flush pending cloud save immediately when switching apps on iPhone Safari / backgrounding tab
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const flushOnHide = () => {
      if (
        document.visibilityState === 'hidden' &&
        cloudSaveTimerRef.current !== null &&
        cloudHydratedRef.current &&
        latestCloudMetaRef.current
      ) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
        const { userId, state: latestState } = latestCloudMetaRef.current;
        void persistCloudSnapshot(userId, latestState);
      }
    };
    document.addEventListener('visibilitychange', flushOnHide);
    window.addEventListener('pagehide', flushOnHide);
    return () => {
      document.removeEventListener('visibilitychange', flushOnHide);
      window.removeEventListener('pagehide', flushOnHide);
    };
  }, []);

  // Auto-lock screen after inactivity based on security.sessionTimeoutMinutes
  useEffect(() => {
    if (!activeUserId || screenLocked) return;
    const timeoutMs = Math.max(1, state.security.sessionTimeoutMinutes || 15) * 60_000;
    let timer = window.setTimeout(() => {
      setUnlockPwd('');
      setUnlockError('');
      setScreenLocked(true);
    }, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setUnlockPwd('');
        setUnlockError('');
        setScreenLocked(true);
      }, timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [activeUserId, screenLocked, state.security.sessionTimeoutMinutes]);

  // Hydrate and subscribe to Supabase Auth session for cross-device login & sync
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) {
      setBootingCloud(false);
      return;
    }

    let cancelled = false;

    const mergeExternalTransactionsWithBalances = (
      targetState: PersistedState,
      relRows: {
        id: string;
        tx_date: string;
        type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
        amount: number;
        currency: string;
        category: string;
        description: string;
        counterparty: string;
        status: 'DRAFT' | 'POSTED' | 'VOID';
      }[]
    ): { nextState: PersistedState; addedCount: number } => {
      if (relRows.length === 0 || targetState.workspaces.length === 0) {
        return { nextState: targetState, addedCount: 0 };
      }
      const primaryWs = targetState.workspaces[0];
      const existingIds = new Set(
        targetState.workspaces.flatMap((w) => w.transactions.map((t) => t.id))
      );
      const externalRows = relRows.filter((r) => !existingIds.has(r.id) && r.status !== 'VOID');
      if (externalRows.length === 0) {
        return { nextState: targetState, addedCount: 0 };
      }
      const candidateWallets = Array.from(
        new Set(
          externalRows
            .map((r) => (r.counterparty || '').trim())
            .filter((name) => name && name !== 'Supabase DB' && name !== 'CSV Import')
        )
      );
      const { nextAccounts: resolvedAccounts, walletToAccountId } = resolveOrCreateAccountsForWallets(
        primaryWs.accounts,
        candidateWallets,
        primaryWs.currency
      );
      const fallbackAccountId = resolvedAccounts[0]?.id || 'acc-cash';
      const imported: Transaction[] = externalRows.map((r) => {
        const txType: TransactionType =
          r.type === 'INCOME' ? 'income' : r.type === 'TRANSFER' ? 'transfer' : 'expense';
        const matchedAccId = walletToAccountId.get((r.counterparty || '').trim()) || fallbackAccountId;
        const isInternalPair =
          (r.category || '').toLowerCase().includes('chuyển khoản nội bộ') ||
          (r.description || '').toLowerCase().includes('between accounts');
        return {
          id: r.id,
          date: r.tx_date,
          type: txType,
          amount: Number(r.amount) || 0,
          currency: (r.currency as CurrencyCode) || primaryWs.currency,
          category: r.category || 'Khác',
          description: r.description || 'Đồng bộ từ Supabase',
          counterparty: r.counterparty || 'Supabase DB',
          sourceAccountId: txType === 'expense' || txType === 'transfer' ? matchedAccId : undefined,
          destinationAccountId: txType === 'income' ? matchedAccId : undefined,
          status: 'posted',
          referenceNumber: r.id.slice(0, 12),
          tags: isInternalPair ? ['supabase', 'internal-transfer-pair'] : ['supabase'],
        };
      });
      let updatedAccounts = resolvedAccounts;
      for (const tx of imported) {
        updatedAccounts = applyTransactionToAccounts(updatedAccounts, tx);
      }
      const nextState: PersistedState = {
        ...targetState,
        workspaces: targetState.workspaces.map((ws) =>
          ws.id === primaryWs.id
            ? {
                ...ws,
                accounts: updatedAccounts,
                transactions: [...imported, ...ws.transactions],
              }
            : ws
        ),
      };
      return { nextState, addedCount: imported.length };
    };

    const hydrateCloudUser = async (supaUser: {
      id: string;
      email?: string;
      phone?: string;
      email_confirmed_at?: string;
      phone_confirmed_at?: string;
      user_metadata?: Record<string, unknown>;
    }) => {
      cloudHydratedRef.current = false;
      setCloudSyncState({ status: 'syncing' });
      const fullName =
        (typeof supaUser.user_metadata?.full_name === 'string' && supaUser.user_metadata.full_name.trim()) ||
        (supaUser.email ? supaUser.email.split('@')[0] : 'Người dùng');
      const primaryCurrency =
        (supaUser.user_metadata?.primary_currency as CurrencyCode) || 'VND';
      const rawMetaAvatar =
        typeof supaUser.user_metadata?.avatar_url === 'string' ? supaUser.user_metadata.avatar_url.trim() : '';
      const cloudAccount: AuthAccountRecord = {
        id: supaUser.id,
        name: fullName,
        email: supaUser.email || '',
        passwordHash: '',
        phone:
          supaUser.phone ||
          (typeof supaUser.user_metadata?.phone === 'string' ? supaUser.user_metadata.phone : ''),
        avatarInitials: computeInitials(fullName),
        avatarUrl: rawMetaAvatar && isSafeAvatarUrl(rawMetaAvatar) ? rawMetaAvatar : undefined,
        language:
          supaUser.user_metadata?.preferred_language === 'en' || supaUser.user_metadata?.preferred_language === 'vi'
            ? supaUser.user_metadata.preferred_language
            : undefined,
        timezone:
          typeof supaUser.user_metadata?.timezone === 'string' ? supaUser.user_metadata.timezone : undefined,
        emailVerified: Boolean(supaUser.email_confirmed_at),
        phoneVerified: Boolean(supaUser.phone_confirmed_at),
        termsAcceptedAt:
          typeof supaUser.user_metadata?.terms_accepted_at === 'string'
            ? supaUser.user_metadata.terms_accepted_at
            : undefined,
        termsVersion:
          typeof supaUser.user_metadata?.terms_version === 'string'
            ? supaUser.user_metadata.terms_version
            : undefined,
        plan: 'personal_pro',
        seedTemplate: 'fresh',
      };

      try {
        const [ledgerRes, mfaFactorsRes, cloudAudits, profileRes, rcCount, cloudAnns, relTxRes] =
          await Promise.all([
            fetchCloudLedger(supaUser.id),
            client.auth.mfa.listFactors().catch(() => ({ data: null })),
            fetchCloudAuditLogs(supaUser.id, 20),
            ensureCloudProfile(supaUser.id, supaUser.email || '', fullName),
            fetchCloudRecoveryCodeCount(supaUser.id),
            fetchCloudAnnouncements(15),
            fetchRelationalTransactions(supaUser.id),
          ]);

        if (cancelled) return;

        const hasVerifiedMfa = Boolean(
          mfaFactorsRes.data?.totp?.some((f) => f.status === 'verified')
        );
        const cloudProfile = profileRes.ok ? profileRes.data : null;

        setCloudRecoveryCount(rcCount);
        setAnnouncements(cloudAnns);

        let nextState: PersistedState;
        let canAutoSaveToCloud = false;
        let syncErrorMessage: string | undefined;
        let syncNeedsSchema = false;

        if (ledgerRes.ok && ledgerRes.data && ledgerRes.data.state && typeof ledgerRes.data.state === 'object') {
          // Existing cloud ledger found — hydrate cleanly without overwriting
          const defaultShell = createStateForAccount(cloudAccount, globalPrefs, primaryCurrency);
          const rawState = ledgerRes.data.state as Partial<PersistedState>;
          const safeWorkspaces =
            Array.isArray(rawState.workspaces) && rawState.workspaces.length > 0
              ? rawState.workspaces
              : defaultShell.workspaces;
          const safeActiveWsId = safeWorkspaces.some((w) => w.id === rawState.activeWorkspaceId)
            ? (rawState.activeWorkspaceId as string)
            : safeWorkspaces[0].id;
          nextState = {
            ...defaultShell,
            ...rawState,
            workspaces: safeWorkspaces,
            activeWorkspaceId: safeActiveWsId,
            user: {
              ...defaultShell.user,
              ...(rawState.user || {}),
              email: supaUser.email || rawState.user?.email || '',
              role: cloudProfile?.role || 'user',
            },
            prefs: {
              ...defaultShell.prefs,
              ...(rawState.prefs || {}),
            },
            security: {
              ...defaultShell.security,
              ...(rawState.security || {}),
              mfaEnabled: hasVerifiedMfa,
            },
          };
          lastCloudVersionRef.current = ledgerRes.data.version || 1;
          canAutoSaveToCloud = true;
        } else if (ledgerRes.ok && !ledgerRes.data) {
          // Confirmed brand-new user with NO row in user_ledgers yet — initialize clean empty ledger
          nextState = createStateForAccount(cloudAccount, globalPrefs, primaryCurrency);
          nextState.user.role = cloudProfile?.role || 'user';
          nextState.security.mfaEnabled = hasVerifiedMfa;
          const createRes = await saveCloudLedger(supaUser.id, fullName, cloudAccount.email, nextState);
          if (createRes.ok) {
            canAutoSaveToCloud = true;
            lastCloudVersionRef.current = createRes.version || 1;
          } else {
            // Never enable auto-save blindly if initial write failed
            syncErrorMessage = getFriendlyDatabaseErrorVi(createRes.error || '', createRes.code);
            syncNeedsSchema = isMissingSchemaError(createRes.error || '', createRes.code);
          }
        } else {
          // CRITICAL: fetchCloudLedger FAILED (network / RLS / missing table).
          // DO NOT overwrite cloud DB with a blank ledger!
          nextState = createStateForAccount(cloudAccount, globalPrefs, primaryCurrency);
          nextState.user.role = cloudProfile?.role || 'user';
          nextState.security.mfaEnabled = hasVerifiedMfa;
          canAutoSaveToCloud = false;
          syncErrorMessage = getFriendlyDatabaseErrorVi(ledgerRes.error || '', ledgerRes.code);
          syncNeedsSchema = isMissingSchemaError(ledgerRes.error || '', ledgerRes.code);
        }

        // Report profile or transactions errors transparently if ledger itself succeeded
        if (!syncErrorMessage && !profileRes.ok) {
          syncErrorMessage = `Chưa đọc được bảng profiles: ${getFriendlyDatabaseErrorVi(profileRes.error || '', profileRes.code)}`;
          syncNeedsSchema = isMissingSchemaError(profileRes.error || '', profileRes.code);
        }
        if (!syncErrorMessage && !relTxRes.ok) {
          syncErrorMessage = `Chưa đọc được bảng transactions: ${getFriendlyDatabaseErrorVi(relTxRes.error || '', relTxRes.code)}`;
          syncNeedsSchema = isMissingSchemaError(relTxRes.error || '', relTxRes.code);
        }

        // Merge any rows created directly inside Supabase Table Editor (public.transactions)
        let importedExternalCount = 0;
        if (relTxRes.ok && relTxRes.data.length > 0 && nextState.workspaces.length > 0) {
          const merged = mergeExternalTransactionsWithBalances(nextState, relTxRes.data);
          nextState = merged.nextState;
          importedExternalCount = merged.addedCount;
        }

        if (cloudAudits.length > 0 && nextState.auditLogs.length === 0) {
          nextState.auditLogs = cloudAudits.map((row) => ({
            id: row.id,
            timestamp: row.created_at.slice(0, 16).replace('T', ' '),
            actor: nextState.user.name,
            action: row.action,
            resource: 'Supabase Security',
            workspaceName: nextState.workspaces[0]?.name || 'Cá nhân',
            result: 'success' as const,
            reference: row.id.slice(0, 8),
            details: row.details,
          }));
        }

        const nowStamp = `${getTodayIsoDate()} ${new Date().toTimeString().slice(0, 5)}`;
        const loginRecord = {
          id: `lh-${Date.now()}`,
          timestamp: nowStamp,
          device: detectBrowserDeviceLabel(),
          location: 'Supabase Cloud Session',
          method: hasVerifiedMfa ? 'Mật khẩu + 2FA' : 'Mật khẩu',
          status: 'success' as const,
        };
        nextState.security.loginHistory = [loginRecord, ...(nextState.security.loginHistory || [])].slice(0, 15);

        cloudHydratedRef.current = canAutoSaveToCloud;
        // If no external rows were imported, skip redundant echo write right after hydrating
        skipNextCloudSaveRef.current = canAutoSaveToCloud && importedExternalCount === 0;
        cloudUserIdRef.current = supaUser.id;
        latestCloudMetaRef.current = {
          userId: supaUser.id,
          name: nextState.user.name,
          email: nextState.user.email,
          state: nextState,
        };

        if (syncErrorMessage) {
          setCloudSyncState({
            status: 'error',
            error: syncErrorMessage,
            needsSchemaSetup: syncNeedsSchema,
          });
        } else {
          setCloudSyncState({
            status: 'synced',
            lastSyncedAt: new Date().toTimeString().slice(0, 5),
            error: undefined,
            needsSchemaSetup: false,
          });
        }

        setActiveUserId(supaUser.id);
        setState(nextState);
        setActiveModule('transactions');
        setDateRange(getCurrentYearMonth());
        setNavHistory([]);
        setScreenLocked(false);
        setBootingCloud(false);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Lỗi kết nối Supabase';
        cloudHydratedRef.current = false;
        setCloudSyncState({
          status: 'error',
          error: getFriendlyDatabaseErrorVi(msg),
          needsSchemaSetup: isMissingSchemaError(msg),
        });
        setBootingCloud(false);
      }
    };

    const initSession = async () => {
      try {
        const parsed = parseRecoveryUrlParams(window.location.href);
        if (parsed.errorDescription) {
          setRecoveryError(parsed.errorDescription);
          window.history.replaceState(null, '', window.location.pathname);
          setBootingCloud(false);
          return;
        }

        if (parsed.isRecovery) {
          recoveryIntentRef.current = true;
          if (parsed.tokenHash) {
            const res = await verifyRecoveryTokenHash(parsed.tokenHash);
            if (!res.ok) {
              recoveryIntentRef.current = false;
              setRecoveryError(res.error || 'Liên kết khôi phục đã hết hạn. Hãy dùng tab Mã OTP 6 số.');
              setBootingCloud(false);
              return;
            }
          } else if (parsed.code) {
            const res = await exchangeRecoveryCode(parsed.code);
            if (!res.ok) {
              recoveryIntentRef.current = false;
              setRecoveryError(res.error || 'Liên kết khôi phục không hợp lệ hoặc đã hết hạn.');
              setBootingCloud(false);
              return;
            }
          }
          setRecoveryMode(true);
          setBootingCloud(false);
          return;
        }

        if (parsed.code) {
          const codeRes = await exchangeRecoveryCode(parsed.code);
          window.history.replaceState(null, '', window.location.pathname);
          if (!codeRes.ok) {
            setRecoveryError(
              codeRes.error || 'Liên kết xác thực không hợp lệ hoặc đã mở trên trình duyệt khác.'
            );
            setBootingCloud(false);
            return;
          }
          // PKCE recovery emails may omit type=recovery and trigger PASSWORD_RECOVERY event during exchange
          if (recoveryIntentRef.current) {
            setRecoveryMode(true);
            setBootingCloud(false);
            return;
          }
        }

        const { data } = await client.auth.getSession();
        if (cancelled) return;
        if (recoveryIntentRef.current) {
          setRecoveryMode(true);
          setBootingCloud(false);
          return;
        }
        if (data.session?.user) {
          const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
          if (aal && aal.nextLevel === 'aal2' && aal.currentLevel === 'aal1') {
            setBootingCloud(false);
            return;
          }
          await hydrateCloudUser(data.session.user);
        } else {
          setBootingCloud(false);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Lỗi kết nối phiên đăng nhập';
          setRecoveryError(getFriendlyDatabaseErrorVi(msg));
          setBootingCloud(false);
        }
      }
    };

    void initSession();

    const { data: authSub } = client.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === 'PASSWORD_RECOVERY') {
        recoveryIntentRef.current = true;
        setRecoveryMode(true);
        cloudHydratedRef.current = false;
        cloudUserIdRef.current = null;
        setActiveUserId(null);
        setBootingCloud(false);
        return;
      }
      if (event === 'SIGNED_OUT') {
        recoveryIntentRef.current = false;
        cloudHydratedRef.current = false;
        cloudUserIdRef.current = null;
        latestCloudMetaRef.current = null;
        lastCloudVersionRef.current = 0;
        skipNextCloudSaveRef.current = false;
        setCloudSyncState({ status: 'idle' });
        setActiveUserId(null);
        setScreenLocked(false);
        setBootingCloud(false);
        return;
      }
      if (
        (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'MFA_CHALLENGE_VERIFIED') &&
        session?.user
      ) {
        if (recoveryIntentRef.current) {
          setRecoveryMode(true);
          setBootingCloud(false);
          return;
        }
        void (async () => {
          try {
            const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
            if (aal && aal.nextLevel === 'aal2' && aal.currentLevel === 'aal1') {
              setBootingCloud(false);
              return;
            }
            if (
              !cloudHydratedRef.current ||
              cloudUserIdRef.current !== session.user.id ||
              event === 'MFA_CHALLENGE_VERIFIED'
            ) {
              await hydrateCloudUser(session.user);
            }
          } catch {
            if (!cancelled) setBootingCloud(false);
          }
        })();
      }
    });

    return () => {
      cancelled = true;
      authSub.subscription.unsubscribe();
    };
  }, []);

  // Realtime sync subscription: pulls cross-device ledger updates, Table Editor rows & Admin announcements
  useEffect(() => {
    if (!isSupabaseConfigured || !activeUserId) return;
    const unsubscribe = subscribeToUserCloudChanges(activeUserId, {
      onAnnouncementChange: () => {
        void fetchCloudAnnouncements(15).then((list) => setAnnouncements(list));
      },
      onLedgerChange: (payload) => {
        const incomingVersion = typeof payload?.version === 'number' ? payload.version : 0;
        if (incomingVersion > 0 && incomingVersion <= lastCloudVersionRef.current) {
          return;
        }
        // Only pull when we don't have an unsaved local edit waiting in debounce
        if (cloudSaveTimerRef.current !== null) return;
        void fetchCloudLedger(activeUserId).then((res) => {
          if (!res.ok || !res.data || !res.data.state || typeof res.data.state !== 'object') return;
          if ((res.data.version || 0) <= lastCloudVersionRef.current) return;
          lastCloudVersionRef.current = res.data.version || lastCloudVersionRef.current;
          const remote = res.data.state as Partial<PersistedState>;
          if (!Array.isArray(remote.workspaces) || remote.workspaces.length === 0) return;
          skipNextCloudSaveRef.current = true;
          setState((prev) => ({
            ...prev,
            workspaces: remote.workspaces as WorkspaceData[],
            activeWorkspaceId: remote.workspaces!.some((w) => w.id === prev.activeWorkspaceId)
              ? prev.activeWorkspaceId
              : remote.workspaces![0].id,
          }));
          setCloudSyncState({
            status: 'synced',
            lastSyncedAt: new Date().toTimeString().slice(0, 5),
            error: undefined,
            needsSchemaSetup: false,
          });
        });
      },
      onTransactionChange: () => {
        void fetchRelationalTransactions(activeUserId).then((res) => {
          if (!res.ok || res.data.length === 0) return;
          setState((prev) => {
            const primaryWs = prev.workspaces[0];
            if (!primaryWs) return prev;
            const existingIds = new Set(prev.workspaces.flatMap((w) => w.transactions.map((t) => t.id)));
            const fresh = res.data.filter((r) => !existingIds.has(r.id) && r.status !== 'VOID');
            if (fresh.length === 0) return prev;
            const fallbackAcc = primaryWs.accounts[0]?.id || 'acc-cash';
            const mapped: Transaction[] = fresh.map((r) => ({
              id: r.id,
              date: r.tx_date,
              type: r.type === 'INCOME' ? 'income' : r.type === 'TRANSFER' ? 'transfer' : 'expense',
              amount: Number(r.amount) || 0,
              currency: (r.currency as CurrencyCode) || primaryWs.currency,
              category: r.category || 'Khác',
              description: r.description || 'Đồng bộ từ Supabase',
              counterparty: r.counterparty || 'Supabase DB',
              accountId: fallbackAcc,
              status: 'posted',
              reconciled: true,
              referenceNumber: r.id.slice(0, 12),
              tags: ['supabase'],
            }));
            let updatedAccounts = primaryWs.accounts;
            for (const tx of mapped) {
              updatedAccounts = applyTransactionToAccounts(updatedAccounts, tx);
            }
            skipNextCloudSaveRef.current = true;
            return {
              ...prev,
              workspaces: prev.workspaces.map((ws) =>
                ws.id === primaryWs.id
                  ? {
                      ...ws,
                      accounts: updatedAccounts,
                      transactions: [...mapped, ...ws.transactions],
                    }
                  : ws
              ),
            };
          });
        });
      },
    });
    return unsubscribe;
  }, [activeUserId]);

  // Click-outside & Escape key handler for all header popovers (workspace, notifications, user menu)
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wsDropdownOpen && wsPopoverRef.current && !wsPopoverRef.current.contains(target)) {
        setWsDropdownOpen(false);
      }
      if (notifOpen && notifPopoverRef.current && !notifPopoverRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (userMenuOpen && userPopoverRef.current && !userPopoverRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (headerSearchFocused && headerSearchRef.current && !headerSearchRef.current.contains(target)) {
        setHeaderSearchFocused(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWsDropdownOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
        setHeaderSearchFocused(false);
        headerSearchInputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [wsDropdownOpen, notifOpen, userMenuOpen, headerSearchFocused]);

  // Keyboard shortcuts: Cmd/Ctrl + K focuses inline Header Search, Alt + Left/Right for page history
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (activeUserId) {
          setHeaderSearchFocused(true);
          headerSearchInputRef.current?.focus();
          headerSearchInputRef.current?.select();
        }
      } else if (e.altKey && e.key === 'ArrowLeft' && activeUserId) {
        e.preventDefault();
        window.history.back();
      } else if (e.altKey && e.key === 'ArrowRight' && activeUserId) {
        e.preventDefault();
        window.history.forward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeUserId]);

  // Sync browser Back / Forward buttons (popstate) with active page
  useEffect(() => {
    if (!window.location.hash) {
      window.history.replaceState({ module: activeModule, dateRange }, '', `#/${activeModule}`);
    }
    const onPopState = (e: PopStateEvent) => {
      const st = e.state as { module?: ActiveModule; dateRange?: string } | null;
      const targetMod =
        st?.module && VALID_MODULES.includes(st.module) ? st.module : parseModuleFromHash();
      setActiveModule(targetMod);
      if (st?.dateRange) {
        setDateRange(st.dateRange);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const notify = (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = String(Date.now());
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3800);
  };

  const appendAudit = (action: string, resource: string, details: string, result: 'success' | 'blocked' = 'success') => {
    const nowTime = new Date().toTimeString().slice(0, 8);
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: `${getTodayIsoDate()} ${nowTime}`,
      actor: state.user.name,
      action,
      resource,
      workspaceName: activeWorkspace.name,
      result,
      reference: `REF-${Date.now().toString().slice(-4)}`,
      details,
    };
    setState((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs] }));
    if (isSupabaseConfigured && activeUserId) {
      void insertCloudAuditLog(activeUserId, action, `${resource}: ${details}`);
    }
  };

  const updateActiveWorkspace = (updater: (ws: WorkspaceData) => WorkspaceData) => {
    setState((prev) => ({
      ...prev,
      workspaces: prev.workspaces.map((ws) => (ws.id === activeWorkspace.id ? updater(ws) : ws)),
    }));
  };

  const navigateTo = (nextModule: ActiveModule, nextDateRange?: string) => {
    const resolvedModule: ActiveModule = nextModule === 'budgets' ? 'settings' : nextModule;
    if (nextModule === 'budgets') {
      setPendingSettingsSection('budgets');
    }
    const resolvedRange = nextDateRange ?? dateRange;
    if (resolvedModule === activeModule && resolvedRange === dateRange && nextModule !== 'budgets') return;
    setNavHistory((prev) => [...prev.slice(-24), { module: activeModule, dateRange }]);
    setNavForwardStack([]);
    setRecentModules((prev) => [resolvedModule, ...prev.filter((m) => m !== resolvedModule)].slice(0, 6));
    setActiveModule(resolvedModule);
    if (nextDateRange !== undefined) {
      setDateRange(nextDateRange);
    }
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(0, 0);
    }
    try {
      window.history.pushState(
        { module: resolvedModule, dateRange: resolvedRange },
        '',
        `#/${resolvedModule}`
      );
    } catch {
      // Ignore history API restrictions
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const changeDateRange = (nextRange: string) => {
    if (nextRange === dateRange) return;
    setNavHistory((prev) => [...prev.slice(-24), { module: activeModule, dateRange }]);
    setNavForwardStack([]);
    setDateRange(nextRange);
  };

  const handleGoBack = () => {
    if (navHistory.length === 0) return;
    const last = navHistory[navHistory.length - 1];
    setNavForwardStack((prev) => [...prev.slice(-24), { module: activeModule, dateRange }]);
    setNavHistory((prev) => prev.slice(0, -1));
    setActiveModule(last.module);
    setDateRange(last.dateRange);
    try {
      window.history.replaceState({ module: last.module, dateRange: last.dateRange }, '', `#/${last.module}`);
    } catch {
      // Ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoForward = () => {
    if (navForwardStack.length === 0) return;
    const next = navForwardStack[navForwardStack.length - 1];
    setNavHistory((prev) => [...prev.slice(-24), { module: activeModule, dateRange }]);
    setNavForwardStack((prev) => prev.slice(0, -1));
    setActiveModule(next.module);
    setDateRange(next.dateRange);
    try {
      window.history.replaceState({ module: next.module, dateRange: next.dateRange }, '', `#/${next.module}`);
    } catch {
      // Ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReloadHome = () => {
    try {
      window.history.replaceState({ module: 'transactions', dateRange }, '', '#/transactions');
    } catch {
      // Ignore
    }
    window.location.reload();
  };

  const handleQuickCreateAccount = (rawName: string): string | undefined => {
    const trimmed = rawName.trim();
    if (!trimmed) return undefined;
    const newId = `acc-${Date.now()}`;
    const lower = trimmed.toLowerCase();
    const accType: FinancialAccount['type'] =
      lower.includes('momo') || lower.includes('zalopay') || lower.includes('ví') || lower.includes('ewallet')
        ? 'ewallet'
        : lower.includes('tiền mặt') || lower.includes('cash')
        ? 'cash'
        : lower.includes('tín dụng') || lower.includes('credit')
        ? 'credit_card'
        : 'bank';
    const created: FinancialAccount = {
      id: newId,
      name: trimmed,
      institution: trimmed,
      accountNumberMasked: accType === 'cash' ? 'CASH' : 'NEW',
      type: accType,
      currency: activeWorkspace.currency,
      openingBalance: 0,
      currentBalance: 0,
      availableBalance: 0,
      openedAt: getTodayIsoDate(),
      lastReconciledAt: getTodayIsoDate(),
      status: 'active',
    };
    updateActiveWorkspace((ws) => ({ ...ws, accounts: [...ws.accounts, created] }));
    appendAudit('CREATE_ACCOUNT', created.name, 'Quick-created wallet from transaction modal');
    notify(isVi ? `Đã tạo ví "${created.name}".` : `Created wallet "${created.name}".`);
    return newId;
  };

  // --- Handlers ---
  const openQuickTx = (
    type: 'income' | 'expense' | 'transfer' | 'fx_exchange' | 'loan' = 'expense',
    prefill?: {
      amount?: number;
      category?: string;
      description?: string;
      counterparty?: string;
      loanKind?: LoanFlowKind;
      accountId?: string;
      currency?: CurrencyCode;
    }
  ) => {
    const activeAccs = activeWorkspace.accounts.filter((a) => a.status === 'active');
    const defaultCurr = prefill?.currency || activeWorkspace.currency;
    const targetCurr: CurrencyCode = defaultCurr === 'VND' ? 'USD' : 'VND';
    const todayIso = getTodayIsoDate();
    const defaultDate =
      dateRange.length === 7
        ? dateRange === todayIso.slice(0, 7)
          ? todayIso
          : `${dateRange}-01`
        : todayIso;
    const nextLoanKind: LoanFlowKind = prefill?.loanKind || 'lend';
    const loanOpt = LOAN_FLOW_OPTIONS.find((o) => o.id === nextLoanKind) || LOAN_FLOW_OPTIONS[0];
    setQLoanKind(nextLoanKind);
    setQAmount(
      prefill?.amount && prefill.amount > 0
        ? formatNumericInput(String(Math.round(prefill.amount)))
        : ''
    );
    setQDate(defaultDate);
    setQCurrency(defaultCurr);
    setQTargetCurrency(targetCurr);
    setQFxRate(String(getExchangeRate(defaultCurr, targetCurr)));
    setQDesc(prefill?.description || '');
    setQCounterparty(prefill?.counterparty || '');
    setQCategory(
      prefill?.category ||
        (type === 'income'
          ? 'Lương chính thức'
          : type === 'transfer'
          ? 'Chuyển khoản nội bộ'
          : type === 'fx_exchange'
          ? 'Đổi tiền tệ (FX)'
          : type === 'loan'
          ? loanOpt.category
          : 'Ăn uống & Thực phẩm')
    );
    const chosenAccId =
      prefill?.accountId && activeWorkspace.accounts.some((a) => a.id === prefill.accountId)
        ? prefill.accountId
        : activeAccs[0]?.id || '';
    setQSourceId(chosenAccId);
    setQDestId(type === 'income' ? chosenAccId : activeAccs[1]?.id || chosenAccId);
    setQQuickWalletOpen(false);
    setQQuickWalletName('');
    setQError('');
    setQFeedback(null);
    setQuickTxModal({ open: true, type });
  };

  const handleRecordDiscrepancyTx = (item: AccountDiscrepancy) => {
    const absDiff = Math.abs(Math.round(item.diff));
    if (absDiff <= 0) return;
    const isSurplus = item.diff > 0;
    openQuickTx(isSurplus ? 'income' : 'expense', {
      amount: absDiff,
      accountId: item.accountId,
      currency: item.currency,
      category: isSurplus ? 'Thu nhập khác' : 'Chi phí khác',
      description: isVi
        ? `Bù chênh lệch số dư ví ${item.accountName}`
        : `Balance adjustment for ${item.accountName}`,
    });
  };

  const handleReconcileOpeningBalance = (accountId: string, newOpeningBalance: number) => {
    const rounded = Math.round(newOpeningBalance);
    updateActiveWorkspace((ws) => ({
      ...ws,
      accounts: ws.accounts.map((a) =>
        a.id === accountId
          ? {
              ...a,
              openingBalance: rounded,
              lastReconciledAt: getTodayIsoDate(),
            }
          : a
      ),
    }));
    appendAudit('RECONCILE_OPENING_BALANCE', accountId, `Updated opening balance to ${rounded}`);
    notify(
      isVi
        ? 'Đã cập nhật số dư ban đầu khớp với lịch sử sổ sách.'
        : 'Updated opening balance to match ledger.'
    );
  };

  const handleToggleCompletedCategory = (monthKey: string, category: string) => {
    const todayIso = getTodayIsoDate();
    const key = category.trim().toLowerCase();
    if (!key) return;
    updateActiveWorkspace((ws) => {
      const existingAll = ws.completedBudgetCategoriesByMonth || {};
      const existingMonth = { ...(existingAll[monthKey] || {}) };
      if (existingMonth[key]) {
        delete existingMonth[key];
      } else {
        existingMonth[key] = todayIso;
      }
      return {
        ...ws,
        completedBudgetCategoriesByMonth: {
          ...existingAll,
          [monthKey]: existingMonth,
        },
      };
    });
  };

  const handleAddTransaction = (tx: Omit<Transaction, 'id'>) => {
    const newTx: Transaction = { ...tx, id: `tx-${Date.now()}` };
    const shouldPostImpact = newTx.status === 'posted' || newTx.status === 'approved';
    updateActiveWorkspace((ws) => {
      const nextAccounts = shouldPostImpact ? applyTransactionToAccounts(ws.accounts, newTx) : ws.accounts;
      const nextBudgets =
        shouldPostImpact && newTx.type === 'expense'
          ? ws.budgets.map((b) =>
              b.category === newTx.category ? { ...b, spentAmount: b.spentAmount + newTx.amount } : b
            )
          : ws.budgets;
      const autoJe = shouldPostImpact ? createJournalEntryFromTransaction(newTx, ws) : null;
      return {
        ...ws,
        accounts: nextAccounts,
        budgets: nextBudgets,
        transactions: [newTx, ...ws.transactions],
        journalEntries: autoJe ? [autoJe, ...ws.journalEntries] : ws.journalEntries,
      };
    });
    appendAudit(
      shouldPostImpact ? 'CREATE_TRANSACTION' : 'SAVE_TRANSACTION_DRAFT',
      newTx.referenceNumber,
      `${newTx.type}: ${newTx.description} (${formatCurrency(newTx.amount, newTx.currency)})`
    );
    notify(
      shouldPostImpact
        ? isVi
          ? 'Đã ghi nhận giao dịch, cập nhật số dư và sinh bút toán kế toán.'
          : 'Transaction posted, balances updated, and journal entry created.'
        : isVi
        ? 'Đã lưu giao dịch dưới dạng bản nháp.'
        : 'Transaction saved as draft.'
    );
  };

  const handleBulkImportCsv = async (
    parsed: SmartCsvParseResult
  ): Promise<{
    importedCount: number;
    duplicateCount: number;
    createdWalletsCount: number;
    syncedToCloud: boolean;
    syncedTxCount?: number;
    totalTxCount?: number;
    syncError?: string;
  }> => {
    const targetWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId) || state.workspaces[0];
    if (!targetWs || parsed.rows.length === 0) {
      return {
        importedCount: 0,
        duplicateCount: 0,
        createdWalletsCount: 0,
        syncedToCloud: false,
      };
    }

    const existingIds = new Set(targetWs.transactions.map((t) => t.id));
    const freshRows = parsed.rows.filter((row) => !existingIds.has(row.id));
    const duplicateCount = parsed.rows.length - freshRows.length;

    if (freshRows.length === 0) {
      // Even if all rows already exist on screen, make sure Supabase has them if connected!
      if (isSupabaseConfigured && activeUserId) {
        const pushRes = await persistCloudSnapshot(activeUserId, state);
        if (!pushRes.ok) {
          notify(
            isVi
              ? `Dữ liệu đã có trên màn hình nhưng đẩy lên Supabase lỗi: ${pushRes.error}`
              : `Rows already exist locally, but Supabase sync failed: ${pushRes.error}`,
            'error'
          );
          return {
            importedCount: 0,
            duplicateCount,
            createdWalletsCount: 0,
            syncedToCloud: false,
            syncedTxCount: pushRes.syncedTxCount,
            totalTxCount: pushRes.totalTxCount,
            syncError: pushRes.error,
          };
        }
        cloudHydratedRef.current = true;
        notify(
          isVi
            ? `Đã đồng bộ lại ${(pushRes.syncedTxCount ?? 0).toLocaleString('vi-VN')} giao dịch lên Supabase!`
            : `Re-synced ${pushRes.syncedTxCount ?? 0} transactions to Supabase!`,
          'success'
        );
        return {
          importedCount: 0,
          duplicateCount,
          createdWalletsCount: 0,
          syncedToCloud: true,
          syncedTxCount: pushRes.syncedTxCount,
          totalTxCount: pushRes.totalTxCount,
        };
      }
      notify(
        isVi
          ? `Tất cả ${parsed.rows.length} giao dịch đã tồn tại (bỏ qua trùng lặp).`
          : `All ${parsed.rows.length} transactions already exist (duplicates skipped).`,
        'info'
      );
      return {
        importedCount: 0,
        duplicateCount,
        createdWalletsCount: 0,
        syncedToCloud: false,
      };
    }

    const walletNames = parsed.wallets.map((w) => w.name);
    const {
      nextAccounts: resolvedAccounts,
      createdAccounts,
      walletToAccountId,
    } = resolveOrCreateAccountsForWallets(targetWs.accounts, walletNames, targetWs.currency);

    const fallbackAccountId = resolvedAccounts[0]?.id;
    const newTxs: Transaction[] = freshRows.map((row) => {
      const matchedAccId =
        (row.walletName ? walletToAccountId.get(row.walletName) : undefined) || fallbackAccountId;
      return {
        id: row.id,
        date: row.date,
        type: row.type,
        amount: row.amount,
        currency: row.currency,
        sourceAccountId:
          row.type === 'expense' || row.type === 'transfer' || row.type === 'adjustment'
            ? matchedAccId
            : undefined,
        destinationAccountId:
          row.type === 'income' || row.type === 'refund' ? matchedAccId : undefined,
        category: row.category,
        description: row.description,
        counterparty: row.counterparty,
        referenceNumber: row.referenceNumber,
        status: row.status,
        tags: row.tags,
      };
    });

    // Apply all balance updates and generate balanced journal entries in ONE batched pass
    let updatedAccounts = resolvedAccounts;
    const budgetDeltaByCat = new Map<string, number>();
    const newJournals: JournalEntry[] = [];
    const wsForJe: WorkspaceData = { ...targetWs, accounts: updatedAccounts };

    for (const tx of newTxs) {
      updatedAccounts = applyTransactionToAccounts(updatedAccounts, tx);
      if (tx.type === 'expense' && !tx.tags.includes('internal-transfer-pair')) {
        budgetDeltaByCat.set(tx.category, (budgetDeltaByCat.get(tx.category) ?? 0) + tx.amount);
      }
      const je = createJournalEntryFromTransaction(tx, wsForJe);
      if (je) newJournals.push(je);
    }

    const updatedBudgets =
      budgetDeltaByCat.size > 0
        ? targetWs.budgets.map((b) => {
            const delta = budgetDeltaByCat.get(b.category) ?? 0;
            return delta > 0 ? { ...b, spentAmount: b.spentAmount + delta } : b;
          })
        : targetWs.budgets;

    const updatedWorkspaces = state.workspaces.map((ws) =>
      ws.id === targetWs.id
        ? {
            ...ws,
            accounts: updatedAccounts,
            budgets: updatedBudgets,
            transactions: [...newTxs, ...ws.transactions].sort((a, b) => b.date.localeCompare(a.date)),
            journalEntries: [...newJournals, ...ws.journalEntries],
          }
        : ws
    );

    const nextState: PersistedState = {
      ...state,
      workspaces: updatedWorkspaces,
      auditLogs: [
        {
          id: `aud-csv-${Date.now()}`,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
          actor: state.user.name,
          action: 'BULK_IMPORT_CSV',
          resource: `${freshRows.length} giao dịch`,
          workspaceName: targetWs.name,
          result: 'success' as const,
          reference: `CSV-${Date.now().toString().slice(-6)}`,
          details: `Nhập ${freshRows.length} giao dịch (bỏ qua ${duplicateCount} trùng), tạo ${createdAccounts.length} ví mới.`,
        },
        ...state.auditLogs,
      ].slice(0, 200),
    };

    // Push immediately in Cloud mode (NEVER silently fall back to local-only when Supabase is configured!)
    if (isSupabaseConfigured && activeUserId) {
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      skipNextCloudSaveRef.current = true;
      setState(nextState);

      if (!cloudHydratedRef.current) {
        const reason =
          cloudSyncState.error ||
          (isVi
            ? 'Kết nối Supabase chưa sẵn sàng (chưa tải xong sổ gốc). Hãy chạy lại supabase/schema.sql v2.2 rồi bấm "Đẩy toàn bộ lên Supabase".'
            : 'Supabase is not hydrated yet. Re-run supabase/schema.sql and retry pushing.');
        notify(
          isVi
            ? `Đã hiển thị ${freshRows.length.toLocaleString('vi-VN')} dòng trên app, NHƯNG CHƯA LƯU ĐƯỢC lên Supabase: ${reason}`
            : `Displayed ${freshRows.length} rows locally, NOT saved to Supabase: ${reason}`,
          'error'
        );
        return {
          importedCount: freshRows.length,
          duplicateCount,
          createdWalletsCount: createdAccounts.length,
          syncedToCloud: false,
          syncedTxCount: 0,
          totalTxCount: nextState.workspaces.reduce((s, w) => s + w.transactions.length, 0),
          syncError: reason,
        };
      }

      const pushRes = await persistCloudSnapshot(activeUserId, nextState);
      if (!pushRes.ok) {
        notify(
          isVi
            ? `Đã nhập ${freshRows.length.toLocaleString('vi-VN')} dòng trên app nhưng đồng bộ Supabase lỗi: ${pushRes.error}`
            : `Imported ${freshRows.length} rows locally, cloud sync failed: ${pushRes.error}`,
          'error'
        );
        return {
          importedCount: freshRows.length,
          duplicateCount,
          createdWalletsCount: createdAccounts.length,
          syncedToCloud: false,
          syncedTxCount: pushRes.syncedTxCount,
          totalTxCount: pushRes.totalTxCount,
          syncError: pushRes.error,
        };
      }
      notify(
        isVi
          ? `Đã nhập ${freshRows.length.toLocaleString('vi-VN')} giao dịch, tạo ${createdAccounts.length} ví và ghi ${(pushRes.syncedTxCount ?? freshRows.length).toLocaleString('vi-VN')} dòng vào Supabase!`
          : `Imported ${freshRows.length} transactions, created ${createdAccounts.length} wallets, and synced to Supabase!`,
        'success'
      );
      return {
        importedCount: freshRows.length,
        duplicateCount,
        createdWalletsCount: createdAccounts.length,
        syncedToCloud: true,
        syncedTxCount: pushRes.syncedTxCount,
        totalTxCount: pushRes.totalTxCount,
      };
    }

    setState(nextState);
    notify(
      isVi
        ? `Đã nhập ${freshRows.length.toLocaleString('vi-VN')} giao dịch vào trình duyệt (chưa kết nối Supabase nên chưa ghi lên Database).`
        : `Imported ${freshRows.length} transactions locally (Supabase not connected).`,
      'info'
    );
    return {
      importedCount: freshRows.length,
      duplicateCount,
      createdWalletsCount: createdAccounts.length,
      syncedToCloud: false,
    };
  };

  const handleForcePushAllToSupabase = async (): Promise<{
    ok: boolean;
    syncedTxCount?: number;
    totalTxCount?: number;
    error?: string;
  }> => {
    if (!isSupabaseConfigured || !activeUserId) {
      const msg = isVi
        ? supabaseConfigStatus.messageVi
        : supabaseConfigStatus.messageEn;
      notify(msg, 'error');
      return { ok: false, error: msg };
    }
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    const pushRes = await persistCloudSnapshot(activeUserId, state);
    if (!pushRes.ok) {
      notify(
        isVi
          ? `Chưa đẩy được lên Supabase: ${pushRes.error}`
          : `Push to Supabase failed: ${pushRes.error}`,
        'error'
      );
      return {
        ok: false,
        syncedTxCount: pushRes.syncedTxCount,
        totalTxCount: pushRes.totalTxCount,
        error: pushRes.error,
      };
    }
    cloudHydratedRef.current = true;
    notify(
      isVi
        ? `Đã đẩy thành công ${(pushRes.syncedTxCount ?? 0).toLocaleString('vi-VN')} giao dịch lên Supabase (user_ledgers & transactions)!`
        : `Successfully pushed ${pushRes.syncedTxCount ?? 0} transactions to Supabase!`,
      'success'
    );
    return {
      ok: true,
      syncedTxCount: pushRes.syncedTxCount,
      totalTxCount: pushRes.totalTxCount,
    };
  };

  const handleUpdateTransaction = (updatedTx: Transaction) => {
    const prev = activeWorkspace.transactions.find((t) => t.id === updatedTx.id);
    if (!prev) return;
    // Preserve deterministic link tags so editing a posted transaction never breaks bidirectional sync
    const preservedLinkTags = (prev.tags || []).filter(
      (tag) =>
        tag.startsWith('savings-id:') ||
        tag.startsWith('savings-event:') ||
        tag.startsWith('loan-id:') ||
        tag.startsWith('investment-id:') ||
        tag === 'linked-savings' ||
        tag === 'savings-interest' ||
        tag === 'loan-payment' ||
        tag === 'investment' ||
        tag === 'lend' ||
        tag === 'borrow' ||
        tag === 'collect_lend' ||
        tag === 'repay_borrow'
    );
    const mergedTags = Array.from(new Set([...(updatedTx.tags || []), ...preservedLinkTags]));
    const normalizedUpdatedTx: Transaction = { ...updatedTx, tags: mergedTags };

    const wasPosted = prev.status === 'posted' || prev.status === 'approved';
    const willBePosted = normalizedUpdatedTx.status === 'posted' || normalizedUpdatedTx.status === 'approved';

    updateActiveWorkspace((ws) => {
      let nextAccounts = wasPosted ? reverseTransactionFromAccounts(ws.accounts, prev) : ws.accounts;
      nextAccounts = willBePosted ? applyTransactionToAccounts(nextAccounts, normalizedUpdatedTx) : nextAccounts;

      let nextBudgets = ws.budgets;
      if (wasPosted && prev.type === 'expense') {
        nextBudgets = nextBudgets.map((b) =>
          b.category === prev.category ? { ...b, spentAmount: Math.max(0, b.spentAmount - prev.amount) } : b
        );
      }
      if (willBePosted && normalizedUpdatedTx.type === 'expense') {
        nextBudgets = nextBudgets.map((b) =>
          b.category === normalizedUpdatedTx.category
            ? { ...b, spentAmount: b.spentAmount + normalizedUpdatedTx.amount }
            : b
        );
      }

      const oldJeIds = new Set<string>([`je-tx-${prev.id}`]);
      if (prev.journalEntryId) oldJeIds.add(prev.journalEntryId);
      const remainingJes = ws.journalEntries.filter((je) => !oldJeIds.has(je.id));
      const autoJe = willBePosted ? createJournalEntryFromTransaction(normalizedUpdatedTx, ws) : null;

      return {
        ...ws,
        accounts: nextAccounts,
        budgets: nextBudgets,
        transactions: ws.transactions.map((t) => (t.id === normalizedUpdatedTx.id ? normalizedUpdatedTx : t)),
        journalEntries: autoJe ? [autoJe, ...remainingJes] : remainingJes,
      };
    });
    appendAudit(
      'UPDATE_TRANSACTION',
      normalizedUpdatedTx.referenceNumber,
      `Updated transaction (${prev.status} -> ${normalizedUpdatedTx.status})`
    );
    notify(
      willBePosted && !wasPosted
        ? isVi
          ? 'Đã ghi sổ giao dịch và sinh bút toán kế toán.'
          : 'Transaction posted.'
        : isVi
        ? 'Đã cập nhật giao dịch và đồng bộ lại số dư ví.'
        : 'Transaction updated and balances recalculated.'
    );
  };

  const handleApproveOrRejectTransaction = (txId: string, decision: 'posted' | 'rejected') => {
    const target = activeWorkspace.transactions.find((t) => t.id === txId);
    if (!target || (target.status !== 'pending' && target.status !== 'draft')) return;
    const updatedTx: Transaction = { ...target, status: decision };
    updateActiveWorkspace((ws) => {
      if (decision === 'rejected') {
        return {
          ...ws,
          transactions: ws.transactions.map((t) => (t.id === txId ? updatedTx : t)),
        };
      }
      const nextAccounts = applyTransactionToAccounts(ws.accounts, updatedTx);
      const nextBudgets =
        updatedTx.type === 'expense'
          ? ws.budgets.map((b) =>
              b.category === updatedTx.category ? { ...b, spentAmount: b.spentAmount + updatedTx.amount } : b
            )
          : ws.budgets;
      const autoJe = createJournalEntryFromTransaction(updatedTx, ws);
      return {
        ...ws,
        accounts: nextAccounts,
        budgets: nextBudgets,
        transactions: ws.transactions.map((t) => (t.id === txId ? updatedTx : t)),
        journalEntries: autoJe ? [autoJe, ...ws.journalEntries] : ws.journalEntries,
      };
    });
    appendAudit(
      decision === 'posted' ? 'APPROVE_POST_TRANSACTION' : 'REJECT_TRANSACTION',
      target.referenceNumber,
      `${decision}: ${target.description}`
    );
    notify(
      decision === 'posted'
        ? isVi
          ? 'Đã phê duyệt và ghi sổ giao dịch.'
          : 'Transaction approved and posted.'
        : isVi
        ? 'Đã từ chối giao dịch chờ duyệt.'
        : 'Transaction rejected.'
    );
  };

  const handleQuickTxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQError('');
    setQFeedback(null);
    const amt = parseNumericInput(qAmount);
    if (!amt || amt <= 0) {
      const msg = isVi ? 'Không thể ghi sổ: số tiền phải lớn hơn 0.' : 'Cannot save: amount must be positive.';
      setQError(isVi ? 'Số tiền phải > 0.' : 'Amount must be positive.');
      setQFeedback({ tone: 'error', message: msg });
      return;
    }

    const todayIso = getTodayIsoDate();
    const txDate = /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : todayIso;
    const wsCurr = activeWorkspace.currency;

    if (quickTxModal.type === 'fx_exchange') {
      if (qSourceId === qDestId && qCurrency === qTargetCurrency) {
        const msg = isVi
          ? 'Hãy chọn hai loại tiền tệ hoặc tài khoản khác nhau để quy đổi.'
          : 'Choose different currencies or accounts for FX conversion.';
        setQError(msg);
        setQFeedback({ tone: 'error', message: msg });
        return;
      }
      const parsedQFx = parseNumericInput(qFxRate);
      const rate = parsedQFx > 0 ? parsedQFx : getExchangeRate(qCurrency, qTargetCurrency);
      const destAmt = convertCurrency(amt, qCurrency, qTargetCurrency, rate);
      const wsAmount = qCurrency === wsCurr ? amt : convertCurrency(amt, qCurrency, wsCurr);

      handleAddTransaction({
        date: txDate,
        type: 'transfer',
        amount: wsAmount,
        currency: wsCurr,
        originalAmount: amt,
        originalCurrency: qCurrency,
        exchangeRate: rate,
        targetCurrency: qTargetCurrency,
        convertedAmount: destAmt,
        sourceAccountId: qSourceId,
        destinationAccountId: qDestId,
        category: qCategory.trim() || 'Đổi tiền tệ (FX)',
        description:
          qDesc.trim() ||
          `${isVi ? 'Đổi tiền' : 'FX'} ${formatCurrency(amt, qCurrency)} → ${formatCurrency(destAmt, qTargetCurrency)}`,
        counterparty: qCounterparty.trim() || (isVi ? 'Quy đổi ngoại tệ' : 'FX Desk'),
        referenceNumber: `FX-${Date.now().toString().slice(-5)}`,
        status: 'posted',
        tags: ['transfer', 'fx-exchange'],
      });
      setQAmount('');
      setQDesc('');
      setQCounterparty('');
      setQFeedback({
        tone: 'success',
        message: isVi
          ? `Đã ghi sổ đổi tiền ${formatCurrency(amt, qCurrency, state.prefs.numberFormat)} → ${formatCurrency(destAmt, qTargetCurrency, state.prefs.numberFormat)}. Bạn có thể tiếp tục ghi giao dịch khác.`
          : `Posted FX ${formatCurrency(amt, qCurrency, state.prefs.numberFormat)} → ${formatCurrency(destAmt, qTargetCurrency, state.prefs.numberFormat)}.`,
      });
      return;
    }

    if (quickTxModal.type === 'loan') {
      const opt = LOAN_FLOW_OPTIONS.find((o) => o.id === qLoanKind) || LOAN_FLOW_OPTIONS[0];
      const isOutflow = opt.txType === 'expense';
      const isForeignLoan = qCurrency !== wsCurr;
      const parsedLoanFx = parseNumericInput(qFxRate);
      const loanRate = isForeignLoan ? (parsedLoanFx > 0 ? parsedLoanFx : getExchangeRate(qCurrency, wsCurr)) : 1;
      const loanLedgerAmount = isForeignLoan ? convertCurrency(amt, qCurrency, wsCurr, loanRate) : amt;

      handleAddTransaction({
        date: txDate,
        type: opt.txType,
        amount: loanLedgerAmount,
        currency: wsCurr,
        originalAmount: isForeignLoan ? amt : undefined,
        originalCurrency: isForeignLoan ? qCurrency : undefined,
        exchangeRate: isForeignLoan ? loanRate : undefined,
        sourceAccountId: isOutflow ? qSourceId : undefined,
        destinationAccountId: !isOutflow ? qDestId : undefined,
        category: opt.category,
        description: qDesc.trim() || `${isVi ? opt.labelVi : opt.labelEn}${qCounterparty.trim() ? ` · ${qCounterparty.trim()}` : ''}`,
        counterparty: qCounterparty.trim() || (isVi ? 'Cá nhân' : 'Counterparty'),
        referenceNumber: `LN-${Date.now().toString().slice(-5)}`,
        status: 'posted',
        tags: isForeignLoan ? [opt.txType, LOAN_FLOW_TAG, opt.id, 'multi-currency'] : [opt.txType, LOAN_FLOW_TAG, opt.id],
      });
      setQAmount('');
      setQDesc('');
      setQCounterparty('');
      setQFeedback({
        tone: 'success',
        message: isVi
          ? `Đã ghi sổ ${opt.category}: ${formatCurrency(amt, qCurrency, state.prefs.numberFormat)} (${txDate}). Bạn có thể tiếp tục ghi giao dịch tiếp theo.`
          : `Posted ${opt.category}: ${formatCurrency(amt, qCurrency, state.prefs.numberFormat)} (${txDate}).`,
      });
      return;
    }

    if (quickTxModal.type === 'transfer' && qSourceId === qDestId) {
      const msg = isVi ? 'Tài khoản nguồn và đích phải khác nhau.' : 'Source and destination must differ.';
      setQError(msg);
      setQFeedback({ tone: 'error', message: msg });
      return;
    }

    const isForeign = qCurrency !== wsCurr;
    const parsedQFx2 = parseNumericInput(qFxRate);
    const rate = isForeign ? (parsedQFx2 > 0 ? parsedQFx2 : getExchangeRate(qCurrency, wsCurr)) : 1;
    const ledgerAmount = isForeign ? convertCurrency(amt, qCurrency, wsCurr, rate) : amt;

    handleAddTransaction({
      date: txDate,
      type: quickTxModal.type,
      amount: ledgerAmount,
      currency: wsCurr,
      originalAmount: isForeign ? amt : undefined,
      originalCurrency: isForeign ? qCurrency : undefined,
      exchangeRate: isForeign ? rate : undefined,
      sourceAccountId: quickTxModal.type === 'expense' || quickTxModal.type === 'transfer' ? qSourceId : undefined,
      destinationAccountId: quickTxModal.type === 'income' || quickTxModal.type === 'transfer' ? qDestId : undefined,
      category: qCategory,
      description: qDesc.trim() || qCategory,
      counterparty: qCounterparty.trim() || (quickTxModal.type === 'transfer' ? 'Nội bộ' : 'Cá nhân'),
      referenceNumber: `TX-${Date.now().toString().slice(-5)}`,
      status: 'posted',
      tags: isForeign ? [quickTxModal.type, 'multi-currency'] : [quickTxModal.type],
    });
    setQAmount('');
    setQDesc('');
    setQCounterparty('');
    setQFeedback({
      tone: 'success',
      message: isVi
        ? `Đã ghi sổ ${qCategory}: ${formatCurrency(amt, qCurrency, state.prefs.numberFormat)} (${txDate}). Bạn có thể tiếp tục ghi giao dịch tiếp theo.`
        : `Posted ${qCategory}: ${formatCurrency(amt, qCurrency, state.prefs.numberFormat)} (${txDate}).`,
    });
  };

  const handleReverseTransaction = (txId: string) => {
    const target = activeWorkspace.transactions.find((t) => t.id === txId);
    if (!target || target.status !== 'posted') return;

    const todayIso = getTodayIsoDate();
    const reversalType: TransactionType = 'reversal';
    const reversalTx: Transaction = {
      id: `tx-rev-${Date.now()}`,
      date: todayIso,
      type: reversalType,
      amount: target.amount,
      currency: target.currency,
      originalAmount: target.originalAmount,
      originalCurrency: target.originalCurrency,
      exchangeRate: target.exchangeRate,
      targetCurrency: target.targetCurrency,
      convertedAmount: target.convertedAmount,
      sourceAccountId: target.destinationAccountId,
      destinationAccountId: target.sourceAccountId,
      category: target.category,
      description: `Đảo giao dịch ${target.referenceNumber}: ${target.description}`,
      counterparty: target.counterparty,
      referenceNumber: `REV-${target.referenceNumber}`,
      status: 'posted',
      tags: ['reversal'],
    };

    // Invert financial impact back onto accounts (preserving multi-currency / FX amounts)
    const reverseImpact: Parameters<typeof applyTransactionToAccounts>[1] =
      target.type === 'income' || target.type === 'refund'
        ? {
            type: 'expense',
            amount: target.amount,
            currency: target.currency,
            originalAmount: target.originalAmount,
            originalCurrency: target.originalCurrency,
            sourceAccountId: target.destinationAccountId,
          }
        : target.type === 'expense'
        ? {
            type: 'income',
            amount: target.amount,
            currency: target.currency,
            originalAmount: target.originalAmount,
            originalCurrency: target.originalCurrency,
            destinationAccountId: target.sourceAccountId,
          }
        : {
            type: 'transfer',
            amount: target.amount,
            currency: target.currency,
            originalAmount: target.convertedAmount ?? target.originalAmount,
            originalCurrency: target.targetCurrency ?? target.originalCurrency,
            convertedAmount: target.originalAmount ?? target.amount,
            targetCurrency: target.originalCurrency ?? target.currency,
            sourceAccountId: target.destinationAccountId,
            destinationAccountId: target.sourceAccountId,
          };

    updateActiveWorkspace((ws) => {
      const matchedJe = ws.journalEntries.find(
        (j) => j.status === 'posted' && j.reference === target.referenceNumber
      );
      let nextJournalEntries = ws.journalEntries;
      if (matchedJe) {
        const openPeriod = ws.periods.find((p) => p.status === 'open') || ws.periods[0];
        const { updatedOriginal, reversalEntry } = createReversalJournalEntry(
          matchedJe,
          todayIso,
          openPeriod?.id || matchedJe.periodId,
          `REV-${matchedJe.entryNumber}`
        );
        nextJournalEntries = [
          reversalEntry,
          ...ws.journalEntries.map((j) => (j.id === matchedJe.id ? updatedOriginal : j)),
        ];
      }
      const nextBudgets =
        target.type === 'expense'
          ? ws.budgets.map((b) =>
              b.category === target.category
                ? { ...b, spentAmount: Math.max(0, b.spentAmount - target.amount) }
                : b
            )
          : ws.budgets;
      return {
        ...ws,
        accounts: applyTransactionToAccounts(ws.accounts, reverseImpact),
        budgets: nextBudgets,
        transactions: [
          reversalTx,
          ...ws.transactions.map((x) => (x.id === txId ? { ...x, status: 'reversed' as const, reversedById: reversalTx.id } : x)),
        ],
        journalEntries: nextJournalEntries,
      };
    });
    appendAudit('REVERSE_TRANSACTION', target.referenceNumber, `Đảo giao dịch ${target.referenceNumber}`);
    notify(isVi ? 'Đã tạo giao dịch đảo và hoàn tác số dư tài khoản.' : 'Reversal created and balances adjusted.');
  };

  const handleDeleteTransactions = async (
    txIds: string[]
  ): Promise<{ ok: boolean; deletedCount: number; syncedToCloud: boolean; error?: string }> => {
    const idSet = new Set(txIds.filter(Boolean));
    if (idSet.size === 0) return { ok: true, deletedCount: 0, syncedToCloud: false };

    const targetWs = activeWorkspace;
    const toDelete = targetWs.transactions.filter((t) => idSet.has(t.id));
    if (toDelete.length === 0) return { ok: true, deletedCount: 0, syncedToCloud: false };

    let nextAccounts = targetWs.accounts;
    const budgetDecrementByCat = new Map<string, number>();
    const linkedJeIds = new Set<string>();

    const savingsIdsToDelete = new Set<string>();
    const savingsTopupsToRevert = new Map<string, { amount: number; txIds: Set<string>; eventKeys: Set<string> }>();
    const savingsSettlesToRevert = new Set<string>();
    const loanIdsToDelete = new Set<string>();
    const loanPaymentsToRevert = new Map<string, number>();

    for (const tx of toDelete) {
      nextAccounts = reverseTransactionFromAccounts(nextAccounts, tx);
      linkedJeIds.add(`je-tx-${tx.id}`);
      if (tx.journalEntryId) linkedJeIds.add(tx.journalEntryId);
      if ((tx.status === 'posted' || tx.status === 'approved') && isCountableExpense(tx)) {
        budgetDecrementByCat.set(
          tx.category,
          (budgetDecrementByCat.get(tx.category) ?? 0) + tx.amount
        );
      }

      const savId = extractLinkedSavingsId(tx);
      const savEvent = extractLinkedSavingsEvent(tx);
      if (savId) {
        if (!savEvent || savEvent === 'open') {
          savingsIdsToDelete.add(savId);
        } else if (savEvent === 'topup' || savEvent.startsWith('topup:')) {
          const entry = savingsTopupsToRevert.get(savId) || {
            amount: 0,
            txIds: new Set<string>(),
            eventKeys: new Set<string>(),
          };
          entry.amount += tx.amount;
          entry.txIds.add(tx.id);
          entry.eventKeys.add(savEvent);
          savingsTopupsToRevert.set(savId, entry);
        } else if (savEvent === 'settle') {
          savingsSettlesToRevert.add(savId);
        }
      }

      const lnId = extractLinkedLoanId(tx);
      if (lnId) {
        if ((tx.tags || []).includes('loan-payment')) {
          loanPaymentsToRevert.set(lnId, (loanPaymentsToRevert.get(lnId) ?? 0) + tx.amount);
        } else {
          loanIdsToDelete.add(lnId);
        }
      }
    }

    const nextBudgets =
      budgetDecrementByCat.size > 0
        ? targetWs.budgets.map((b) => {
            const dec = budgetDecrementByCat.get(b.category) ?? 0;
            return dec > 0 ? { ...b, spentAmount: Math.max(0, b.spentAmount - dec) } : b;
          })
        : targetWs.budgets;

    const nextSavingsDeposits = (targetWs.savingsDeposits ?? [])
      .filter((d) => !savingsIdsToDelete.has(d.id) && !(d.linkedTxId && idSet.has(d.linkedTxId)))
      .map((d) => {
        let updated = d;
        const topupInfo = savingsTopupsToRevert.get(d.id);
        const removedHistory = (d.history || []).filter(
          (ev) => ev.type === 'topup' && ev.linkedTxId && idSet.has(ev.linkedTxId)
        );
        if (topupInfo || removedHistory.length > 0) {
          const revertAmt =
            topupInfo && removedHistory.length === 0
              ? topupInfo.amount
              : removedHistory.reduce((s, ev) => s + ev.amount, 0);
          updated = {
            ...updated,
            principal: Math.max(0, updated.principal - revertAmt),
            history: (updated.history || []).filter(
              (ev) => !(ev.type === 'topup' && ev.linkedTxId && idSet.has(ev.linkedTxId))
            ),
          };
        }
        if (savingsSettlesToRevert.has(d.id)) {
          updated = {
            ...updated,
            status: 'active',
            settledAt: undefined,
            settledInterest: undefined,
            history: (updated.history || []).filter((ev) => ev.type !== 'settle'),
          };
        }
        return updated;
      });

    const nextLoans = (targetWs.loans ?? [])
      .filter((l) => !loanIdsToDelete.has(l.id) && !(l.linkedTxId && idSet.has(l.linkedTxId)))
      .map((l) => {
        const payBack = loanPaymentsToRevert.get(l.id);
        if (!payBack) return l;
        return {
          ...l,
          monthsPaid: Math.max(0, l.monthsPaid - 1),
          principalRemaining: Math.min(l.principalOriginal, l.principalRemaining + payBack),
        };
      });

    const nextState: PersistedState = {
      ...state,
      workspaces: state.workspaces.map((ws) =>
        ws.id === targetWs.id
          ? {
              ...ws,
              accounts: nextAccounts,
              budgets: nextBudgets,
              savingsDeposits: nextSavingsDeposits,
              loans: nextLoans,
              transactions: ws.transactions.filter((t) => !idSet.has(t.id)),
              journalEntries: ws.journalEntries.filter((je) => !linkedJeIds.has(je.id)),
            }
          : ws
      ),
      auditLogs: [
        {
          id: `aud-del-${Date.now()}`,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
          actor: state.user.name,
          action: 'DELETE_TRANSACTIONS',
          resource: `${toDelete.length} giao dịch`,
          workspaceName: targetWs.name,
          result: 'success' as const,
          reference: `DEL-${Date.now().toString().slice(-6)}`,
          details: `Xóa ${toDelete.length} giao dịch và hoàn tác số dư tài khoản liên quan.`,
        },
        ...state.auditLogs,
      ].slice(0, 200),
    };

    if (isSupabaseConfigured && activeUserId) {
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      skipNextCloudSaveRef.current = true;
      setState(nextState);
      setCloudSyncState((prev) => ({ ...prev, status: 'syncing', error: undefined }));

      const [ledgerRes, delRes] = await Promise.all([
        saveCloudLedger(activeUserId, nextState.user.name, nextState.user.email, nextState),
        deleteRelationalTransactions(activeUserId, Array.from(idSet)),
      ]);

      if (ledgerRes.ok && typeof ledgerRes.version === 'number') {
        lastCloudVersionRef.current = Math.max(lastCloudVersionRef.current, ledgerRes.version);
      }

      if (!ledgerRes.ok || !delRes.ok) {
        const msg = [
          !ledgerRes.ok ? `user_ledgers: ${getFriendlyDatabaseErrorVi(ledgerRes.error || '', ledgerRes.code)}` : '',
          !delRes.ok ? `transactions: ${getFriendlyDatabaseErrorVi(delRes.error || '', delRes.code)}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        setCloudSyncState({
          status: 'error',
          error: msg,
          needsSchemaSetup:
            isMissingSchemaError(ledgerRes.error || '', ledgerRes.code) ||
            isMissingSchemaError(delRes.error || '', delRes.code),
        });
        notify(
          isVi
            ? `Đã xóa ${toDelete.length.toLocaleString('vi-VN')} dòng trên app nhưng chưa xóa xong trên Supabase: ${msg}`
            : `Deleted locally, Supabase sync failed: ${msg}`,
          'error'
        );
        return { ok: false, deletedCount: toDelete.length, syncedToCloud: false, error: msg };
      }

      setCloudSyncState({
        status: 'synced',
        lastSyncedAt: new Date().toTimeString().slice(0, 5),
        error: undefined,
        needsSchemaSetup: false,
      });
      notify(
        isVi
          ? `Đã xóa ${toDelete.length.toLocaleString('vi-VN')} giao dịch trên app và đồng bộ xóa ngay trên Supabase.`
          : `Deleted ${toDelete.length} transactions locally and on Supabase.`
      );
      return { ok: true, deletedCount: toDelete.length, syncedToCloud: true };
    }

    setState(nextState);
    notify(
      isVi
        ? `Đã xóa ${toDelete.length.toLocaleString('vi-VN')} giao dịch và cập nhật lại số dư ví.`
        : `Deleted ${toDelete.length} transactions and updated account balances.`
    );
    return { ok: true, deletedCount: toDelete.length, syncedToCloud: false };
  };

  const handleDeleteAllTransactions = async (): Promise<{
    ok: boolean;
    deletedCount: number;
    syncedToCloud: boolean;
    error?: string;
  }> => {
    const targetWs = activeWorkspace;
    const deletedIds = targetWs.transactions.map((t) => t.id);
    const deletedCount = deletedIds.length;
    const hasSingleWorkspace = state.workspaces.length === 1;

    const deletedIdSet = new Set(deletedIds);
    const linkedSavIds = new Set<string>();
    const linkedLnIds = new Set<string>();
    for (const tx of targetWs.transactions) {
      const sId = extractLinkedSavingsId(tx);
      if (sId) linkedSavIds.add(sId);
      const lId = extractLinkedLoanId(tx);
      if (lId) linkedLnIds.add(lId);
    }

    const nextState: PersistedState = {
      ...state,
      workspaces: state.workspaces.map((ws) =>
        ws.id === targetWs.id
          ? {
              ...ws,
              accounts: ws.accounts.map((a) => ({
                ...a,
                currentBalance: a.openingBalance,
                availableBalance: a.openingBalance,
              })),
              budgets: ws.budgets.map((b) => ({ ...b, spentAmount: 0 })),
              savingsDeposits: (ws.savingsDeposits ?? []).filter(
                (d) => !linkedSavIds.has(d.id) && !(d.linkedTxId && deletedIdSet.has(d.linkedTxId))
              ),
              loans: (ws.loans ?? []).filter(
                (l) => !linkedLnIds.has(l.id) && !(l.linkedTxId && deletedIdSet.has(l.linkedTxId))
              ),
              transactions: [],
              journalEntries: ws.journalEntries.filter((je) => !je.id.startsWith('je-tx-')),
            }
          : ws
      ),
      auditLogs: [
        {
          id: `aud-delall-${Date.now()}`,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
          actor: state.user.name,
          action: 'CLEAR_TRANSACTIONS',
          resource: `${deletedCount} giao dịch`,
          workspaceName: targetWs.name,
          result: 'warning' as const,
          reference: `CLR-${Date.now().toString().slice(-6)}`,
          details: 'Xóa toàn bộ giao dịch trong không gian hiện tại và đưa số dư ví về số dư đầu kỳ.',
        },
        ...state.auditLogs,
      ].slice(0, 200),
    };

    if (isSupabaseConfigured && activeUserId) {
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
      skipNextCloudSaveRef.current = true;
      setState(nextState);
      setCloudSyncState((prev) => ({ ...prev, status: 'syncing', error: undefined }));

      const [ledgerRes, delRes] = await Promise.all([
        saveCloudLedger(activeUserId, nextState.user.name, nextState.user.email, nextState),
        hasSingleWorkspace
          ? deleteAllRelationalTransactions(activeUserId)
          : deleteRelationalTransactions(activeUserId, deletedIds),
      ]);

      if (ledgerRes.ok && typeof ledgerRes.version === 'number') {
        lastCloudVersionRef.current = Math.max(lastCloudVersionRef.current, ledgerRes.version);
      }

      if (!ledgerRes.ok || !delRes.ok) {
        const msg = [
          !ledgerRes.ok ? `user_ledgers: ${getFriendlyDatabaseErrorVi(ledgerRes.error || '', ledgerRes.code)}` : '',
          !delRes.ok ? `transactions: ${getFriendlyDatabaseErrorVi(delRes.error || '', delRes.code)}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        setCloudSyncState({ status: 'error', error: msg });
        notify(
          isVi
            ? `Đã xóa sạch trên app nhưng chưa xóa hết trên Supabase: ${msg}`
            : `Cleared locally, Supabase error: ${msg}`,
          'error'
        );
        return { ok: false, deletedCount, syncedToCloud: false, error: msg };
      }

      setCloudSyncState({
        status: 'synced',
        lastSyncedAt: new Date().toTimeString().slice(0, 5),
        error: undefined,
        needsSchemaSetup: false,
      });
      notify(
        isVi
          ? `Đã xóa toàn bộ giao dịch (${deletedCount.toLocaleString('vi-VN')} dòng) trên cả app và Supabase.`
          : `Cleared ${deletedCount} transactions locally and on Supabase.`
      );
      return { ok: true, deletedCount, syncedToCloud: true };
    }

    setState(nextState);
    notify(
      isVi
        ? `Đã xóa toàn bộ ${deletedCount.toLocaleString('vi-VN')} giao dịch và đưa số dư ví về đầu kỳ.`
        : `Cleared ${deletedCount} transactions and reset balances to opening values.`
    );
    return { ok: true, deletedCount, syncedToCloud: false };
  };

  const handleMakeLoanPayment = (loanId: string) => {
    const loan = activeWorkspace.loans.find((l) => l.id === loanId);
    if (!loan || loan.principalRemaining <= 0) return;
    const isLend = loan.direction === 'lend';
    const monthlyRate = (loan.annualInterestRate || 0) / 100 / 12;
    const interestPortion = Math.round(loan.principalRemaining * monthlyRate);
    const remainingTerms = Math.max(1, loan.termMonths - loan.monthsPaid);
    const principalPortion =
      remainingTerms <= 1
        ? loan.principalRemaining
        : Math.min(
            loan.principalRemaining,
            Math.max(Math.round(loan.monthlyPayment - interestPortion), Math.round(loan.principalOriginal / Math.max(1, loan.termMonths)))
          );

    const todayIso = getTodayIsoDate();
    const paymentTxId = loan.linkedAccountId ? `tx-lnpay-${Date.now()}` : undefined;
    const paymentTx: Transaction | null = loan.linkedAccountId
      ? {
          id: paymentTxId!,
          date: todayIso,
          type: 'transfer',
          amount: principalPortion,
          currency: activeWorkspace.currency,
          sourceAccountId: isLend ? undefined : loan.linkedAccountId,
          destinationAccountId: isLend ? loan.linkedAccountId : undefined,
          category: isLend ? 'Thu hồi cho vay' : 'Trả nợ vay',
          description: isLend
            ? isVi
              ? `Thu 1 kỳ cho vay: ${loan.name}`
              : `Loan collection: ${loan.name}`
            : isVi
            ? `Trả 1 kỳ khoản vay: ${loan.name}`
            : `Loan payment: ${loan.name}`,
          counterparty: loan.lender,
          referenceNumber: `LNP-${Date.now().toString().slice(-5)}`,
          status: 'posted',
          tags: ['transfer', 'loan-payment', isLend ? 'collect_lend' : 'repay_borrow', loanIdTag(loanId)],
        }
      : null;

    updateActiveWorkspace((ws) => ({
      ...ws,
      accounts: paymentTx ? applyTransactionToAccounts(ws.accounts, paymentTx) : ws.accounts,
      transactions: paymentTx ? [paymentTx, ...ws.transactions] : ws.transactions,
      loans: ws.loans.map((l) =>
        l.id === loanId
          ? {
              ...l,
              monthsPaid: Math.min(l.termMonths, l.monthsPaid + 1),
              principalRemaining: Math.max(0, l.principalRemaining - principalPortion),
              nextDueDate:
                l.principalRemaining - principalPortion <= 0
                  ? l.nextDueDate
                  : addMonthsToIsoDate(l.nextDueDate, 1),
            }
          : l
      ),
    }));
    notify(
      isLend
        ? isVi
          ? `Đã ghi nhận thu 1 kỳ cho khoản cho vay "${loan.name}".`
          : `Recorded 1 collection for "${loan.name}".`
        : isVi
        ? `Đã ghi nhận thanh toán 1 kỳ cho khoản vay "${loan.name}".`
        : `Recorded 1 payment for "${loan.name}".`
    );
  };

  const handleDeleteLoan = (loanId: string) => {
    const loan = activeWorkspace.loans.find((l) => l.id === loanId);
    updateActiveWorkspace((ws) => {
      const linkedTxs = ws.transactions.filter(
        (tx) => extractLinkedLoanId(tx) === loanId || (loan?.linkedTxId && tx.id === loan.linkedTxId)
      );
      const linkedTxIds = new Set(linkedTxs.map((tx) => tx.id));
      const linkedJeIds = new Set<string>();
      let nextAccounts = ws.accounts;
      for (const tx of linkedTxs) {
        nextAccounts = reverseTransactionFromAccounts(nextAccounts, tx);
        linkedJeIds.add(`je-tx-${tx.id}`);
        if (tx.journalEntryId) linkedJeIds.add(tx.journalEntryId);
      }
      return {
        ...ws,
        accounts: nextAccounts,
        loans: ws.loans.filter((l) => l.id !== loanId),
        transactions: ws.transactions.filter((tx) => !linkedTxIds.has(tx.id)),
        journalEntries: ws.journalEntries.filter((je) => !linkedJeIds.has(je.id)),
      };
    });
    if (loan) {
      notify(
        isVi
          ? `Đã xóa "${loan.name}" và đồng bộ lại sổ Thu & Chi.`
          : `Deleted "${loan.name}" and synced ledger.`
      );
    }
  };

  const handleCreateJournalEntry = (
    entry: Omit<JournalEntry, 'id'>,
    postImmediately: boolean
  ): { ok: boolean; error?: string } => {
    const newEntry: JournalEntry = { ...entry, id: `je-${Date.now()}`, status: 'draft' };
    const period = activeWorkspace.periods.find((p) => p.id === entry.periodId);

    if (postImmediately) {
      try {
        const posted = postJournalEntry(newEntry, period);
        updateActiveWorkspace((ws) => ({
          ...ws,
          journalEntries: [posted, ...ws.journalEntries],
        }));
        appendAudit('POST_JOURNAL_ENTRY', posted.entryNumber, posted.description);
        notify(isVi ? `Đã ghi sổ bút toán ${posted.entryNumber}.` : `Posted journal entry ${posted.entryNumber}.`);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Validation failed';
        appendAudit('POST_JOURNAL_BLOCKED', newEntry.entryNumber, msg, 'blocked');
        return { ok: false, error: msg };
      }
    }

    updateActiveWorkspace((ws) => ({
      ...ws,
      journalEntries: [newEntry, ...ws.journalEntries],
    }));
    notify(isVi ? 'Đã lưu bút toán nháp.' : 'Draft journal entry saved.');
    return { ok: true };
  };

  const handleUpdateDraftJournalEntry = (
    updated: JournalEntry,
    postImmediately: boolean
  ): { ok: boolean; error?: string } => {
    const period = activeWorkspace.periods.find((p) => p.id === updated.periodId);
    const draftVersion: JournalEntry = { ...updated, status: 'draft' };

    if (postImmediately) {
      try {
        const posted = postJournalEntry(draftVersion, period);
        updateActiveWorkspace((ws) => ({
          ...ws,
          journalEntries: ws.journalEntries.map((j) => (j.id === updated.id ? posted : j)),
        }));
        appendAudit('POST_JOURNAL_ENTRY', posted.entryNumber, posted.description);
        notify(isVi ? `Đã cập nhật & ghi sổ ${posted.entryNumber}.` : `Updated & posted ${posted.entryNumber}.`);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Validation failed';
        appendAudit('POST_JOURNAL_BLOCKED', updated.entryNumber, msg, 'blocked');
        return { ok: false, error: msg };
      }
    }

    updateActiveWorkspace((ws) => ({
      ...ws,
      journalEntries: ws.journalEntries.map((j) => (j.id === updated.id ? draftVersion : j)),
    }));
    notify(isVi ? 'Đã cập nhật bút toán nháp.' : 'Draft journal entry updated.');
    return { ok: true };
  };

  const handlePostDraftEntry = (entryId: string): { ok: boolean; error?: string } => {
    const target = activeWorkspace.journalEntries.find((j) => j.id === entryId);
    if (!target) return { ok: false, error: 'Entry not found' };
    const period = activeWorkspace.periods.find((p) => p.id === target.periodId);

    try {
      const posted = postJournalEntry(target, period);
      updateActiveWorkspace((ws) => ({
        ...ws,
        journalEntries: ws.journalEntries.map((j) => (j.id === entryId ? posted : j)),
      }));
      appendAudit('POST_JOURNAL_ENTRY', posted.entryNumber, posted.description);
      notify(isVi ? `Đã ghi sổ ${posted.entryNumber}.` : `Posted ${posted.entryNumber}.`);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cannot post';
      notify(msg, 'error');
      return { ok: false, error: msg };
    }
  };

  const handleReverseJournal = (entryId: string) => {
    const original = activeWorkspace.journalEntries.find((j) => j.id === entryId);
    if (!original) return;
    const openPeriod = activeWorkspace.periods.find((p) => p.status === 'open') || activeWorkspace.periods[0];
    const { updatedOriginal, reversalEntry } = createReversalJournalEntry(
      original,
      getTodayIsoDate(),
      openPeriod.id,
      `REV-${original.entryNumber}`
    );
    updateActiveWorkspace((ws) => ({
      ...ws,
      journalEntries: [
        reversalEntry,
        ...ws.journalEntries.map((j) => (j.id === entryId ? updatedOriginal : j)),
      ],
    }));
    appendAudit('REVERSE_JOURNAL_ENTRY', original.entryNumber, `Created reversal ${reversalEntry.entryNumber}`);
    notify(isVi ? `Đã tạo bút toán đảo ${reversalEntry.entryNumber}.` : `Created reversal ${reversalEntry.entryNumber}.`);
  };

  const handleDeleteJournalEntry = (entryId: string) => {
    const target = activeWorkspace.journalEntries.find((j) => j.id === entryId);
    if (!target) return;
    updateActiveWorkspace((ws) => ({
      ...ws,
      journalEntries: ws.journalEntries.filter((j) => j.id !== entryId),
    }));
    appendAudit('DELETE_JOURNAL_ENTRY', target.entryNumber, `Deleted journal entry: ${target.description}`);
    notify(isVi ? `Đã xóa bút toán ${target.entryNumber}.` : `Deleted journal entry ${target.entryNumber}.`);
  };

  const handleExportCsv = (filename: string, rows: string[][]) => {
    const csv = formatCsvWithBom(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    notify(isVi ? `Đã tải xuống ${filename}` : `Exported ${filename}`);
  };

  const handleDownloadDataset = (kind: 'transactions' | 'multi_year' | 'all_json', scopeRange?: string) => {
    const safeSlug = activeWorkspace.name.replace(/[^\w\-]+/g, '-').replace(/^-|-$/g, '') || 'Quan-ly-tai-chinh';
    if (kind === 'transactions') {
      handleExportCsv(
        `${safeSlug}-Thu-Chi-${scopeRange || dateRange}.csv`,
        buildTransactionsCsvRows(activeWorkspace, scopeRange || dateRange)
      );
      return;
    }
    if (kind === 'multi_year') {
      handleExportCsv(
        `${safeSlug}-So-Sanh-Cac-Nam.csv`,
        buildMultiYearCsvRows(activeWorkspace)
      );
      return;
    }
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug}-Backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(isVi ? 'Đã tải xuống toàn bộ dữ liệu JSON.' : 'Full JSON archive downloaded.');
  };

  const loginToAccount = (account: AuthAccountRecord) => {
    const loaded = loadUserState(account, globalPrefs);
    const nowStamp = `${getTodayIsoDate()} ${new Date().toTimeString().slice(0, 5)}`;
    const updatedLoginHistory = [
      {
        id: `lh-${Date.now()}`,
        timestamp: nowStamp,
        device: detectBrowserDeviceLabel(),
        location: 'Phiên làm việc cục bộ',
        method: 'Mật khẩu',
        status: 'success' as const,
      },
      ...(loaded.security.loginHistory || []),
    ].slice(0, 15);
    setActiveUserId(account.id);
    setState({
      ...loaded,
      security: {
        ...loaded.security,
        loginHistory: updatedLoginHistory,
      },
    });
    setActiveModule('transactions');
    setDateRange(getCurrentYearMonth());
    setNavHistory([]);
    setScreenLocked(false);
    setWsDropdownOpen(false);
    setNotifOpen(false);
    setUserMenuOpen(false);
  };

  useEffect(() => {
    return () => {
      if (loginTimerRef.current !== null) {
        window.clearTimeout(loginTimerRef.current);
      }
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
    };
  }, []);

  const cancelPendingLogin = () => {
    if (loginTimerRef.current !== null) {
      window.clearTimeout(loginTimerRef.current);
      loginTimerRef.current = null;
    }
    setPendingLogin(null);
  };

  const beginAccountLoading = (account: AuthAccountRecord) => {
    if (loginTimerRef.current !== null) {
      window.clearTimeout(loginTimerRef.current);
    }
    setPendingLogin({ kind: 'existing', account });
    loginTimerRef.current = window.setTimeout(() => {
      loginTimerRef.current = null;
      setPendingLogin(null);
      loginToAccount(account);
      notify(globalPrefs.language === 'vi' ? `Xin chào, ${account.name}` : `Welcome back, ${account.name}`);
    }, 650);
  };

  const handleSignIn = async (identifier: string, password: string) => {
    const isViMode = globalPrefs.language === 'vi';
    const parsedId = parseAuthIdentifier(identifier);
    if (!parsedId.valid || !parsedId.kind) {
      return {
        ok: false,
        error: (isViMode ? parsedId.errorVi : parsedId.errorEn) || (isViMode ? 'Thông tin đăng nhập không hợp lệ.' : 'Invalid login identifier.'),
      };
    }
    const normalized = parsedId.normalized;
    const remainingMs = getLoginLockRemainingMs(failedLoginsRef.current, normalized);
    if (remainingMs > 0) {
      const lockSeconds = Math.ceil(remainingMs / 1000);
      return {
        ok: false,
        lockSeconds,
        error: isViMode
          ? `Tài khoản tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau ${lockSeconds} giây.`
          : `Too many failed attempts. Please wait ${lockSeconds}s.`,
      };
    }

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalized,
          password,
        });
        if (error) {
          const translated = classifyAndTranslateAuthError(error.message, isViMode);
          if (translated.kind === 'unconfirmed') {
            return {
              ok: false,
              needsVerification: true,
              otpDestination: normalized,
            };
          }
          if (translated.shouldCountFailure) {
            const { nextMap, lockMs } = recordFailedLogin(failedLoginsRef.current, normalized);
            failedLoginsRef.current = nextMap;
            saveFailedLogins(nextMap);
            if (lockMs > 0) {
              const sec = Math.ceil(lockMs / 1000);
              return {
                ok: false,
                lockSeconds: sec,
                error: isViMode
                  ? `Nhập sai quá 5 lần. Tạm khóa bảo mật ${sec} giây.`
                  : `Too many attempts. Locked for ${sec}s.`,
              };
            }
          }
          return { ok: false, error: translated.text };
        }

        failedLoginsRef.current = clearFailedLogins(failedLoginsRef.current, normalized);
        saveFailedLogins(failedLoginsRef.current);

        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal && aal.nextLevel === 'aal2' && aal.currentLevel === 'aal1') {
          const { data: factors } = await supabase.auth.mfa.listFactors();
          const totpFactor = factors?.totp?.find((f) => f.status === 'verified');
          if (totpFactor) {
            return { ok: false, mfaRequired: { factorId: totpFactor.id } };
          }
        }

        if (data.user) {
          void insertCloudAuditLog(
            data.user.id,
            'SIGN_IN_SUCCESS',
            `Signed in from ${detectBrowserDeviceLabel()}`
          );
        }
        return { ok: true };
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Failed to fetch';
        const translated = classifyAndTranslateAuthError(rawMsg, isViMode);
        return { ok: false, error: translated.text };
      }
    }

    // Local PBKDF2 fallback mode (match normalized email)
    const matched = accounts.find(
      (a) => Boolean(a.email) && normalizeEmail(a.email) === normalized
    );
    const validPwd = matched ? await verifyPasswordHash(password, matched.passwordHash) : false;
    if (!matched || !validPwd) {
      const { nextMap, lockMs } = recordFailedLogin(failedLoginsRef.current, normalized);
      failedLoginsRef.current = nextMap;
      saveFailedLogins(nextMap);
      if (lockMs > 0) {
        const sec = Math.ceil(lockMs / 1000);
        return {
          ok: false,
          lockSeconds: sec,
          error: isViMode
            ? `Nhập sai quá 5 lần. Tạm khóa bảo mật ${sec} giây.`
            : `Too many attempts. Locked for ${sec}s.`,
        };
      }
      return {
        ok: false,
        error: isViMode ? 'Email hoặc mật khẩu không đúng.' : 'Invalid email or password.',
      };
    }

    failedLoginsRef.current = clearFailedLogins(failedLoginsRef.current, normalized);
    saveFailedLogins(failedLoginsRef.current);
    beginAccountLoading(matched);
    return { ok: true };
  };

  const handleVerifyMfaSignIn = async (factorId: string, code: string) => {
    const isViMode = globalPrefs.language === 'vi';
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) {
      return {
        ok: false,
        error: isViMode ? 'Mã xác thực 2 lớp không đúng hoặc đã hết hạn.' : 'Invalid or expired 2FA code.',
      };
    }
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await insertCloudAuditLog(data.user.id, 'MFA_VERIFIED_LOGIN', `Verified 2FA from ${detectBrowserDeviceLabel()}`);
    }
    return { ok: true };
  };

  const handleSignUp = async (payload: RegistrationPayload) => {
    const isViMode = globalPrefs.language === 'vi';
    const check = validateRegistrationInput(payload, isViMode);
    if (!check.valid || !check.identifierKind) {
      return {
        ok: false,
        fieldErrors: check.fieldErrors,
        error: check.firstError || (isViMode ? 'Vui lòng kiểm tra lại thông tin đăng ký.' : 'Invalid registration data.'),
      };
    }

    const chosenCurrency = (payload.currency || 'VND') as CurrencyCode;
    const acceptedAt = new Date().toISOString();
    const safeAvatar = check.sanitizedAvatarUrl && isSafeAvatarUrl(check.sanitizedAvatarUrl)
      ? check.sanitizedAvatarUrl
      : '';

    if (isSupabaseConfigured && supabase) {
      try {
        const metadata = {
          full_name: check.sanitizedDisplayName,
          primary_currency: chosenCurrency,
          avatar_url: safeAvatar,
          preferred_language: payload.language,
          timezone: payload.timezone,
          terms_accepted_at: acceptedAt,
          terms_version: TERMS_VERSION,
        };
        const { data, error } = await supabase.auth.signUp({
          email: check.normalizedIdentifier,
          password: payload.password,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
            data: metadata,
          },
        });
        if (error) {
          const translated = classifyAndTranslateAuthError(error.message, isViMode);
          return { ok: false, error: translated.text };
        }

        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            ok: false,
            error: isViMode
              ? 'Email này đã có tài khoản. Vui lòng chuyển sang tab Đăng nhập.'
              : 'This email is already registered. Please sign in instead.',
          };
        }

        if (data.user && !data.session) {
          return {
            ok: true,
            needsOtpVerification: true,
            needsEmailConfirmation: true,
            otpDestination: check.normalizedIdentifier,
            otpExpiresInSeconds: 300,
          };
        }

        if (data.user && data.session) {
          void insertCloudAuditLog(
            data.user.id,
            'ACCOUNT_CREATED',
            `Created account on ${detectBrowserDeviceLabel()}`
          );
        }
        return { ok: true };
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Failed to fetch';
        const translated = classifyAndTranslateAuthError(rawMsg, isViMode);
        return { ok: false, error: translated.text };
      }
    }

    // Local PBKDF2 fallback mode with mandatory 6-digit Email OTP verification step
    const alreadyExists = accounts.some(
      (a) => Boolean(a.email) && normalizeEmail(a.email) === check.normalizedIdentifier
    );
    if (alreadyExists) {
      return {
        ok: false,
        error: isViMode
          ? 'Email này đã được đăng ký.'
          : 'This email is already registered.',
      };
    }

    const passwordHash = await hashPassword(payload.password);
    const otp = generateNumericOtp(6);
    const codeHash = await hashPassword(otp);

    const accountDraft: AuthAccountRecord = {
      id: `user-${Date.now()}`,
      name: check.sanitizedDisplayName,
      email: check.normalizedIdentifier,
      phone: '',
      passwordHash,
      avatarInitials: computeInitials(check.sanitizedDisplayName),
      avatarUrl: safeAvatar || undefined,
      language: payload.language,
      timezone: payload.timezone,
      emailVerified: false,
      phoneVerified: false,
      termsAcceptedAt: acceptedAt,
      termsVersion: TERMS_VERSION,
      plan: 'personal_pro',
      role: accounts.length === 0 ? 'admin' : 'user',
      seedTemplate: 'fresh',
    };

    pendingSignupOtpRef.current = {
      identifier: check.normalizedIdentifier,
      kind: 'email',
      codeHash,
      expiresAt: Date.now() + 5 * 60 * 1000,
      attempts: 0,
      resendAvailableAt: Date.now() + 60 * 1000,
      accountDraft,
      currency: chosenCurrency,
    };

    return {
      ok: true,
      needsOtpVerification: true,
      otpDestination: check.normalizedIdentifier,
      otpPreviewCode: otp,
      otpExpiresInSeconds: 300,
    };
  };

  const handleVerifySignupOtp = async (identifier: string, code: string) => {
    const isViMode = globalPrefs.language === 'vi';
    const parsedId = parseAuthIdentifier(identifier);
    if (!parsedId.valid || !parsedId.kind) {
      return { ok: false, error: isViMode ? 'Định danh không hợp lệ.' : 'Invalid identifier.' };
    }
    const cleanCode = code.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      return { ok: false, error: isViMode ? 'Vui lòng nhập đủ 6 chữ số OTP.' : 'Enter 6-digit OTP code.' };
    }

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.verifyOtp({
        email: parsedId.normalized,
        token: cleanCode,
        type: 'signup' as const,
      });
      if (error) {
        return {
          ok: false,
          error: isViMode ? 'Mã OTP không đúng hoặc đã hết hạn.' : 'Invalid or expired OTP code.',
        };
      }
      return { ok: true };
    }

    const pending = pendingSignupOtpRef.current;
    if (!pending || pending.identifier !== parsedId.normalized) {
      return {
        ok: false,
        error: isViMode ? 'Phiên xác thực đã hết hạn. Vui lòng đăng ký lại.' : 'Verification session expired.',
      };
    }
    if (Date.now() > pending.expiresAt) {
      return {
        ok: false,
        error: isViMode ? 'Mã OTP đã hết hạn. Hãy bấm gửi lại mã mới.' : 'OTP expired. Please resend.',
      };
    }
    if (pending.attempts >= 5) {
      return {
        ok: false,
        error: isViMode ? 'Bạn đã nhập sai quá 5 lần. Hãy gửi lại mã OTP mới.' : 'Too many wrong attempts. Resend OTP.',
      };
    }
    const matched = await verifyPasswordHash(cleanCode, pending.codeHash);
    if (!matched) {
      pending.attempts += 1;
      const left = Math.max(0, 5 - pending.attempts);
      return {
        ok: false,
        error: isViMode
          ? `Mã OTP không chính xác. Còn ${left} lần thử.`
          : `Incorrect OTP code. ${left} attempts remaining.`,
      };
    }

    const verifiedAccount: AuthAccountRecord = {
      ...pending.accountDraft,
      emailVerified: true,
      phoneVerified: false,
    };
    const chosenCurrency = pending.currency;
    pendingSignupOtpRef.current = null;

    setAccounts((prev) => [...prev, verifiedAccount]);
    const freshState = createStateForAccount(verifiedAccount, globalPrefs, chosenCurrency);
    freshState.user.role = verifiedAccount.role;
    setActiveUserId(verifiedAccount.id);
    setState(freshState);
    setActiveModule('transactions');
    setDateRange(getCurrentYearMonth());
    setNavHistory([]);
    setScreenLocked(false);
    setPendingLogin(null);
    notify(
      isViMode
        ? `Xác thực thành công! Chào mừng ${verifiedAccount.name}.`
        : `Verified! Welcome, ${verifiedAccount.name}.`
    );
    return { ok: true };
  };

  const handleResendSignupOtp = async (identifier: string) => {
    const isViMode = globalPrefs.language === 'vi';
    const parsedId = parseAuthIdentifier(identifier);
    if (!parsedId.valid || !parsedId.kind) {
      return { ok: false, error: isViMode ? 'Định danh không hợp lệ.' : 'Invalid identifier.' };
    }

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.resend({
        type: 'signup' as const,
        email: parsedId.normalized,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true, otpExpiresInSeconds: 300 };
    }

    const pending = pendingSignupOtpRef.current;
    if (!pending || pending.identifier !== parsedId.normalized) {
      return { ok: false, error: isViMode ? 'Không tìm thấy yêu cầu đăng ký.' : 'Signup request not found.' };
    }
    if (Date.now() < pending.resendAvailableAt) {
      const waitSec = Math.ceil((pending.resendAvailableAt - Date.now()) / 1000);
      return {
        ok: false,
        error: isViMode ? `Vui lòng đợi ${waitSec} giây trước khi gửi lại mã.` : `Wait ${waitSec}s before resending.`,
      };
    }
    const newOtp = generateNumericOtp(6);
    pending.codeHash = await hashPassword(newOtp);
    pending.expiresAt = Date.now() + 5 * 60 * 1000;
    pending.attempts = 0;
    pending.resendAvailableAt = Date.now() + 60 * 1000;
    return { ok: true, otpPreviewCode: newOtp, otpExpiresInSeconds: 300 };
  };

  const handleResendConfirmation = async (email: string) => {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalizeEmail(email),
      options: { emailRedirectTo: getAuthRedirectUrl() },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const handleRequestPasswordReset = async (email: string) => {
    const isViMode = globalPrefs.language === 'vi';
    if (!isSupabaseConfigured || !supabase) {
      return {
        ok: false,
        error: isViMode
          ? 'Chế độ trình duyệt không gửi email. Hãy chọn tab mã khôi phục dự phòng (8 ký tự).'
          : 'Local mode uses backup recovery codes.',
      };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
      redirectTo: getAuthRedirectUrl(),
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const handleVerifyRecoveryOtp = async (email: string, token: string) => {
    const isViMode = globalPrefs.language === 'vi';
    recoveryIntentRef.current = true;
    const res = await verifyRecoveryOtp(email, token);
    if (!res.ok) {
      recoveryIntentRef.current = false;
      return {
        ok: false,
        error: res.error || (isViMode ? 'Mã OTP không đúng hoặc đã hết hạn.' : 'Invalid or expired OTP.'),
      };
    }
    setRecoveryMode(true);
    setRecoveryError('');
    return { ok: true };
  };

  const handleRecoverWithBackupCode = async (
    email: string,
    backupCode: string,
    newPassword: string
  ) => {
    const isViMode = globalPrefs.language === 'vi';
    const normalized = normalizeEmail(email);
    const targetAcc = accounts.find((a) => normalizeEmail(a.email) === normalized);
    if (!targetAcc) {
      return {
        ok: false,
        error: isViMode
          ? 'Không tìm thấy tài khoản với email này trên trình duyệt.'
          : 'Account not found on this browser.',
      };
    }
    const storedHashes = targetAcc.recoveryCodeHashes || [];
    if (storedHashes.length === 0) {
      return {
        ok: false,
        error: isViMode
          ? 'Tài khoản này chưa tạo mã khôi phục dự phòng trong mục Bảo mật.'
          : 'No backup recovery codes configured for this account.',
      };
    }
    const check = await verifyAndConsumeRecoveryCode(backupCode, storedHashes);
    if (!check.matched) {
      return {
        ok: false,
        error: isViMode
          ? 'Mã khôi phục dự phòng không chính xác hoặc đã được sử dụng.'
          : 'Invalid or already-used recovery code.',
      };
    }
    const newHash = await hashPassword(newPassword);
    const updatedAcc: AuthAccountRecord = {
      ...targetAcc,
      passwordHash: newHash,
      recoveryCodeHashes: check.remainingHashes,
    };
    setAccounts((prev) => prev.map((a) => (a.id === targetAcc.id ? updatedAcc : a)));
    failedLoginsRef.current = clearFailedLogins(failedLoginsRef.current, normalized);
    saveFailedLogins(failedLoginsRef.current);
    const nextState = loadUserState(updatedAcc, globalPrefs);
    setActiveUserId(updatedAcc.id);
    setState(nextState);
    setActiveModule('transactions');
    setDateRange(getCurrentYearMonth());
    setNavHistory([]);
    setScreenLocked(false);
    notify(
      isViMode
        ? `Đặt lại mật khẩu thành công! Còn ${check.remainingHashes.length} mã dự phòng chưa dùng.`
        : `Password reset! ${check.remainingHashes.length} backup codes remaining.`,
      'success'
    );
    return { ok: true };
  };

  const handleCompletePasswordRecovery = async (newPassword: string) => {
    const isViMode = globalPrefs.language === 'vi';
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.valid) {
      return {
        ok: false,
        error: isViMode
          ? 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.'
          : 'Password must be 8+ chars with upper, lower, and digit.',
      };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: error.message };
    recoveryIntentRef.current = false;
    setRecoveryError('');
    window.history.replaceState(null, '', window.location.pathname);
    setRecoveryMode(false);
    notify(isViMode ? 'Đã cập nhật mật khẩu mới thành công!' : 'Password updated!', 'success');
    return { ok: true };
  };

  const handleManualSyncFromDatabase = async () => {
    if (!isSupabaseConfigured || !activeUserId) {
      notify(
        isVi
          ? `Đang ở chế độ trình duyệt. ${supabaseConfigStatus.messageVi}`
          : 'Local browser mode active.',
        'info'
      );
      return;
    }
    setSyncingDb(true);
    setCloudSyncState((prev) => ({ ...prev, status: 'syncing', error: undefined }));
    try {
      // If hydration previously failed (safe lock), retry loading cloud ledger first without overwriting!
      if (!cloudHydratedRef.current) {
        const [ledgerRes, profileRes, relTxRes, cloudAnns, rcCount] = await Promise.all([
          fetchCloudLedger(activeUserId),
          ensureCloudProfile(activeUserId, state.user.email, state.user.name),
          fetchRelationalTransactions(activeUserId),
          fetchCloudAnnouncements(15),
          fetchCloudRecoveryCodeCount(activeUserId),
        ]);
        setAnnouncements(cloudAnns);
        setCloudRecoveryCount(rcCount);

        if (!ledgerRes.ok) {
          const msg = getFriendlyDatabaseErrorVi(ledgerRes.error || '', ledgerRes.code);
          setCloudSyncState({
            status: 'error',
            error: msg,
            needsSchemaSetup: isMissingSchemaError(ledgerRes.error || '', ledgerRes.code),
          });
          notify(msg, 'error');
          return;
        }

        if (ledgerRes.data?.state && typeof ledgerRes.data.state === 'object') {
          const remote = ledgerRes.data.state as Partial<PersistedState>;
          lastCloudVersionRef.current = ledgerRes.data.version || 1;
          cloudHydratedRef.current = true;
          skipNextCloudSaveRef.current = true;
          setState((prev) => ({
            ...prev,
            ...remote,
            workspaces:
              Array.isArray(remote.workspaces) && remote.workspaces.length > 0
                ? remote.workspaces
                : prev.workspaces,
            user: {
              ...prev.user,
              ...(remote.user || {}),
              role: profileRes.ok && profileRes.data ? profileRes.data.role : prev.user.role,
            },
          }));
          setCloudSyncState({
            status: 'synced',
            lastSyncedAt: new Date().toTimeString().slice(0, 5),
            error: undefined,
            needsSchemaSetup: false,
          });
          notify(isVi ? 'Đã kết nối lại và tải dữ liệu từ Supabase!' : 'Reconnected to Supabase!', 'success');
          return;
        }

        // Confirmed no ledger row exists yet -> persist BOTH user_ledgers and public.transactions now
        const initRes = await persistCloudSnapshot(activeUserId, state);
        if (!initRes.ok) {
          notify(initRes.error || (isVi ? 'Chưa thể khởi tạo dữ liệu Supabase.' : 'Init failed.'), 'error');
          return;
        }
        cloudHydratedRef.current = true;
        if (!relTxRes.ok) {
          const msg = getFriendlyDatabaseErrorVi(relTxRes.error || '', relTxRes.code);
          setCloudSyncState({
            status: 'error',
            error: msg,
            needsSchemaSetup: isMissingSchemaError(relTxRes.error || '', relTxRes.code),
          });
          notify(msg, 'error');
          return;
        }
        notify(
          isVi
            ? `Đã khởi tạo và đồng bộ ${(initRes.syncedTxCount ?? 0).toLocaleString('vi-VN')} giao dịch lên Supabase thành công!`
            : 'Initialized Supabase ledger and transactions!',
          'success'
        );
        return;
      }

      // Already hydrated: flush pending local changes first if any, then pull latest ledger & transactions
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
        const pushRes = await persistCloudSnapshot(activeUserId, state);
        if (!pushRes.ok) {
          notify(pushRes.error || (isVi ? 'Chưa thể lưu thay đổi lên Supabase.' : 'Save failed.'), 'error');
          return;
        }
      }

      const [ledgerRes, relTxRes, cloudAnns, rcCount] = await Promise.all([
        fetchCloudLedger(activeUserId),
        fetchRelationalTransactions(activeUserId),
        fetchCloudAnnouncements(15),
        fetchCloudRecoveryCodeCount(activeUserId),
      ]);
      setAnnouncements(cloudAnns);
      setCloudRecoveryCount(rcCount);

      if (!ledgerRes.ok || !relTxRes.ok) {
        const failed = !ledgerRes.ok ? ledgerRes : relTxRes;
        const msg = getFriendlyDatabaseErrorVi(failed.error || '', failed.code);
        setCloudSyncState({
          status: 'error',
          error: msg,
          needsSchemaSetup: isMissingSchemaError(failed.error || '', failed.code),
        });
        notify(msg, 'error');
        return;
      }

      let pulledNewLedger = false;
      if (
        ledgerRes.data &&
        ledgerRes.data.state &&
        typeof ledgerRes.data.state === 'object' &&
        (ledgerRes.data.version || 0) > lastCloudVersionRef.current
      ) {
        const remote = ledgerRes.data.state as Partial<PersistedState>;
        if (Array.isArray(remote.workspaces) && remote.workspaces.length > 0) {
          lastCloudVersionRef.current = ledgerRes.data.version;
          skipNextCloudSaveRef.current = true;
          pulledNewLedger = true;
          setState((prev) => ({
            ...prev,
            workspaces: remote.workspaces as WorkspaceData[],
            activeWorkspaceId: remote.workspaces!.some((w) => w.id === prev.activeWorkspaceId)
              ? prev.activeWorkspaceId
              : remote.workspaces![0].id,
          }));
        }
      }

      let addedCount = 0;
      if (relTxRes.data.length > 0) {
        setState((prev) => {
          const primaryWs = prev.workspaces[0];
          if (!primaryWs) return prev;
          const existingIds = new Set(prev.workspaces.flatMap((w) => w.transactions.map((t) => t.id)));
          const fresh = relTxRes.data.filter((r) => !existingIds.has(r.id) && r.status !== 'VOID');
          addedCount = fresh.length;
          if (fresh.length === 0) return prev;
          const candidateWallets = Array.from(
            new Set(
              fresh
                .map((r) => (r.counterparty || '').trim())
                .filter((name) => name && name !== 'Supabase DB' && name !== 'CSV Import')
            )
          );
          const { nextAccounts: resolvedAccounts, walletToAccountId } = resolveOrCreateAccountsForWallets(
            primaryWs.accounts,
            candidateWallets,
            primaryWs.currency
          );
          const fallbackAcc = resolvedAccounts[0]?.id || 'acc-cash';
          const mapped: Transaction[] = fresh.map((r) => {
            const txType: TransactionType =
              r.type === 'INCOME' ? 'income' : r.type === 'TRANSFER' ? 'transfer' : 'expense';
            const matchedAccId = walletToAccountId.get((r.counterparty || '').trim()) || fallbackAcc;
            const isInternalPair =
              (r.category || '').toLowerCase().includes('chuyển khoản nội bộ') ||
              (r.description || '').toLowerCase().includes('between accounts');
            return {
              id: r.id,
              date: r.tx_date,
              type: txType,
              amount: Number(r.amount) || 0,
              currency: (r.currency as CurrencyCode) || primaryWs.currency,
              category: r.category || 'Khác',
              description: r.description || 'Đồng bộ từ Supabase',
              counterparty: r.counterparty || 'Supabase DB',
              sourceAccountId: txType === 'expense' || txType === 'transfer' ? matchedAccId : undefined,
              destinationAccountId: txType === 'income' ? matchedAccId : undefined,
              status: 'posted',
              referenceNumber: r.id.slice(0, 12),
              tags: isInternalPair ? ['supabase', 'internal-transfer-pair'] : ['supabase'],
            };
          });
          let updatedAccounts = resolvedAccounts;
          for (const tx of mapped) {
            updatedAccounts = applyTransactionToAccounts(updatedAccounts, tx);
          }
          return {
            ...prev,
            workspaces: prev.workspaces.map((ws) =>
              ws.id === primaryWs.id
                ? { ...ws, accounts: updatedAccounts, transactions: [...mapped, ...ws.transactions] }
                : ws
            ),
          };
        });
      }

      // Auto-heal missing rows in public.transactions when the app has transactions not yet mirrored
      let pushedMissingCount = 0;
      const localMirrored = buildMirroredTxRows(state);
      const remoteTxIds = new Set(relTxRes.data.map((r) => r.id));
      const missingOnRemote = localMirrored.filter((r) => !remoteTxIds.has(r.id));
      if (missingOnRemote.length > 0 && !pulledNewLedger) {
        const mirrorPush = await syncRelationalTransactions(activeUserId, missingOnRemote);
        if (!mirrorPush.ok) {
          const msg = getFriendlyDatabaseErrorVi(mirrorPush.error || '', mirrorPush.code);
          setCloudSyncState({
            status: 'error',
            error: `Không đẩy được ${missingOnRemote.length} dòng lên bảng transactions: ${msg}`,
            needsSchemaSetup: isMissingSchemaError(mirrorPush.error || '', mirrorPush.code),
          });
          notify(msg, 'error');
          return;
        }
        pushedMissingCount = mirrorPush.syncedCount ?? missingOnRemote.length;
      }

      setCloudSyncState({
        status: 'synced',
        lastSyncedAt: new Date().toTimeString().slice(0, 5),
        error: undefined,
        needsSchemaSetup: false,
      });

      notify(
        pushedMissingCount > 0
          ? isVi
            ? `Đã đồng bộ bù ${pushedMissingCount.toLocaleString('vi-VN')} giao dịch lên bảng public.transactions!`
            : `Pushed ${pushedMissingCount} missing transactions to Supabase!`
          : addedCount > 0
          ? isVi
            ? `Đã đồng bộ thành công ${addedCount} giao dịch mới từ Supabase!`
            : `Synced ${addedCount} new transactions from Supabase!`
          : pulledNewLedger
          ? isVi
            ? 'Đã cập nhật dữ liệu mới nhất từ thiết bị khác!'
            : 'Updated with latest data from another device!'
          : isVi
          ? 'Dữ liệu đã được đồng bộ mới nhất với Supabase.'
          : 'Already up to date with Supabase.',
        'success'
      );
    } catch (err) {
      const msg = getFriendlyDatabaseErrorVi(err instanceof Error ? err.message : 'Sync failed');
      setCloudSyncState({ status: 'error', error: msg });
      notify(msg, 'error');
    } finally {
      setSyncingDb(false);
    }
  };

  const handleSignOut = () => {
    cancelPendingLogin();
    const pendingUserId = activeUserId;
    const shouldFlush =
      cloudSaveTimerRef.current !== null && Boolean(pendingUserId) && isSupabaseConfigured && cloudHydratedRef.current;
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    setWsDropdownOpen(false);
    setNotifOpen(false);
    setUserMenuOpen(false);
    setNavHistory([]);
    setScreenLocked(false);
    setAuthModal({ open: false, mode: 'auth', authScreen: 'signin' });

    if (isSupabaseConfigured && supabase) {
      cloudHydratedRef.current = false;
      cloudUserIdRef.current = null;
      latestCloudMetaRef.current = null;
      lastCloudVersionRef.current = 0;
      skipNextCloudSaveRef.current = false;
      setCloudSyncState({ status: 'idle' });
      const client = supabase;
      const snapshotState = state;
      void (async () => {
        // Flush pending edits & audit log BEFORE removing the JWT session!
        if (shouldFlush && pendingUserId) {
          await Promise.all([
            saveCloudLedger(pendingUserId, snapshotState.user.name, snapshotState.user.email, snapshotState),
            syncRelationalTransactions(pendingUserId, buildMirroredTxRows(snapshotState)),
          ]);
        }
        if (pendingUserId) {
          await insertCloudAuditLog(pendingUserId, 'SIGN_OUT', 'User signed out');
        }
        await client.auth.signOut({ scope: 'local' });
      })();
    }
    setActiveUserId(null);
  };

  const showBusinessMenu =
    state.prefs.enableBusinessAddon ||
    activeWorkspace.type === 'business' ||
    activeWorkspace.type === 'freelancer';

  const isAdminUser =
    state.user.role === 'admin' ||
    (!isSupabaseConfigured && (currentAccount?.role === 'admin' || accounts[0]?.id === activeUserId));

  const personalNavItems: { id: ActiveModule; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'transactions', label: t.nav.transactions, icon: <ArrowLeftRight className="w-4 h-4" /> },
    { id: 'annual_report', label: t.nav.annual_report, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'shopping', label: t.nav.shopping, icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'accounts', label: t.nav.accounts, icon: <Wallet className="w-4 h-4" /> },
    { id: 'accounting', label: t.nav.accounting, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'settings', label: t.nav.settings, icon: <Settings className="w-4 h-4" /> },
  ];

  const businessAddonNavItems: { id: ActiveModule; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'invoices', label: t.nav.invoices, icon: <Receipt className="w-4 h-4" /> },
    {
      id: 'approvals',
      label: t.nav.approvals,
      icon: <CheckSquare className="w-4 h-4" />,
      badge: activeWorkspace.approvals.filter((a) => a.status === 'pending').length || undefined,
    },
    { id: 'team', label: t.nav.team, icon: <Users className="w-4 h-4" /> },
    { id: 'documents', label: t.nav.documents, icon: <FolderOpen className="w-4 h-4" /> },
    { id: 'reports', label: t.nav.reports, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'audit', label: t.nav.audit, icon: <History className="w-4 h-4" /> },
  ];

  const allActiveNavItems = showBusinessMenu
    ? [...personalNavItems, ...businessAddonNavItems]
    : personalNavItems;

  const unreadNotifs = state.notifications.filter((n) => !n.read).length;

  const visibleWorkspaces = state.workspaces.filter(
    (w) => state.prefs.enableBusinessAddon || w.type === 'personal' || w.type === 'family' || w.id === activeWorkspace.id
  );

  if (bootingCloud) {
    return (
      <div className="min-h-screen bg-[var(--app-bg)] dark:bg-black text-neutral-950 dark:text-white flex flex-col items-center justify-center px-4">
        <div className="text-center space-y-4">
          <AppLogo size="lg" className="mx-auto" />
          <div className="flex items-center justify-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{globalPrefs.language === 'vi' ? 'Đang kết nối phiên bảo mật...' : 'Restoring secure session...'}</span>
          </div>
        </div>
      </div>
    );
  }

  if (!activeUserId) {
    if (pendingLogin) {
      const loadingIsVi = globalPrefs.language === 'vi';
      const displayName = pendingLogin.kind === 'existing' ? pendingLogin.account.name : pendingLogin.name;
      const displayEmail = pendingLogin.kind === 'existing' ? pendingLogin.account.email : pendingLogin.email;
      const initials =
        pendingLogin.kind === 'existing' ? pendingLogin.account.avatarInitials : computeInitials(pendingLogin.name);

      return (
        <div className="min-h-screen bg-[var(--app-bg)] dark:bg-black text-neutral-950 dark:text-white flex flex-col justify-between px-4 py-5 sm:px-8">
          <div className="w-full flex items-center justify-between">
            <button
              type="button"
              onClick={cancelPendingLogin}
              aria-label={loadingIsVi ? 'Quay lại màn hình đăng nhập' : 'Back to sign in'}
              className="min-h-[38px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-surface)] dark:bg-[#0A0A0A] text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{loadingIsVi ? 'Quay lại' : 'Back'}</span>
            </button>

            <div className="flex items-center gap-2">
              <AppLogo size="sm" />
              <span className="text-xs font-semibold tracking-tight text-neutral-500 dark:text-neutral-400">
                Quản lý tài chính
              </span>
            </div>
          </div>

          <div className="max-w-sm w-full mx-auto text-center space-y-5">
            <div className="relative w-14 h-14 mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[var(--app-accent)] text-[var(--app-accent-fg)] flex items-center justify-center text-base font-bold shadow-sm">
                {initials}
              </div>
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--app-surface)] dark:bg-[#0A0A0A] border border-neutral-200 dark:border-neutral-800 flex items-center justify-center">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-950 dark:text-white" />
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-tight text-neutral-950 dark:text-white">
                {loadingIsVi ? 'Đang mở không gian tài chính...' : 'Loading your workspace...'}
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {displayName} · {displayEmail}
              </p>
            </div>

            <div className="w-48 h-1 mx-auto rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-[var(--app-accent)] animate-pulse" />
            </div>
          </div>

          <p className="text-center text-[11px] text-neutral-400 dark:text-neutral-600">
            {loadingIsVi ? 'Đang đồng bộ sổ thu chi và phân bổ tháng' : 'Preparing ledger & monthly allocations'}
          </p>
        </div>
      );
    }

    return (
      <>
        <AuthGateView
          accounts={accounts}
          isCloudAuth={isSupabaseConfigured}
          cloudStatus={supabaseConfigStatus}
          language={globalPrefs.language}
          theme={globalPrefs.theme}
          recoveryMode={recoveryMode}
          recoveryError={recoveryError}
          onToggleLanguage={() =>
            setGlobalPrefs((prev) => ({ ...prev, language: prev.language === 'vi' ? 'en' : 'vi' }))
          }
          onToggleTheme={() =>
            setGlobalPrefs((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))
          }
          onSignIn={handleSignIn}
          onVerifyMfaSignIn={handleVerifyMfaSignIn}
          onSignUp={handleSignUp}
          onVerifySignupOtp={handleVerifySignupOtp}
          onResendSignupOtp={handleResendSignupOtp}
          onResendConfirmation={handleResendConfirmation}
          onRequestPasswordReset={handleRequestPasswordReset}
          onVerifyRecoveryOtp={handleVerifyRecoveryOtp}
          onRecoverWithBackupCode={handleRecoverWithBackupCode}
          onCompletePasswordRecovery={handleCompletePasswordRecovery}
          onCancelRecovery={() => {
            recoveryIntentRef.current = false;
            setRecoveryError('');
            setRecoveryMode(false);
          }}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (screenLocked) {
    return (
      <div className="min-h-screen bg-[var(--app-bg)] dark:bg-black text-neutral-950 dark:text-white flex items-center justify-center px-4">
        <div className="max-w-sm w-full bg-[var(--app-surface)] dark:bg-[#0A0A0A] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <AppLogo size="md" />
              <span className="text-sm font-semibold">Quản lý tài chính</span>
            </div>
            <Lock className="w-4 h-4 text-neutral-400" />
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-semibold">{isVi ? 'Màn hình đã khóa bảo mật' : 'Session Locked'}</h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {state.user.name} · {state.user.email}
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (unlockBusy) return;
              const rem = getLoginLockRemainingMs(failedLoginsRef.current, state.user.email);
              if (rem > 0) {
                setUnlockError(
                  isVi
                    ? `Tạm khóa do nhập sai nhiều lần. Thử lại sau ${Math.ceil(rem / 1000)}s.`
                    : `Locked. Retry in ${Math.ceil(rem / 1000)}s.`
                );
                return;
              }
              if (!unlockPwd) {
                setUnlockError(isVi ? 'Vui lòng nhập mật khẩu để mở khóa.' : 'Enter password to unlock.');
                return;
              }
              setUnlockBusy(true);
              setUnlockError('');
              let ok = false;
              let networkErr = '';
              if (isSupabaseConfigured && supabase) {
                try {
                  const { error } = await supabase.auth.signInWithPassword({
                    email: normalizeEmail(state.user.email),
                    password: unlockPwd,
                  });
                  if (!error) {
                    ok = true;
                  } else if (isNetworkErrorMessage(error.message)) {
                    networkErr = error.message;
                  }
                } catch (err) {
                  networkErr = err instanceof Error ? err.message : 'Network error';
                }
              } else if (currentAccount) {
                ok = await verifyPasswordHash(unlockPwd, currentAccount.passwordHash);
              }
              setUnlockBusy(false);

              if (networkErr) {
                setUnlockError(
                  isVi
                    ? 'Không kết nối được Supabase để xác minh mật khẩu. Kiểm tra mạng và thử lại.'
                    : 'Network error while verifying password. Please retry.'
                );
                return;
              }

              if (!ok) {
                const { nextMap, lockMs } = recordFailedLogin(failedLoginsRef.current, state.user.email);
                failedLoginsRef.current = nextMap;
                saveFailedLogins(nextMap);
                setUnlockError(
                  lockMs > 0
                    ? isVi
                      ? `Sai quá nhiều lần. Tạm khóa ${Math.ceil(lockMs / 1000)} giây.`
                      : `Locked for ${Math.ceil(lockMs / 1000)}s.`
                    : isVi
                    ? 'Mật khẩu không đúng.'
                    : 'Incorrect password.'
                );
                return;
              }
              failedLoginsRef.current = clearFailedLogins(failedLoginsRef.current, state.user.email);
              saveFailedLogins(failedLoginsRef.current);
              setUnlockPwd('');
              setUnlockError('');
              setScreenLocked(false);
            }}
            className="space-y-4"
          >
            <InputField
              label={isVi ? 'Nhập mật khẩu để tiếp tục' : 'Password to unlock'}
              type="password"
              value={unlockPwd}
              onChange={(e) => {
                setUnlockPwd(e.target.value);
                if (unlockError) setUnlockError('');
              }}
              error={unlockError}
              autoComplete="current-password"
            />
            <Button variant="primary" type="submit" className="w-full" disabled={unlockBusy}>
              {unlockBusy ? (isVi ? 'Đang kiểm tra...' : 'Verifying...') : isVi ? 'Mở khóa sổ' : 'Unlock'}
            </Button>

            {state.security.biometricEnabled && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                icon={<Fingerprint className="w-4 h-4" />}
                disabled={unlockBusy}
                onClick={async () => {
                  if (unlockBusy) return;
                  setUnlockBusy(true);
                  setUnlockError('');
                  const result = await verifyBiometricUnlock(state.user.email);
                  setUnlockBusy(false);
                  if (result.status === 'ok') {
                    failedLoginsRef.current = clearFailedLogins(failedLoginsRef.current, state.user.email);
                    saveFailedLogins(failedLoginsRef.current);
                    setUnlockPwd('');
                    setUnlockError('');
                    setScreenLocked(false);
                  } else {
                    setUnlockError(
                      result.message ||
                        (isVi ? 'Không thể xác thực Face ID / Vân tay. Hãy mở khóa bằng mật khẩu.' : 'Biometric unlock failed.')
                    );
                  }
                }}
              >
                {isVi ? 'Mở khóa bằng Face ID / Vân tay' : 'Unlock with Face ID / Biometrics'}
              </Button>
            )}
          </form>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full text-center text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
          >
            {isVi ? 'Đăng xuất khỏi thiết bị này' : 'Sign out of this device'}
          </button>
        </div>
      </div>
    );
  }

  const sidebarCollapsed = Boolean(state.prefs.sidebarCollapsed);
  const toggleSidebarCollapsed = () => {
    const next = !sidebarCollapsed;
    setGlobalPrefs((prev) => ({ ...prev, sidebarCollapsed: next }));
    setState((prev) => ({ ...prev, prefs: { ...prev.prefs, sidebarCollapsed: next } }));
  };

  const SidebarContent = ({ compact = false }: { compact?: boolean }) => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className={`h-[64px] px-3.5 flex items-center shrink-0 ${compact ? 'justify-center' : 'justify-between gap-2'}`}>
        <button
          type="button"
          onClick={handleReloadHome}
          title={isVi ? 'Tải lại trang chủ' : 'Reload Home'}
          aria-label={isVi ? 'Tải lại trang chủ Quản lý tài chính' : 'Reload home'}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer hover:opacity-85 active:scale-[0.98] transition-[opacity,transform]"
        >
          <AppLogo size="md" />
          {!compact && (
            <div className="min-w-0">
              <span className="text-[14px] font-bold tracking-tight text-neutral-950 dark:text-white block truncate leading-tight">
                {t.brand}
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block truncate mt-0.5">
                {isVi ? 'Cá nhân & Doanh nghiệp' : 'Personal & Business'}
              </span>
            </div>
          )}
        </button>

        {!compact && (
          <button
            type="button"
            onClick={() => {
              if (tabletDrawerOpen) {
                setTabletDrawerOpen(false);
              } else {
                toggleSidebarCollapsed();
              }
            }}
            aria-label={isVi ? 'Thu gọn menu' : 'Collapse sidebar'}
            title={isVi ? 'Thu gọn menu' : 'Collapse menu'}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-[var(--app-surface-muted)] cursor-pointer shrink-0 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
      </div>

      {compact && (
        <div className="px-2 pb-1 hidden lg:flex justify-center">
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={isVi ? 'Mở rộng menu' : 'Expand sidebar'}
            title={isVi ? 'Mở rộng menu' : 'Expand menu'}
            className="h-7 w-7 flex items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-[var(--app-surface-muted)] cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Links */}
      <nav aria-label={isVi ? 'Menu chính' : 'Primary Navigation'} className={`flex-1 overflow-y-auto py-2 space-y-1 ${compact ? 'px-2.5' : 'px-3'}`}>
        {personalNavItems.map((item) => {
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={compact ? item.label : undefined}
              aria-label={item.label}
              onClick={() => {
                navigateTo(item.id);
                setTabletDrawerOpen(false);
              }}
              className={`w-full min-h-[40px] py-2 rounded-[10px] text-[13.5px] flex items-center transition-colors cursor-pointer ${
                compact ? 'justify-center px-0' : 'justify-between gap-2 px-3'
              } ${
                active
                  ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-soft-fg)] font-semibold'
                  : 'text-neutral-600 dark:text-neutral-400 font-medium hover:bg-[var(--app-surface-muted)]/80 dark:hover:bg-[#18231E] hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <span className={`flex items-center min-w-0 ${compact ? 'justify-center' : 'gap-2.5'}`}>
                <span className="shrink-0">{item.icon}</span>
                {!compact && <span className="truncate">{item.label}</span>}
              </span>
            </button>
          );
        })}

        {showBusinessMenu && (
          <div className="pt-4 mt-4 border-t border-[var(--app-border-subtle)] space-y-1">
            {!compact && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                {isVi ? 'Mở rộng Doanh nghiệp' : 'Business Add-on'}
              </p>
            )}
            {businessAddonNavItems.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={compact ? item.label : undefined}
                  aria-label={item.label}
                  onClick={() => {
                    navigateTo(item.id);
                    setTabletDrawerOpen(false);
                  }}
                  className={`w-full min-h-[38px] py-2 rounded-[10px] text-[13px] flex items-center transition-colors cursor-pointer ${
                    compact ? 'justify-center px-0' : 'justify-between gap-2 px-3'
                  } ${
                    active
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-soft-fg)] font-semibold'
                      : 'text-neutral-600 dark:text-neutral-400 font-medium hover:bg-[var(--app-surface-muted)]/80 dark:hover:bg-[#18231E] hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <span className={`flex items-center min-w-0 ${compact ? 'justify-center' : 'gap-2.5'}`}>
                    <span className="shrink-0">{item.icon}</span>
                    {!compact && <span className="truncate">{item.label}</span>}
                  </span>
                  {!compact && item.badge && (
                    <span
                      className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                        active
                          ? 'bg-[var(--app-accent)]/20 text-[var(--app-accent-soft-fg)]'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Bottom Dashed Add-Business Button */}
      <div className={`border-t border-[var(--app-border-subtle)] space-y-1.5 ${compact ? 'p-2.5' : 'p-3'}`}>
        {!showBusinessMenu && (
          <button
            type="button"
            title={compact ? (isVi ? 'Thêm Doanh nghiệp' : 'Business Add-on') : undefined}
            aria-label={isVi ? 'Thêm Doanh nghiệp' : 'Business Add-on'}
            onClick={() => {
              const bizWs = state.workspaces.find((w) => w.type === 'business');
              setState((prev) => ({
                ...prev,
                prefs: { ...prev.prefs, enableBusinessAddon: true },
                activeWorkspaceId: bizWs ? bizWs.id : prev.activeWorkspaceId,
              }));
              setTabletDrawerOpen(false);
              notify(isVi ? 'Đã bật phân hệ Doanh nghiệp mở rộng.' : 'Business add-on enabled.', 'info');
            }}
            className={`w-full min-h-[38px] py-2 rounded-[10px] border border-dashed border-[var(--app-border)] text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:border-[var(--app-accent)] hover:text-[var(--app-accent-soft-fg)] hover:bg-[var(--app-accent-soft)]/50 flex items-center cursor-pointer transition-colors ${
              compact ? 'justify-center px-0' : 'justify-center gap-1.5 px-3'
            }`}
          >
            {compact ? (
              <Plus className="w-4 h-4 shrink-0" />
            ) : (
              <span className="truncate">{isVi ? '+ Thêm Doanh nghiệp' : '+ Business Add-on'}</span>
            )}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`min-h-screen w-full max-w-full flex bg-[var(--app-bg)] dark:bg-[#070B09] text-neutral-950 dark:text-neutral-100 ${
        state.prefs.theme === 'high-contrast' ? 'contrast-125' : ''
      }`}
    >
      {/* iPad Narrow Icon-Only Rail (md to lg) — matches screenshot 02 */}
      <aside className="hidden md:block lg:hidden shrink-0 w-[68px] border-r border-[var(--app-border)] bg-[var(--app-chrome)] dark:bg-[#0B110E] sticky top-0 h-screen no-print">
        <SidebarContent compact />
      </aside>

      {/* Desktop Fixed Left Sidebar (lg+) — Collapsible */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-[var(--app-border)] bg-[var(--app-chrome)] dark:bg-[#0B110E] sticky top-0 h-screen no-print transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        <SidebarContent compact={sidebarCollapsed} />
      </aside>

      {/* Tablet Slide-Over Drawer (triggered if needed) */}
      {tabletDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setTabletDrawerOpen(false)} />
          <div className="relative w-64 max-w-[80vw] bg-[var(--app-chrome)] dark:bg-[#0B110E] h-full border-r border-[var(--app-border)] z-10">
            <SidebarContent compact={false} />
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-[56px] md:h-16 px-3.5 sm:px-6 w-full max-w-full border-b border-[var(--app-border)] bg-[var(--app-chrome)]/95 dark:bg-[#0B110E]/95 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-4 pt-safe no-print">
          {/* Left: Inline Search Bar (matches screenshots 01/02/03) */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {/* Inline Expanding Search Input & Dropdown Results */}
            <div ref={headerSearchRef} className="relative w-full max-w-full sm:max-w-[340px] md:max-w-[380px] lg:max-w-[420px]">
              <div
                className={`h-9 md:h-10 px-3 rounded-[12px] border bg-[var(--app-surface)] dark:bg-[#111815] flex items-center gap-2 transition-colors ${
                  headerSearchFocused
                    ? 'border-[var(--app-accent)] ring-2 ring-[var(--app-accent)]/15'
                    : 'border-[var(--app-border)] hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <Search className="w-4 h-4 shrink-0 text-neutral-400" />
                <input
                  ref={headerSearchInputRef}
                  type="text"
                  value={headerSearchQuery}
                  onFocus={() => setHeaderSearchFocused(true)}
                  onChange={(e) => {
                    setHeaderSearchQuery(e.target.value);
                    if (!headerSearchFocused) setHeaderSearchFocused(true);
                  }}
                  placeholder={isVi ? 'Tìm giao dịch, ví, mục...' : 'Search ledger, wallets...'}
                  aria-label={isVi ? 'Tìm kiếm toàn hệ thống' : 'Global search'}
                  className="w-full min-w-0 bg-transparent text-[15px] sm:text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none"
                />
                {headerSearchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderSearchQuery('');
                      headerSearchInputRef.current?.focus();
                    }}
                    aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                    className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono rounded-[5px] bg-[var(--app-surface)] dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 text-neutral-500 shrink-0">
                    ⌘K
                  </kbd>
                )}
              </div>

              {headerSearchFocused && (() => {
                const q = headerSearchQuery.trim().toLowerCase();
                const matchedNav = allActiveNavItems
                  .filter((item) => !q || item.label.toLowerCase().includes(q) || item.id.includes(q))
                  .slice(0, q ? 4 : 5);
                const matchedAccounts = q
                  ? activeWorkspace.accounts.filter((a) => a.name.toLowerCase().includes(q) || a.institution.toLowerCase().includes(q)).slice(0, 4)
                  : [];
                const matchedTxs = q
                  ? activeWorkspace.transactions
                      .filter(
                        (tx) =>
                          tx.description.toLowerCase().includes(q) ||
                          tx.category.toLowerCase().includes(q) ||
                          (tx.counterparty || '').toLowerCase().includes(q)
                      )
                      .slice(0, 5)
                  : [];
                const hasResults = matchedNav.length > 0 || matchedAccounts.length > 0 || matchedTxs.length > 0;
                return (
                  <div className="absolute left-0 top-full mt-1.5 w-full min-w-[260px] sm:min-w-[380px] max-w-[92vw] max-h-[65vh] overflow-y-auto ios-scroll rounded-[10px] border border-neutral-200/80 dark:border-neutral-800 bg-[var(--app-surface)] dark:bg-[#0D0D0D] shadow-xl z-50 p-2 space-y-2">
                    {!hasResults ? (
                      <p className="px-3 py-4 text-center text-xs text-neutral-500">
                        {isVi ? `Không tìm thấy kết quả cho "${headerSearchQuery}".` : `No matches for "${headerSearchQuery}".`}
                      </p>
                    ) : (
                      <>
                        {matchedNav.length > 0 && (
                          <div className="space-y-0.5">
                            <p className="px-2.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                              {isVi ? 'Chuyển nhanh' : 'Jump to'}
                            </p>
                            {matchedNav.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  navigateTo(item.id);
                                  setHeaderSearchFocused(false);
                                  setHeaderSearchQuery('');
                                }}
                                className="w-full px-2.5 py-2 rounded-[7px] flex items-center gap-2.5 text-left text-xs sm:text-sm text-neutral-800 dark:text-neutral-200 hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-800/80 cursor-pointer"
                              >
                                <span className="text-neutral-500 shrink-0">{item.icon}</span>
                                <span className="truncate font-medium">{item.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                        {matchedAccounts.length > 0 && (
                          <div className="space-y-0.5 pt-1 border-t border-neutral-100 dark:border-neutral-800/80">
                            <p className="px-2.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                              {isVi ? 'Ví & Tài khoản' : 'Wallets & Accounts'}
                            </p>
                            {matchedAccounts.map((acc) => (
                              <button
                                key={acc.id}
                                type="button"
                                onClick={() => {
                                  navigateTo('accounts');
                                  setHeaderSearchFocused(false);
                                  setHeaderSearchQuery('');
                                }}
                                className="w-full px-2.5 py-2 rounded-[7px] flex items-center justify-between gap-2 text-left text-xs sm:text-sm hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-800/80 cursor-pointer"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <BankBadge institution={acc.institution || acc.name} size="sm" />
                                  <span className="truncate font-medium text-neutral-900 dark:text-white">{acc.name}</span>
                                </span>
                                <span className="font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-300 shrink-0">
                                  {formatCurrency(acc.currentBalance, acc.currency, state.prefs.numberFormat)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        {matchedTxs.length > 0 && (
                          <div className="space-y-0.5 pt-1 border-t border-neutral-100 dark:border-neutral-800/80">
                            <p className="px-2.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                              {isVi ? 'Giao dịch' : 'Transactions'}
                            </p>
                            {matchedTxs.map((tx) => (
                              <button
                                key={tx.id}
                                type="button"
                                onClick={() => {
                                  if (tx.date && /^\d{4}-\d{2}/.test(tx.date)) {
                                    changeDateRange(tx.date.slice(0, 7));
                                  }
                                  navigateTo('transactions');
                                  setHeaderSearchFocused(false);
                                  setHeaderSearchQuery('');
                                }}
                                className="w-full px-2.5 py-2 rounded-[7px] flex items-center justify-between gap-2 text-left text-xs sm:text-sm hover:bg-[var(--app-surface-muted)] dark:hover:bg-neutral-800/80 cursor-pointer"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate font-medium text-neutral-900 dark:text-white">{tx.description}</span>
                                  <span className="block text-[11px] text-neutral-500 truncate">
                                    {tx.date} · {tx.category}
                                  </span>
                                </span>
                                <span
                                  className={`font-mono text-xs tabular-nums shrink-0 font-semibold ${
                                    tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-800 dark:text-neutral-200'
                                  }`}
                                >
                                  {tx.type === 'income' ? '+' : '-'}
                                  {formatCurrency(tx.amount, tx.currency, state.prefs.numberFormat)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Right Controls (Clean uniform h-9 sizing) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

            {/* Quick Sync DB Button */}
            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={() => void handleManualSyncFromDatabase()}
                disabled={syncingDb}
                aria-label={isVi ? 'Đồng bộ cơ sở dữ liệu ngay' : 'Sync database now'}
                title={isVi ? 'Đồng bộ ngay từ Supabase' : 'Sync from Supabase'}
                className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] text-neutral-600 dark:text-neutral-200 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E] active:scale-95 transition-[transform,background-color] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${syncingDb ? 'animate-spin' : ''}`} />
              </button>
            )}

            {/* Multitasking Quick Dock Trigger */}
            <button
              type="button"
              onClick={() => setDockOpen(true)}
              aria-label={isVi ? 'Mở bảng đa nhiệm (Máy tính & Ghi chú)' : 'Open multitask dock'}
              title={isVi ? 'Máy tính nhanh & Ghi chú' : 'Calculator & Notes'}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] text-neutral-600 dark:text-neutral-200 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E] active:scale-95 transition-[transform,background-color] cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
            </button>

            {/* Language Switcher */}
            <button
              type="button"
              onClick={() => {
                const nextLang = state.prefs.language === 'vi' ? 'en' : 'vi';
                setGlobalPrefs((prev) => ({ ...prev, language: nextLang }));
                setState((prev) => ({
                  ...prev,
                  prefs: { ...prev.prefs, language: nextLang },
                }));
              }}
              aria-label={isVi ? 'Chuyển ngôn ngữ sang Tiếng Anh' : 'Switch language to Vietnamese'}
              className="hidden lg:flex h-9 px-2.5 items-center justify-center rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] text-xs font-semibold text-neutral-600 dark:text-neutral-200 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E] active:scale-95 transition-[transform,background-color] cursor-pointer"
            >
              {isVi ? 'VI' : 'EN'}
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => {
                const nextTheme = state.prefs.theme === 'dark' ? 'light' : 'dark';
                setGlobalPrefs((prev) => ({ ...prev, theme: nextTheme }));
                setState((prev) => ({
                  ...prev,
                  prefs: { ...prev.prefs, theme: nextTheme },
                }));
              }}
              aria-label={state.prefs.theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="h-9 w-9 flex items-center justify-center rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] text-neutral-600 dark:text-neutral-200 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E] cursor-pointer"
            >
              {state.prefs.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div ref={notifPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setWsDropdownOpen(false);
                  setUserMenuOpen(false);
                }}
                aria-label={isVi ? 'Thông báo' : 'Notifications'}
                className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] text-neutral-600 dark:text-neutral-200 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E] relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#EF4444] ring-2 ring-[var(--app-surface)]" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 bg-[var(--app-surface)] dark:bg-[#0A0A0A] border border-[var(--app-border)] rounded-2xl shadow-2xl p-3 z-50 space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-900">
                    <span className="text-xs font-semibold">{isVi ? 'Thông báo' : 'Notifications'}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                        }))
                      }
                      className="text-[11px] text-neutral-600 dark:text-neutral-300 hover:underline cursor-pointer"
                    >
                      {isVi ? 'Đánh dấu đã đọc' : 'Mark all read'}
                    </button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto ios-scroll">
                    {announcements.map((a) => (
                      <div
                        key={a.id}
                        className="p-2.5 rounded-xl text-xs bg-neutral-50 dark:bg-[#121212] border border-neutral-200/70 dark:border-neutral-800"
                      >
                        <p className="font-semibold text-neutral-950 dark:text-white">{a.title}</p>
                        <p className="text-neutral-600 dark:text-neutral-300 mt-0.5 leading-relaxed">{a.message}</p>
                        <p className="text-[10px] font-mono text-neutral-400 mt-1">
                          {new Date(a.created_at).toLocaleString('vi-VN')}
                        </p>
                      </div>
                    ))}
                    {state.notifications.length === 0 && announcements.length === 0 ? (
                      <p className="text-xs text-neutral-500 py-3 text-center">
                        {isVi ? 'Không có thông báo mới.' : 'No new notifications.'}
                      </p>
                    ) : (
                      state.notifications.map((n) => (
                        <div key={n.id} className={`p-2 rounded-xl text-xs ${n.read ? 'opacity-65' : 'bg-neutral-50 dark:bg-[#121212]'}`}>
                          <p className="font-semibold text-neutral-950 dark:text-white">{n.title}</p>
                          <p className="text-neutral-600 dark:text-neutral-300 mt-0.5">{n.message}</p>
                          <p className="text-[11px] text-neutral-400 mt-1">{n.timestamp}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div ref={userPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen((prev) => !prev);
                  setWsDropdownOpen(false);
                  setNotifOpen(false);
                }}
                aria-label={isVi ? 'Tài khoản người dùng' : 'User profile menu'}
                className="hidden sm:flex h-9 p-1 lg:pl-1.5 lg:pr-3 rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] dark:bg-[#111815] items-center gap-2 hover:bg-[var(--app-surface-muted)] dark:hover:bg-[#18231E] active:scale-95 transition-[transform,background-color] cursor-pointer"
              >
                {state.user.avatarUrl && isSafeAvatarUrl(state.user.avatarUrl) ? (
                  <img
                    src={state.user.avatarUrl}
                    alt={state.user.name || 'Avatar'}
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-black/10 dark:border-white/15"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#0E9DB7] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {state.user.avatarInitials}
                  </div>
                )}
                <span className="hidden lg:inline text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 max-w-[140px] truncate">
                  {state.user.name}
                </span>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-72 max-w-[calc(100vw-24px)] bg-[var(--app-surface)] dark:bg-[#0A0A0A] border border-[var(--app-border)] rounded-2xl shadow-2xl p-2 z-50 text-xs sm:text-[13px] space-y-1">
                  <div className="px-2.5 py-2 border-b border-neutral-100 dark:border-neutral-900">
                    <p className="font-semibold text-neutral-950 dark:text-white truncate">{state.user.name}</p>
                    <p className="text-xs text-neutral-500 truncate">{state.user.email}</p>
                  </div>

                  {/* Workspace Switcher inside Account Menu */}
                  <div className="py-1.5 border-b border-neutral-100 dark:border-neutral-900 space-y-1">
                    <p className="px-2.5 text-[11px] font-medium text-neutral-400">
                      {isVi ? 'Không gian tài chính' : 'Workspaces'}
                    </p>
                    {visibleWorkspaces.map((ws) => {
                      const isCurr = ws.id === activeWorkspace.id;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            setState((prev) => ({ ...prev, activeWorkspaceId: ws.id }));
                            setUserMenuOpen(false);
                            notify(isVi ? `Đã chuyển sang: ${ws.name}` : `Switched to: ${ws.name}`, 'info');
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isCurr
                              ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                              : 'hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate text-xs">{ws.name}</p>
                            <p className={`text-[11px] ${isCurr ? 'opacity-80' : 'text-neutral-500'}`}>
                              {ws.type === 'personal' ? (isVi ? 'Cá nhân' : 'Personal') : isVi ? 'Doanh nghiệp' : 'Business'} · {ws.currency}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                    {!state.prefs.enableBusinessAddon && (
                      <button
                        type="button"
                        onClick={() => {
                          const bizWs = state.workspaces.find((w) => w.type === 'business');
                          setState((prev) => ({
                            ...prev,
                            prefs: { ...prev.prefs, enableBusinessAddon: true },
                            activeWorkspaceId: bizWs ? bizWs.id : prev.activeWorkspaceId,
                          }));
                          setUserMenuOpen(false);
                          notify(isVi ? 'Đã mở rộng sang không gian Doanh nghiệp.' : 'Business add-on enabled.', 'info');
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        {isVi ? 'Mở rộng Doanh nghiệp' : 'Enable Business'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setCreateWsOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-medium text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t.actions.newWorkspace}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigateTo('security');
                    }}
                    className="w-full px-2.5 py-2 text-left rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-2 cursor-pointer text-xs"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    {t.nav.security}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigateTo('settings');
                    }}
                    className="w-full px-2.5 py-2 text-left rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-2 cursor-pointer text-xs"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    {t.nav.settings}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setUnlockPwd('');
                      setUnlockError('');
                      setScreenLocked(true);
                    }}
                    className="w-full px-2.5 py-2 text-left rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center gap-2 cursor-pointer text-xs"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {t.actions.biometricLock}
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full px-2.5 py-2 text-left rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-900 text-red-600 dark:text-red-400 flex items-center gap-2 cursor-pointer text-xs"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {isVi ? 'Đăng xuất / Đổi tài khoản' : 'Sign Out / Switch User'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Content Area */}
        <main className="flex-1 px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-[calc(6.2rem+env(safe-area-inset-bottom,0px))] md:pb-8 max-w-[1360px] w-full mx-auto overflow-x-clip">
          {isSupabaseConfigured && cloudSyncState.status === 'error' && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/90 dark:bg-amber-950/30 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 text-xs text-amber-950 dark:text-amber-100 leading-relaxed min-w-0">
                <p className="font-semibold">
                  {isVi ? 'Chưa đồng bộ được với cơ sở dữ liệu Supabase' : 'Supabase sync error'}
                </p>
                <p className="opacity-90 break-words">{cloudSyncState.error}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {cloudSyncState.needsSchemaSetup && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(RAW_SCHEMA_SQL);
                        notify(
                          isVi
                            ? 'Đã sao chép supabase/schema.sql! Dán vào Supabase → SQL Editor → Run.'
                            : 'Copied schema.sql!',
                          'success'
                        );
                      } catch {
                        notify(
                          isVi
                            ? 'Không thể tự sao chép. Vui lòng mở file supabase/schema.sql.'
                            : 'Open supabase/schema.sql manually.',
                          'error'
                        );
                      }
                    }}
                  >
                    {isVi ? 'Sao chép SQL' : 'Copy SQL'}
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  loading={syncingDb}
                  onClick={() => void handleManualSyncFromDatabase()}
                >
                  {isVi ? 'Thử kết nối lại' : 'Retry sync'}
                </Button>
              </div>
            </div>
          )}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeModule}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
          {(activeModule === 'annual_report' || activeModule === 'overview') && (
            <AnnualReportView
              workspace={activeWorkspace}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              hideAmounts={Boolean(state.prefs.hideAmounts)}
              onToggleHideAmounts={() =>
                setState((prev) => ({
                  ...prev,
                  prefs: { ...prev.prefs, hideAmounts: !prev.prefs.hideAmounts },
                }))
              }
              onExportData={(kind, range) => handleDownloadDataset(kind, range || dateRange)}
              onSelectMonthInOverview={(monthKey) => {
                changeDateRange(monthKey);
                navigateTo('transactions');
              }}
              onNavigate={navigateTo}
            />
          )}

          {activeModule === 'shopping' && (
            <ShoppingCalculatorView
              workspaceId={activeWorkspace.id}
              currency={activeWorkspace.currency}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              onApplyToExpense={(amount, noteSummary) => {
                openQuickTx('expense', {
                  amount,
                  category: 'Ăn uống & Thực phẩm',
                  description: noteSummary,
                  counterparty: isVi ? 'Siêu thị' : 'Grocery Store',
                });
              }}
            />
          )}

          {activeModule === 'accounts' && (
            <AccountsView
              workspace={activeWorkspace}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              onRecordDiscrepancyTx={handleRecordDiscrepancyTx}
              onReconcileOpeningBalance={handleReconcileOpeningBalance}
              onCreateAccount={(acc) => {
                const created: FinancialAccount = {
                  ...acc,
                  id: `acc-${Date.now()}`,
                  openedAt: acc.openedAt || getTodayIsoDate(),
                };
                updateActiveWorkspace((ws) => ({ ...ws, accounts: [...ws.accounts, created] }));
                appendAudit('CREATE_ACCOUNT', created.name, `Opening balance: ${formatCurrency(created.openingBalance, created.currency)}`);
                notify(isVi ? `Đã tạo tài khoản "${created.name}".` : `Created account "${created.name}".`);
              }}
              onUpdateAccount={(updated) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  accounts: ws.accounts.map((a) => (a.id === updated.id ? updated : a)),
                }));
                notify(isVi ? 'Đã cập nhật thông tin tài khoản.' : 'Account updated.');
              }}
              onReconcileAccount={(accountId, statementBalance) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  accounts: ws.accounts.map((a) =>
                    a.id === accountId
                      ? { ...a, currentBalance: statementBalance, availableBalance: statementBalance, lastReconciledAt: getTodayIsoDate() }
                      : a
                  ),
                }));
                appendAudit('RECONCILE_ACCOUNT', accountId, `Reconciled statement balance to ${statementBalance}`);
                notify(isVi ? 'Đã đối chiếu và khớp số dư sao kê.' : 'Account reconciled with statement.');
              }}
              onDeleteAccount={(accountId) => {
                const target = activeWorkspace.accounts.find((a) => a.id === accountId);
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  accounts: ws.accounts.filter((a) => a.id !== accountId),
                }));
                appendAudit('DELETE_ACCOUNT', target?.name || accountId, 'Removed wallet/account from workspace');
                notify(
                  isVi
                    ? `Đã xóa ví "${target?.name || ''}".`
                    : `Deleted account "${target?.name || ''}".`
                );
              }}
              onAddAsset={(asset) => {
                const created: AssetItem = { ...asset, id: `ast-${Date.now()}` };
                updateActiveWorkspace((ws) => ({ ...ws, assets: [...ws.assets, created] }));
                notify(isVi ? 'Đã ghi nhận tài sản mới.' : 'Asset added.');
              }}
              onUpdateAsset={(updated) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  assets: ws.assets.map((a) => (a.id === updated.id ? updated : a)),
                }));
                notify(isVi ? `Đã cập nhật "${updated.name}".` : `Updated "${updated.name}".`);
              }}
              onDisposeAsset={(assetId) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  assets: ws.assets.map((a) => (a.id === assetId ? { ...a, status: 'disposed' } : a)),
                }));
                notify(isVi ? 'Đã ghi nhận thanh lý tài sản.' : 'Asset marked disposed.');
              }}
              onAddLoan={(loan) => {
                const now = Date.now();
                const loanId = `ln-${now}`;
                const linkedTxId = loan.linkedAccountId ? `tx-ln-${now}` : undefined;
                const created: LoanItem = { ...loan, id: loanId, linkedTxId };
                const isLend = loan.direction === 'lend';
                const linkedTx: Transaction | null = loan.linkedAccountId
                  ? {
                      id: linkedTxId!,
                      date: loan.startDate || getTodayIsoDate(),
                      type: 'transfer',
                      amount: loan.principalOriginal,
                      currency: activeWorkspace.currency,
                      sourceAccountId: isLend ? loan.linkedAccountId : undefined,
                      destinationAccountId: isLend ? undefined : loan.linkedAccountId,
                      category: isLend ? 'Cho vay' : 'Đi vay',
                      description: isLend
                        ? isVi
                          ? `Cho vay: ${loan.name}`
                          : `Lend: ${loan.name}`
                        : isVi
                        ? `Đi vay: ${loan.name}`
                        : `Borrow: ${loan.name}`,
                      counterparty: loan.lender,
                      referenceNumber: `LN-${now.toString().slice(-5)}`,
                      status: 'posted',
                      tags: ['transfer', isLend ? 'lend' : 'borrow', loanIdTag(loanId)],
                    }
                  : null;
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  accounts: linkedTx ? applyTransactionToAccounts(ws.accounts, linkedTx) : ws.accounts,
                  transactions: linkedTx ? [linkedTx, ...ws.transactions] : ws.transactions,
                  loans: [...ws.loans, created],
                }));
                notify(
                  isLend
                    ? isVi
                      ? 'Đã thêm khoản cho vay và đồng bộ sổ Thu & Chi.'
                      : 'Lending entry added and synced.'
                    : isVi
                    ? 'Đã thêm khoản vay và đồng bộ sổ Thu & Chi.'
                    : 'Loan added and synced.'
                );
              }}
              onMakeLoanPayment={handleMakeLoanPayment}
              onDeleteLoan={handleDeleteLoan}
              onCreateSavingsDeposit={(deposit, deductFromBank) => {
                const now = Date.now();
                const depositId = `sav-${now}`;
                const didDeduct = Boolean(deductFromBank && deposit.bankAccountId);
                const openTxId = didDeduct ? `tx-sav-open-${now}` : undefined;
                const openDate = deposit.startDate || getTodayIsoDate();
                const created: SavingsDepositItem = {
                  ...deposit,
                  id: depositId,
                  status: 'active',
                  deductedFromBank: didDeduct,
                  linkedTxId: openTxId,
                  history: [
                    {
                      date: openDate,
                      type: 'open',
                      amount: deposit.principal,
                      accountId: didDeduct ? deposit.bankAccountId : undefined,
                      linkedTxId: openTxId,
                    },
                  ],
                };
                const openTx: Transaction | null =
                  didDeduct && created.bankAccountId
                    ? {
                        id: openTxId!,
                        date: openDate,
                        type: 'transfer',
                        amount: created.principal,
                        currency: created.currency,
                        sourceAccountId: created.bankAccountId,
                        category: 'Gửi tiết kiệm',
                        description: isVi
                          ? `Mở sổ tiết kiệm: ${created.name}`
                          : `Open savings: ${created.name}`,
                        counterparty: created.bankName,
                        referenceNumber: `SAV-${now.toString().slice(-5)}`,
                        status: 'posted',
                        tags: ['transfer', 'linked-savings', savingsIdTag(depositId), savingsEventTag('open')],
                      }
                    : null;
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  accounts: openTx ? applyTransactionToAccounts(ws.accounts, openTx) : ws.accounts,
                  transactions: openTx ? [openTx, ...ws.transactions] : ws.transactions,
                  savingsDeposits: [...(ws.savingsDeposits ?? []), created],
                }));
                appendAudit(
                  'OPEN_SAVINGS_DEPOSIT',
                  created.name,
                  `Principal: ${formatCurrency(created.principal, created.currency)}, Rate: ${created.annualInterestRate}%`
                );
                notify(
                  isVi
                    ? `Đã mở sổ tiết kiệm "${created.name}" (${formatCurrency(created.principal, created.currency)}).`
                    : `Opened savings deposit "${created.name}".`
                );
              }}
              onTopUpSavingsDeposit={(depositId, amount, sourceAccountId) => {
                const todayIso = getTodayIsoDate();
                const now = Date.now();
                const eventKey = `topup:${now}`;
                const topupTxId = sourceAccountId ? `tx-sav-top-${now}` : undefined;
                updateActiveWorkspace((ws) => {
                  const target = (ws.savingsDeposits ?? []).find((d) => d.id === depositId);
                  if (!target) return ws;
                  const topupTx: Transaction | null = sourceAccountId
                    ? {
                        id: topupTxId!,
                        date: todayIso,
                        type: 'transfer',
                        amount,
                        currency: target.currency,
                        sourceAccountId,
                        category: 'Gửi tiết kiệm',
                        description: isVi
                          ? `Gửi thêm vào sổ: ${target.name}`
                          : `Top up savings: ${target.name}`,
                        counterparty: target.bankName,
                        referenceNumber: `SAV-${now.toString().slice(-5)}`,
                        status: 'posted',
                        tags: ['transfer', 'linked-savings', savingsIdTag(depositId), savingsEventTag(eventKey)],
                      }
                    : null;
                  return {
                    ...ws,
                    accounts: topupTx ? applyTransactionToAccounts(ws.accounts, topupTx) : ws.accounts,
                    transactions: topupTx ? [topupTx, ...ws.transactions] : ws.transactions,
                    savingsDeposits: (ws.savingsDeposits ?? []).map((d) => {
                      if (d.id !== depositId) return d;
                      const baseHistory =
                        d.history && d.history.length > 0
                          ? d.history
                          : [
                              {
                                date: d.startDate || todayIso,
                                type: 'open' as const,
                                amount: d.principal,
                                accountId: d.deductedFromBank === true ? d.bankAccountId : undefined,
                                linkedTxId: d.linkedTxId,
                              },
                            ];
                      return {
                        ...d,
                        principal: d.principal + amount,
                        history: [
                          ...baseHistory,
                          {
                            date: todayIso,
                            type: 'topup' as const,
                            amount,
                            accountId: sourceAccountId || undefined,
                            linkedTxId: topupTxId,
                          },
                        ],
                      };
                    }),
                  };
                });
                notify(isVi ? 'Đã gửi thêm tiền vào sổ tiết kiệm.' : 'Savings deposit topped up.');
              }}
              onSettleSavingsDeposit={(depositId, targetAccountId, interestAmount, recordInterestIncome) => {
                const target = (activeWorkspace.savingsDeposits ?? []).find((d) => d.id === depositId);
                if (!target) return;
                const todayIso = getTodayIsoDate();
                const now = Date.now();
                const safeInterest = Math.max(0, Math.round(interestAmount));
                const totalPayout = target.principal + safeInterest;
                const settleTxId = targetAccountId ? `tx-sav-settle-${now}` : undefined;
                const intTxId = recordInterestIncome && safeInterest > 0 ? `tx-int-${now}` : undefined;

                const settleTx: Transaction | null = targetAccountId
                  ? {
                      id: settleTxId!,
                      date: todayIso,
                      type: 'transfer',
                      amount: recordInterestIncome && safeInterest > 0 ? target.principal : totalPayout,
                      currency: target.currency,
                      destinationAccountId: targetAccountId,
                      category: 'Tất toán tiết kiệm',
                      description: isVi
                        ? `Tất toán gốc: ${target.name}`
                        : `Settle savings: ${target.name}`,
                      counterparty: target.bankName,
                      referenceNumber: `SAV-${now.toString().slice(-5)}`,
                      status: 'posted',
                      tags: ['transfer', 'linked-savings', savingsIdTag(depositId), savingsEventTag('settle')],
                    }
                  : null;

                const interestTx: Transaction | null =
                  recordInterestIncome && safeInterest > 0
                    ? {
                        id: intTxId!,
                        date: todayIso,
                        type: 'income',
                        amount: safeInterest,
                        currency: target.currency,
                        destinationAccountId: targetAccountId || undefined,
                        category: 'Lãi tiết kiệm',
                        description: isVi
                          ? `Lãi tất toán: ${target.name}`
                          : `Savings interest: ${target.name}`,
                        counterparty: target.bankName,
                        referenceNumber: `INT-${now.toString().slice(-5)}`,
                        status: 'posted',
                        tags: ['savings-interest', 'linked-savings', savingsIdTag(depositId), savingsEventTag('interest')],
                      }
                    : null;

                updateActiveWorkspace((ws) => {
                  let nextAccounts = ws.accounts;
                  if (settleTx) nextAccounts = applyTransactionToAccounts(nextAccounts, settleTx);
                  if (interestTx && targetAccountId) {
                    nextAccounts = applyTransactionToAccounts(nextAccounts, interestTx);
                  }
                  const newTxs: Transaction[] = [];
                  if (interestTx) newTxs.push(interestTx);
                  if (settleTx) newTxs.push(settleTx);
                  return {
                    ...ws,
                    accounts: nextAccounts,
                    transactions: newTxs.length > 0 ? [...newTxs, ...ws.transactions] : ws.transactions,
                    savingsDeposits: (ws.savingsDeposits ?? []).map((d) => {
                      if (d.id !== depositId) return d;
                      const baseHistory =
                        d.history && d.history.length > 0
                          ? d.history
                          : [
                              {
                                date: d.startDate || todayIso,
                                type: 'open' as const,
                                amount: d.principal,
                                accountId: d.deductedFromBank === true ? d.bankAccountId : undefined,
                                linkedTxId: d.linkedTxId,
                              },
                            ];
                      return {
                        ...d,
                        status: 'settled',
                        settledAt: todayIso,
                        settledInterest: safeInterest,
                        history: [
                          ...baseHistory,
                          {
                            date: todayIso,
                            type: 'settle' as const,
                            amount: d.principal,
                            accountId: targetAccountId || undefined,
                            linkedTxId: settleTxId,
                          },
                        ],
                      };
                    }),
                  };
                });

                appendAudit(
                  'SETTLE_SAVINGS_DEPOSIT',
                  target.name,
                  `Payout: ${formatCurrency(totalPayout, target.currency)} (Interest: ${safeInterest})`
                );
                notify(
                  isVi
                    ? `Đã tất toán "${target.name}" (+${formatCurrency(safeInterest, target.currency)} lãi).`
                    : `Settled "${target.name}".`
                );
              }}
              onDeleteSavingsDeposit={(depositId, refundToBank) => {
                const target = (activeWorkspace.savingsDeposits ?? []).find((d) => d.id === depositId);
                if (!target) return;
                updateActiveWorkspace((ws) => {
                  const historyTxIds = new Set(
                    (target.history || []).map((ev) => ev.linkedTxId).filter((id): id is string => Boolean(id))
                  );
                  const linkedTxs = ws.transactions.filter(
                    (tx) =>
                      extractLinkedSavingsId(tx) === depositId ||
                      (target.linkedTxId && tx.id === target.linkedTxId) ||
                      historyTxIds.has(tx.id)
                  );
                  const linkedTxIds = new Set(linkedTxs.map((tx) => tx.id));
                  const linkedJeIds = new Set<string>();
                  let nextAccounts = ws.accounts;
                  if (refundToBank) {
                    if (linkedTxs.length > 0) {
                      for (const tx of linkedTxs) {
                        nextAccounts = reverseTransactionFromAccounts(nextAccounts, tx);
                      }
                    } else if (
                      target.status === 'active' &&
                      target.bankAccountId &&
                      target.deductedFromBank !== false
                    ) {
                      nextAccounts = ws.accounts.map((a) => {
                        if (a.id !== target.bankAccountId) return a;
                        const amt =
                          target.currency === a.currency
                            ? target.principal
                            : convertCurrency(target.principal, target.currency, a.currency);
                        return {
                          ...a,
                          currentBalance: a.currentBalance + amt,
                          availableBalance: a.availableBalance + amt,
                        };
                      });
                    }
                  }
                  for (const tx of linkedTxs) {
                    linkedJeIds.add(`je-tx-${tx.id}`);
                    if (tx.journalEntryId) linkedJeIds.add(tx.journalEntryId);
                  }
                  return {
                    ...ws,
                    accounts: nextAccounts,
                    transactions: ws.transactions.filter((tx) => !linkedTxIds.has(tx.id)),
                    journalEntries: ws.journalEntries.filter((je) => !linkedJeIds.has(je.id)),
                    savingsDeposits: (ws.savingsDeposits ?? []).filter((d) => d.id !== depositId),
                  };
                });
                notify(
                  isVi
                    ? `Đã xóa sổ "${target.name}" và đồng bộ lại sổ Thu & Chi.`
                    : `Deleted savings deposit "${target.name}".`
                );
              }}
              onAddInvestmentHolding={(holding) => {
                const created: InvestmentHolding = { ...holding, id: `hld-${Date.now()}` };
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  investmentHoldings: [...(ws.investmentHoldings ?? []), created],
                }));
                notify(isVi ? `Đã thêm mã ${created.symbol} vào danh mục.` : `Added ${created.symbol}.`);
              }}
              onUpdateInvestmentHolding={(updated) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  investmentHoldings: (ws.investmentHoldings ?? []).map((h) =>
                    h.id === updated.id ? updated : h
                  ),
                }));
                notify(isVi ? `Đã cập nhật mã ${updated.symbol}.` : `Updated ${updated.symbol}.`);
              }}
              onDeleteInvestmentHolding={(holdingId) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  investmentHoldings: (ws.investmentHoldings ?? []).filter((h) => h.id !== holdingId),
                }));
                notify(isVi ? 'Đã xóa mã đầu tư.' : 'Removed holding.');
              }}
              onSyncInvestmentWalletBalance={(accountId, newBalance) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  accounts: ws.accounts.map((a) =>
                    a.id === accountId
                      ? {
                          ...a,
                          currentBalance: newBalance,
                          availableBalance: newBalance,
                          lastReconciledAt: getTodayIsoDate(),
                        }
                      : a
                  ),
                }));
                notify(
                  isVi
                    ? 'Đã đồng bộ số dư ví đầu tư theo giá thị trường danh mục.'
                    : 'Synced investment wallet balance to market value.'
                );
              }}
              onInvestmentCashTransfer={(direction, bankAccountId, investmentAccountId, amount, note) => {
                const wsCurr = activeWorkspace.currency;
                const srcId = direction === 'deposit' ? bankAccountId : investmentAccountId;
                const dstId = direction === 'deposit' ? investmentAccountId : bankAccountId;
                const accObj = activeWorkspace.accounts.find((a) => a.id === investmentAccountId);
                const amtInWs =
                  accObj && accObj.currency !== wsCurr
                    ? convertCurrency(amount, accObj.currency, wsCurr)
                    : amount;
                handleAddTransaction({
                  date: getTodayIsoDate(),
                  type: 'transfer',
                  amount: amtInWs,
                  currency: wsCurr,
                  sourceAccountId: srcId,
                  destinationAccountId: dstId,
                  category: direction === 'deposit' ? 'Nạp vốn đầu tư' : 'Rút vốn đầu tư',
                  description:
                    note ||
                    (direction === 'deposit'
                      ? isVi
                        ? 'Nạp vốn vào ví đầu tư'
                        : 'Investment deposit'
                      : isVi
                      ? 'Rút vốn từ ví đầu tư'
                      : 'Investment withdrawal'),
                  counterparty: accObj?.institution || accObj?.name || 'Đầu tư',
                  referenceNumber: `INV-${Date.now().toString().slice(-5)}`,
                  status: 'posted',
                  tags: ['transfer', 'investment', investmentIdTag(investmentAccountId)],
                });
                notify(
                  direction === 'deposit'
                    ? isVi
                      ? 'Đã nạp vốn vào ví đầu tư.'
                      : 'Transferred funds to investment wallet.'
                    : isVi
                    ? 'Đã rút vốn về ví ngân hàng.'
                    : 'Withdrew funds to bank wallet.'
                );
              }}
            />
          )}

          {activeModule === 'transactions' && (
            <TransactionsView
              workspace={activeWorkspace}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              dateRange={dateRange}
              onExportCsv={(scopeRange) => handleDownloadDataset('transactions', scopeRange)}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onApproveOrRejectTransaction={handleApproveOrRejectTransaction}
              onReverseTransaction={handleReverseTransaction}
              onDeleteTransactions={handleDeleteTransactions}
              onDeleteAllTransactions={handleDeleteAllTransactions}
              onToggleRecurring={(ruleId) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  recurringRules: ws.recurringRules.map((r) => (r.id === ruleId ? { ...r, active: !r.active } : r)),
                }));
                notify(isVi ? 'Đã cập nhật lịch giao dịch định kỳ.' : 'Recurring rule updated.');
              }}
              onBulkImportCsv={handleBulkImportCsv}
              onForcePushToCloud={handleForcePushAllToSupabase}
              onChangeDateRange={(nextRange) => setDateRange(nextRange)}
              isCloudMode={isSupabaseConfigured}
              cloudSyncError={cloudSyncState.status === 'error' ? cloudSyncState.error : undefined}
              cloudConfigNotice={supabaseConfigStatus.messageVi}
              cloudHost={supabaseConfigStatus.host}
              onImportTransactions={(txs) => {
                txs.forEach((tx) => handleAddTransaction(tx));
                notify(isVi ? `Đã nhập ${txs.length} giao dịch từ CSV.` : `Imported ${txs.length} transactions from CSV.`);
              }}
              onQuickCreateAccount={handleQuickCreateAccount}
              onUpdateMonthlyIncomePlan={(amount, monthKey) => {
                updateActiveWorkspace((ws) => {
                  const key = monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : undefined;
                  return {
                    ...ws,
                    monthlyIncomePlan: amount,
                    monthlyIncomePlansByMonth: key
                      ? { ...(ws.monthlyIncomePlansByMonth || {}), [key]: amount }
                      : ws.monthlyIncomePlansByMonth,
                  };
                });
                notify(
                  monthKey
                    ? isVi
                      ? `Đã lưu mức lương tháng ${monthKey}.`
                      : `Saved salary for ${monthKey}.`
                    : isVi
                    ? 'Đã cập nhật mức lương tháng.'
                    : 'Monthly salary updated.',
                  'success'
                );
              }}
              onCopyAllocationFromPreviousMonth={(targetMonthKey) => {
                const copied = copyAllocationFromPreviousMonth(activeWorkspace, targetMonthKey);
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  monthlyIncomePlansByMonth: {
                    ...(ws.monthlyIncomePlansByMonth || {}),
                    [targetMonthKey]: copied.incomePlan,
                  },
                  monthlyBudgetsByMonth: {
                    ...(ws.monthlyBudgetsByMonth || {}),
                    [targetMonthKey]: copied.budgets,
                  },
                }));
                notify(
                  isVi
                    ? copied.sourceMonthKey
                      ? `Đã sao chép phân bổ từ tháng ${copied.sourceMonthKey} sang ${targetMonthKey}.`
                      : `Đã sao chép cấu hình mặc định sang tháng ${targetMonthKey}.`
                    : `Copied allocation to ${targetMonthKey}.`,
                  'success'
                );
              }}
              onToggleCompletedCategory={handleToggleCompletedCategory}
              onReconcileOpeningBalance={handleReconcileOpeningBalance}
              onOpenBudgets={() => navigateTo('budgets')}
            />
          )}

          {activeModule === 'assets_liabilities' && (
            <AssetsLiabilitiesView
              workspace={activeWorkspace}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              onAddAsset={(asset) => {
                const created: AssetItem = { ...asset, id: `ast-${Date.now()}` };
                updateActiveWorkspace((ws) => ({ ...ws, assets: [...ws.assets, created] }));
                notify(isVi ? 'Đã ghi nhận tài sản mới vào sổ đăng ký.' : 'Asset added to register.');
              }}
              onUpdateAsset={(updated) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  assets: ws.assets.map((a) => (a.id === updated.id ? updated : a)),
                }));
                notify(isVi ? `Đã cập nhật giá trị tài sản "${updated.name}".` : `Updated asset "${updated.name}".`);
              }}
              onDisposeAsset={(assetId) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  assets: ws.assets.map((a) => (a.id === assetId ? { ...a, status: 'disposed' } : a)),
                }));
                notify(isVi ? 'Đã ghi nhận thanh lý tài sản.' : 'Asset marked disposed.');
              }}
              onAddLoan={(loan) => {
                const created: LoanItem = { ...loan, id: `ln-${Date.now()}` };
                updateActiveWorkspace((ws) => ({ ...ws, loans: [...ws.loans, created] }));
                notify(
                  loan.direction === 'lend'
                    ? isVi
                      ? 'Đã thêm khoản cho vay và lịch thu hồi.'
                      : 'Lending entry added.'
                    : isVi
                    ? 'Đã thêm khoản vay và tạo lịch trả nợ.'
                    : 'Loan added with amortization schedule.'
                );
              }}
              onMakeLoanPayment={handleMakeLoanPayment}
              onDeleteLoan={handleDeleteLoan}
            />
          )}

          {activeModule === 'accounting' && (
            <AccountingView
              workspace={activeWorkspace}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              onToggleAccountingMode={(mode: AccountingMode) => {
                updateActiveWorkspace((ws) => ({ ...ws, accountingMode: mode }));
                notify(
                  mode === 'advanced'
                    ? isVi
                      ? 'Đã chuyển sang Chế độ Kế toán Kép chuyên sâu.'
                      : 'Switched to Advanced Double-Entry View.'
                    : isVi
                    ? 'Đã chuyển sang Chế độ Cơ bản.'
                    : 'Switched to Basic View.'
                );
              }}
              onCreateJournalEntry={handleCreateJournalEntry}
              onUpdateDraftEntry={handleUpdateDraftJournalEntry}
              onPostDraftEntry={handlePostDraftEntry}
              onReverseEntry={handleReverseJournal}
              onDeleteEntry={handleDeleteJournalEntry}
              onClosePeriod={(periodId) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  periods: ws.periods.map((p) =>
                    p.id === periodId
                      ? { ...p, status: 'closed', closedAt: getTodayIsoDate(), closedBy: state.user.name }
                      : p
                  ),
                }));
                appendAudit('CLOSE_PERIOD', periodId, 'Khóa sổ kỳ kế toán');
                notify(isVi ? 'Đã khóa sổ kỳ kế toán thành công.' : 'Accounting period closed.');
              }}
              onAddCOA={(coa: Omit<ChartOfAccount, 'id'>) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  chartOfAccounts: [...ws.chartOfAccounts, { ...coa, id: `coa-${Date.now()}` }],
                }));
                notify(isVi ? 'Đã thêm tài khoản vào Hệ thống tài khoản.' : 'Account added to Chart of Accounts.');
              }}
            />
          )}

          {activeModule === 'invoices' && (
            <InvoicesView
              workspace={activeWorkspace}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              onCreateInvoice={(inv) => {
                const created: InvoiceItem = { ...inv, id: `inv-${Date.now()}` };
                updateActiveWorkspace((ws) => ({ ...ws, invoices: [created, ...ws.invoices] }));
                appendAudit('ISSUE_INVOICE', created.invoiceNumber, `${created.partyName} (${created.status})`);
                notify(
                  created.status === 'draft'
                    ? isVi
                      ? `Đã lưu nháp hóa đơn ${created.invoiceNumber}.`
                      : `Saved draft ${created.invoiceNumber}.`
                    : isVi
                    ? `Đã phát hành hóa đơn ${created.invoiceNumber}.`
                    : `Issued ${created.invoiceNumber}.`
                );
              }}
              onRecordPayment={(invoiceId, amount) => {
                const targetInv = activeWorkspace.invoices.find((inv) => inv.id === invoiceId);
                const bankAcc =
                  activeWorkspace.accounts.find((a) => a.status === 'active' && (a.type === 'bank' || a.type === 'cash')) ||
                  activeWorkspace.accounts[0];

                updateActiveWorkspace((ws) => {
                  const nextInvoices = ws.invoices.map((inv) => {
                    if (inv.id !== invoiceId) return inv;
                    const calc = calculateInvoiceTotals(inv);
                    const nextPaid = Math.min(calc.total, inv.paidAmount + amount);
                    return {
                      ...inv,
                      paidAmount: nextPaid,
                      status: nextPaid >= calc.total ? ('paid' as const) : ('partially_paid' as const),
                    };
                  });

                  if (!targetInv || !bankAcc) {
                    return { ...ws, invoices: nextInvoices };
                  }

                  const paymentTx: Transaction = {
                    id: `tx-inv-${Date.now()}`,
                    date: getTodayIsoDate(),
                    type: targetInv.direction === 'receivable' ? 'income' : 'expense',
                    amount,
                    currency: ws.currency,
                    sourceAccountId: targetInv.direction === 'payable' ? bankAcc.id : undefined,
                    destinationAccountId: targetInv.direction === 'receivable' ? bankAcc.id : undefined,
                    category: targetInv.direction === 'receivable' ? 'Thu công nợ hóa đơn (AR)' : 'Thanh toán nhà cung cấp (AP)',
                    description: `${targetInv.direction === 'receivable' ? 'Thu tiền' : 'Chi trả'} ${targetInv.invoiceNumber}`,
                    counterparty: targetInv.partyName,
                    referenceNumber: `PAY-${targetInv.invoiceNumber}`,
                    status: 'posted',
                    tags: ['invoice-payment'],
                  };
                  const nextAccounts = applyTransactionToAccounts(ws.accounts, paymentTx);
                  const autoJe = createJournalEntryFromTransaction(paymentTx, ws);
                  return {
                    ...ws,
                    invoices: nextInvoices,
                    accounts: nextAccounts,
                    transactions: [paymentTx, ...ws.transactions],
                    journalEntries: autoJe ? [autoJe, ...ws.journalEntries] : ws.journalEntries,
                  };
                });
                appendAudit('INVOICE_PAYMENT', targetInv?.invoiceNumber || invoiceId, `Recorded payment ${amount}`);
                notify(isVi ? 'Đã ghi nhận thanh toán hóa đơn và cập nhật sổ quỹ.' : 'Invoice payment recorded and ledger updated.');
              }}
            />
          )}

          {activeModule === 'reports' && (
            <ReportsAnalyticsView
              workspace={activeWorkspace}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              dateRange={dateRange}
              onExportCsv={handleExportCsv}
            />
          )}

          {(activeModule === 'approvals' ||
            activeModule === 'team' ||
            activeModule === 'documents' ||
            activeModule === 'audit') && (
            <GovernanceView
              section={activeModule}
              workspace={activeWorkspace}
              auditLogs={state.auditLogs}
              language={state.prefs.language}
              numberFormat={state.prefs.numberFormat}
              onActApproval={(approvalId, decision, comment) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  approvals: ws.approvals.map((apr) => {
                    if (apr.id !== approvalId) return apr;
                    return {
                      ...apr,
                      status: decision,
                      steps: apr.steps.map((st) =>
                        st.status === 'pending'
                          ? { ...st, status: decision, actedAt: `${getTodayIsoDate()} ${new Date().toTimeString().slice(0, 5)}`, comment }
                          : st
                      ),
                    };
                  }),
                }));
                appendAudit(`APPROVAL_${decision.toUpperCase()}`, approvalId, comment);
                notify(isVi ? 'Đã cập nhật trạng thái phê duyệt.' : 'Approval status updated.');
              }}
              onInviteMember={(member) => {
                const initials = member.name
                  .split(' ')
                  .slice(-2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('');
                const created: TeamMember = {
                  ...member,
                  id: `tm-${Date.now()}`,
                  avatarInitials: initials || 'NV',
                  lastActiveAt: isVi ? 'Vừa mời' : 'Invited just now',
                };
                updateActiveWorkspace((ws) => ({ ...ws, team: [...ws.team, created] }));
                appendAudit('INVITE_MEMBER', created.email, `Invited with role ${created.role}`);
                notify(isVi ? `Đã gửi lời mời tới ${created.email}.` : `Invitation sent to ${created.email}.`);
              }}
              onChangeRole={(memberId, role: TeamRole) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  team: ws.team.map((m) => (m.id === memberId ? { ...m, role } : m)),
                }));
                appendAudit('CHANGE_MEMBER_ROLE', memberId, `Updated role to ${role}`);
                notify(isVi ? 'Đã cập nhật vai trò nhân sự.' : 'Member role updated.');
              }}
              onActivateMember={(memberId) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  team: ws.team.map((m) =>
                    m.id === memberId ? { ...m, status: 'active', lastActiveAt: isVi ? 'Vừa kích hoạt' : 'Active now' } : m
                  ),
                }));
                appendAudit('ACTIVATE_MEMBER', memberId, 'Approved pending team invitation');
                notify(isVi ? 'Đã kích hoạt tài khoản thành viên.' : 'Team member activated.');
              }}
              onRemoveMember={(memberId) => {
                const target = activeWorkspace.team.find((m) => m.id === memberId);
                if (target?.role === 'owner') return;
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  team: ws.team.filter((m) => m.id !== memberId),
                }));
                appendAudit('REMOVE_MEMBER', target?.email || memberId, 'Revoked workspace member access');
                notify(isVi ? 'Đã thu hồi quyền truy cập thành viên.' : 'Member removed.');
              }}
              onUploadSampleDoc={(name) => {
                updateActiveWorkspace((ws) => ({
                  ...ws,
                  documents: [
                    {
                      id: `doc-${Date.now()}`,
                      name,
                      type: 'receipt',
                      uploadedAt: getTodayIsoDate(),
                      uploadedBy: state.user.name,
                      sizeLabel: '380 KB',
                    },
                    ...ws.documents,
                  ],
                }));
                notify(isVi ? `Đã lưu chứng từ "${name}".` : `Uploaded "${name}".`);
              }}
              onExportAuditCsv={() =>
                handleExportCsv(
                  'Quan-ly-tai-chinh-Audit-Log.csv',
                  [
                    ['Timestamp', 'Actor', 'Action', 'Resource', 'Workspace', 'Result'],
                    ...state.auditLogs.map((a) => [a.timestamp, a.actor, a.action, a.resource, a.workspaceName, a.result]),
                  ]
                )
              }
            />
          )}

          {(activeModule === 'security' || activeModule === 'settings') && (
            <SecuritySettingsView
              section={activeModule}
              user={state.user}
              workspace={activeWorkspace}
              security={state.security}
              prefs={state.prefs}
              isCloudAuth={isSupabaseConfigured}
              isAdmin={isAdminUser}
              initialSettingsSection={pendingSettingsSection}
              onConsumeInitialSection={() => setPendingSettingsSection(null)}
              budgetAllocationSlot={
                <BudgetsPlanningView
                  workspace={activeWorkspace}
                  language={state.prefs.language}
                  numberFormat={state.prefs.numberFormat}
                  dateRange={dateRange}
                  onUpdateMonthlyIncomePlan={(amount, monthKey) => {
                    updateActiveWorkspace((ws) => {
                      const key = monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : undefined;
                      return {
                        ...ws,
                        monthlyIncomePlan: amount,
                        monthlyIncomePlansByMonth: key
                          ? { ...(ws.monthlyIncomePlansByMonth || {}), [key]: amount }
                          : ws.monthlyIncomePlansByMonth,
                      };
                    });
                  }}
                  onCopyAllocationFromPreviousMonth={(targetMonthKey) => {
                    const copied = copyAllocationFromPreviousMonth(activeWorkspace, targetMonthKey);
                    updateActiveWorkspace((ws) => ({
                      ...ws,
                      monthlyIncomePlansByMonth: {
                        ...(ws.monthlyIncomePlansByMonth || {}),
                        [targetMonthKey]: copied.incomePlan,
                      },
                      monthlyBudgetsByMonth: {
                        ...(ws.monthlyBudgetsByMonth || {}),
                        [targetMonthKey]: copied.budgets,
                      },
                    }));
                    notify(
                      isVi
                        ? copied.sourceMonthKey
                          ? `Đã sao chép lương & hạn mức từ ${copied.sourceMonthKey} sang ${targetMonthKey}.`
                          : `Đã sao chép cấu hình mặc định sang ${targetMonthKey}.`
                        : `Copied allocation to ${targetMonthKey}.`,
                      'success'
                    );
                  }}
                  onUpdateCustomCategories={(categories) => {
                    updateActiveWorkspace((ws) => ({
                      ...ws,
                      customExpenseCategories: categories,
                    }));
                  }}
                  onReorderBudgetCategories={(orderedCategories) => {
                    updateActiveWorkspace((ws) => ({
                      ...ws,
                      budgetCategoryOrder: orderedCategories,
                    }));
                  }}
                  onApplyAllocationRule={(salaryBase, monthKey) => {
                    updateActiveWorkspace((ws) => {
                      const key = monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : undefined;
                      const sourceBudgets = key ? getMonthBudgets(ws, key) : ws.budgets;
                      const essentials = sourceBudgets.filter((b) => (b.expenseGroup || 'essential') === 'essential');
                      const lifestyles = sourceBudgets.filter((b) => (b.expenseGroup || 'essential') === 'lifestyle');
                      const essentialTarget = Math.round(salaryBase * 0.5);
                      const lifestyleTarget = Math.round(salaryBase * 0.3);

                      const essentialCurrentSum = essentials.reduce((s, b) => s + b.allocatedAmount, 0) || 1;
                      const lifestyleCurrentSum = lifestyles.reduce((s, b) => s + b.allocatedAmount, 0) || 1;

                      const nextBudgets = sourceBudgets.map((b) => {
                        const group = b.expenseGroup || 'essential';
                        if (group === 'essential' && essentials.length > 0) {
                          const ratio = b.allocatedAmount > 0 ? b.allocatedAmount / essentialCurrentSum : 1 / essentials.length;
                          return { ...b, allocatedAmount: Math.round((essentialTarget * ratio) / 100_000) * 100_000 };
                        }
                        if (group === 'lifestyle' && lifestyles.length > 0) {
                          const ratio = b.allocatedAmount > 0 ? b.allocatedAmount / lifestyleCurrentSum : 1 / lifestyles.length;
                          return { ...b, allocatedAmount: Math.round((lifestyleTarget * ratio) / 100_000) * 100_000 };
                        }
                        return b;
                      });
                      return {
                        ...ws,
                        monthlyIncomePlan: salaryBase,
                        budgets: key ? ws.budgets : nextBudgets,
                        monthlyIncomePlansByMonth: key
                          ? { ...(ws.monthlyIncomePlansByMonth || {}), [key]: salaryBase }
                          : ws.monthlyIncomePlansByMonth,
                        monthlyBudgetsByMonth: key
                          ? { ...(ws.monthlyBudgetsByMonth || {}), [key]: nextBudgets }
                          : ws.monthlyBudgetsByMonth,
                      };
                    });
                    notify(
                      isVi
                        ? 'Đã phân bổ 50% Thiết yếu · 30% Cá nhân · giữ lại 20% Tích lũy theo mức lương tháng.'
                        : 'Applied 50/30/20 allocation rule based on monthly salary.'
                    );
                  }}
                  onCreateBudget={(budget, monthKey) => {
                    const created: BudgetItem = { ...budget, id: `bg-${Date.now()}` };
                    updateActiveWorkspace((ws) => {
                      const key = monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : undefined;
                      if (key) {
                        const current = getMonthBudgets(ws, key);
                        return {
                          ...ws,
                          monthlyIncomePlansByMonth: {
                            ...(ws.monthlyIncomePlansByMonth || {}),
                            [key]: getMonthIncomePlan(ws, key),
                          },
                          monthlyBudgetsByMonth: {
                            ...(ws.monthlyBudgetsByMonth || {}),
                            [key]: [...current, created],
                          },
                        };
                      }
                      return { ...ws, budgets: [...ws.budgets, created] };
                    });
                    notify(isVi ? `Đã thêm hạng mục "${created.name}".` : `Category "${created.name}" added.`);
                  }}
                  onUpdateBudget={(updated, options) => {
                    updateActiveWorkspace((ws) => {
                      const key = options?.monthKey && /^\d{4}-\d{2}$/.test(options.monthKey) ? options.monthKey : undefined;
                      if (key) {
                        const current = getMonthBudgets(ws, key);
                        return {
                          ...ws,
                          monthlyIncomePlansByMonth: {
                            ...(ws.monthlyIncomePlansByMonth || {}),
                            [key]: getMonthIncomePlan(ws, key),
                          },
                          monthlyBudgetsByMonth: {
                            ...(ws.monthlyBudgetsByMonth || {}),
                            [key]: current.map((b) => (b.id === updated.id ? updated : b)),
                          },
                        };
                      }
                      return {
                        ...ws,
                        budgets: ws.budgets.map((b) => (b.id === updated.id ? updated : b)),
                      };
                    });
                    if (!options?.silent) {
                      notify(isVi ? `Đã cập nhật "${updated.name}".` : `Updated "${updated.name}".`);
                    }
                  }}
                  onDeleteBudget={(budgetId, monthKey) => {
                    updateActiveWorkspace((ws) => {
                      const key = monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : undefined;
                      if (key) {
                        const current = getMonthBudgets(ws, key);
                        return {
                          ...ws,
                          monthlyBudgetsByMonth: {
                            ...(ws.monthlyBudgetsByMonth || {}),
                            [key]: current.filter((b) => b.id !== budgetId),
                          },
                        };
                      }
                      return {
                        ...ws,
                        budgets: ws.budgets.filter((b) => b.id !== budgetId),
                      };
                    });
                    notify(isVi ? 'Đã xóa hạng mục.' : 'Category deleted.');
                  }}
                  onContributeGoal={(goalId, amount) => {
                    updateActiveWorkspace((ws) => ({
                      ...ws,
                      goals: ws.goals.map((g) => (g.id === goalId ? { ...g, currentAmount: g.currentAmount + amount } : g)),
                    }));
                    notify(isVi ? 'Đã nạp thêm vào mục tiêu tích lũy.' : 'Goal contribution recorded.');
                  }}
                  onCreateGoal={(goal) => {
                    const created: FinancialGoal = { ...goal, id: `gl-${Date.now()}` };
                    updateActiveWorkspace((ws) => ({ ...ws, goals: [...ws.goals, created] }));
                    notify(isVi ? 'Đã tạo mục tiêu tích lũy mới.' : 'Savings goal created.');
                  }}
                />
              }
              onUpdateUser={(patch) => {
                setState((prev) => ({
                  ...prev,
                  user: {
                    ...prev.user,
                    ...patch,
                    avatarInitials: patch.name ? computeInitials(patch.name) : prev.user.avatarInitials,
                  },
                }));
                if (activeUserId && !isSupabaseConfigured) {
                  setAccounts((prev) =>
                    prev.map((acc) =>
                      acc.id === activeUserId
                        ? {
                            ...acc,
                            name: patch.name ?? acc.name,
                            phone: patch.phone ?? acc.phone,
                            avatarInitials: patch.name ? computeInitials(patch.name) : acc.avatarInitials,
                          }
                        : acc
                    )
                  );
                }
                notify(isVi ? 'Đã cập nhật hồ sơ & tài khoản.' : 'Profile updated.');
              }}
              onUpdatePrefs={(patch) => {
                setGlobalPrefs((prev) => ({ ...prev, ...patch }));
                setState((prev) => ({ ...prev, prefs: { ...prev.prefs, ...patch } }));
              }}
              onUpdateWorkspace={(patch) => {
                updateActiveWorkspace((ws) => ({ ...ws, ...patch }));
                notify(isVi ? 'Đã cập nhật cài đặt không gian.' : 'Workspace settings updated.');
              }}
              onDeleteWorkspace={(workspaceId) => {
                if (state.workspaces.length <= 1) {
                  notify(isVi ? 'Phải giữ lại ít nhất 1 không gian làm việc.' : 'At least one workspace is required.', 'error');
                  return;
                }
                const remaining = state.workspaces.filter((w) => w.id !== workspaceId);
                setState((prev) => ({
                  ...prev,
                  workspaces: remaining,
                  activeWorkspaceId: remaining[0].id,
                }));
                notify(isVi ? 'Đã xóa không gian làm việc.' : 'Workspace deleted.');
              }}
              onStartMfaEnroll={async () => {
                if (!supabase) return { ok: false, error: 'Supabase not configured' };
                try {
                  const { data: existing, error: listErr } = await supabase.auth.mfa.listFactors();
                  if (listErr) return { ok: false, error: listErr.message };
                  for (const factor of existing?.totp || []) {
                    if (factor.status !== 'verified') {
                      await supabase.auth.mfa.unenroll({ factorId: factor.id });
                    }
                  }
                  const { data, error } = await supabase.auth.mfa.enroll({
                    factorType: 'totp',
                    friendlyName: 'Quản lý tài chính',
                  });
                  if (error || !data) {
                    return { ok: false, error: error?.message || 'Could not enroll MFA' };
                  }
                  return {
                    ok: true,
                    factorId: data.id,
                    qrCode: data.totp.qr_code,
                    secret: data.totp.secret,
                  };
                } catch (err) {
                  return {
                    ok: false,
                    error: err instanceof Error ? err.message : 'Could not enroll MFA',
                  };
                }
              }}
              onVerifyMfaEnroll={async (factorId, code) => {
                if (!supabase) return { ok: false, error: 'Supabase not configured' };
                const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
                if (error) {
                  return { ok: false, error: isVi ? 'Mã OTP không đúng.' : 'Invalid OTP code.' };
                }
                setState((prev) => ({ ...prev, security: { ...prev.security, mfaEnabled: true } }));
                appendAudit('MFA_ENABLED', 'Security Center', 'Verified TOTP factor');
                notify(isVi ? 'Đã bật Xác thực 2 lớp (MFA).' : '2FA enabled.');
                return { ok: true };
              }}
              onToggleMfa={async (enabled) => {
                if (!enabled && isSupabaseConfigured && supabase) {
                  const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
                  if (listErr) {
                    notify(listErr.message, 'error');
                    return;
                  }
                  for (const factor of factors?.totp || []) {
                    const { error: unenrollErr } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
                    if (unenrollErr) {
                      notify(unenrollErr.message, 'error');
                      return;
                    }
                  }
                }
                setState((prev) => ({ ...prev, security: { ...prev.security, mfaEnabled: enabled } }));
                appendAudit('MFA_TOGGLED', 'Security Center', enabled ? 'MFA Enabled' : 'MFA Disabled');
                notify(enabled ? (isVi ? 'Đã bật Xác thực 2 lớp (MFA).' : 'MFA enabled.') : isVi ? 'Đã tắt MFA.' : 'MFA disabled.');
              }}
              onUpdateSessionTimeout={(minutes) => {
                setState((prev) => ({ ...prev, security: { ...prev.security, sessionTimeoutMinutes: minutes } }));
                notify(isVi ? `Tự động khóa sau ${minutes} phút không thao tác.` : `Auto-lock set to ${minutes} minutes.`);
              }}
              onToggleBiometric={async (enabled) => {
                if (!enabled) {
                  clearBiometricCredential(state.user.email);
                  setState((prev) => ({ ...prev, security: { ...prev.security, biometricEnabled: false } }));
                  notify(isVi ? 'Đã tắt sinh trắc học.' : 'Biometrics disabled.');
                  return;
                }
                const res = await registerBiometricCredential(state.user.email, state.user.email, state.user.name);
                if (res.status === 'ok') {
                  setState((prev) => ({ ...prev, security: { ...prev.security, biometricEnabled: true } }));
                  appendAudit('BIOMETRIC_ENABLED', 'Security Center', 'WebAuthn platform authenticator registered');
                  notify(isVi ? 'Đã đăng ký và bật mở khóa Face ID / Vân tay.' : 'Biometrics registered and enabled.');
                } else {
                  setState((prev) => ({ ...prev, security: { ...prev.security, biometricEnabled: false } }));
                  notify(
                    res.message ||
                      (isVi
                        ? 'Thiết bị hoặc trình duyệt này chưa hỗ trợ đăng ký Face ID / Vân tay.'
                        : 'Biometric setup unavailable on this device.'),
                    'error'
                  );
                }
              }}
              onChangePassword={async (currentPassword, newPassword) => {
                const strength = evaluatePasswordStrength(newPassword);
                if (!strength.valid) {
                  return {
                    ok: false,
                    error: isVi
                      ? 'Mật khẩu mới cần ≥ 8 ký tự, chữ hoa, chữ thường và chữ số.'
                      : 'New password does not meet complexity requirements.',
                  };
                }
                const today = getTodayIsoDate();
                if (isSupabaseConfigured && supabase) {
                  const { error: verifyErr } = await supabase.auth.signInWithPassword({
                    email: normalizeEmail(state.user.email),
                    password: currentPassword,
                  });
                  if (verifyErr) {
                    return { ok: false, error: isVi ? 'Mật khẩu hiện tại không đúng.' : 'Current password is incorrect.' };
                  }
                  const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
                  if (updateErr) {
                    return { ok: false, error: updateErr.message };
                  }
                  setState((prev) => ({ ...prev, security: { ...prev.security, lastPasswordChange: today } }));
                  appendAudit('CHANGE_PASSWORD', state.user.email, 'Updated cloud account password');
                  notify(isVi ? 'Đã đổi mật khẩu tài khoản thành công.' : 'Account password updated.');
                  return { ok: true };
                }

                if (!currentAccount) {
                  return { ok: false, error: isVi ? 'Không tìm thấy tài khoản.' : 'Account not found.' };
                }
                const validCurr = await verifyPasswordHash(currentPassword, currentAccount.passwordHash);
                if (!validCurr) {
                  return { ok: false, error: isVi ? 'Mật khẩu hiện tại không đúng.' : 'Current password is incorrect.' };
                }
                const newHash = await hashPassword(newPassword);
                setAccounts((prev) =>
                  prev.map((acc) => (acc.id === currentAccount.id ? { ...acc, passwordHash: newHash } : acc))
                );
                setState((prev) => ({ ...prev, security: { ...prev.security, lastPasswordChange: today } }));
                appendAudit('CHANGE_PASSWORD', state.user.email, 'Updated account password');
                notify(isVi ? 'Đã đổi mật khẩu tài khoản thành công.' : 'Account password updated.');
                return { ok: true };
              }}
              onRevokeDevice={(deviceId) => {
                setState((prev) => ({
                  ...prev,
                  security: { ...prev.security, devices: prev.security.devices.filter((d) => d.id !== deviceId) },
                }));
                appendAudit('REVOKE_DEVICE_SESSION', deviceId, 'Revoked active device session');
                notify(isVi ? 'Đã thu hồi phiên đăng nhập thiết bị.' : 'Device session revoked.');
              }}
              onRequestAccountDeletion={() => {
                setState((prev) => ({ ...prev, security: { ...prev.security, deletionRequested: true } }));
                appendAudit('ACCOUNT_DELETION_REQUESTED', state.user.email, 'Submitted 30-day account deletion request');
                notify(isVi ? 'Đã ghi nhận yêu cầu xóa tài khoản.' : 'Account deletion request submitted.');
              }}
              onExportAllData={() => handleDownloadDataset('all_json')}
              onExportTransactionsCsv={() => handleDownloadDataset('transactions', 'all')}
              onExportMultiYearCsv={() => handleDownloadDataset('multi_year')}
              onSignOut={handleSignOut}
              onOpenSecurity={() => navigateTo('security')}
              onOpenAdmin={() => navigateTo('admin')}
              onBackToSettings={() => navigateTo('settings')}
              onResetWorkspaceData={() => {
                if (activeUserId && !isSupabaseConfigured) {
                  localStorage.removeItem(`${USER_STATE_PREFIX}${activeUserId}`);
                }
                if (isSupabaseConfigured && activeUserId) {
                  const cloudAcc: AuthAccountRecord = {
                    id: activeUserId,
                    name: state.user.name,
                    email: state.user.email,
                    passwordHash: '',
                    phone: state.user.phone || '',
                    avatarInitials: state.user.avatarInitials || computeInitials(state.user.name),
                    plan: state.user.plan,
                    role: state.user.role,
                    seedTemplate: 'fresh',
                  };
                  const resetState = createStateForAccount(cloudAcc, state.prefs, activeWorkspace.currency);
                  resetState.user.role = state.user.role;
                  resetState.security.mfaEnabled = state.security.mfaEnabled;
                  setState(resetState);
                  void persistCloudSnapshot(activeUserId, resetState);
                } else if (currentAccount) {
                  setState(createStateForAccount(currentAccount, state.prefs, activeWorkspace.currency));
                } else {
                  setState(createGuestPlaceholderState(state.prefs));
                }
                notify(isVi ? 'Đã làm mới sổ sách về trạng thái trống.' : 'Workspace reset to empty slate.');
              }}
              recoveryCodesRemaining={
                isSupabaseConfigured
                  ? cloudRecoveryCount
                  : (currentAccount?.recoveryCodeHashes?.length ?? 0)
              }
              onGenerateRecoveryCodes={async () => {
                const plainCodes = generateRecoveryCodes(8);
                const hashes = await hashRecoveryCodes(plainCodes);
                if (isSupabaseConfigured && activeUserId) {
                  const res = await saveCloudRecoveryCodes(activeUserId, hashes);
                  if (!res.ok) {
                    notify(res.error || (isVi ? 'Không thể lưu mã khôi phục lên Supabase.' : 'Save failed.'), 'error');
                    return [];
                  }
                  setCloudRecoveryCount(hashes.length);
                  void insertCloudAuditLog(activeUserId, 'RECOVERY_CODES_ROTATED', 'Generated 8 new backup codes');
                } else if (currentAccount) {
                  setAccounts((prev) =>
                    prev.map((a) =>
                      a.id === currentAccount.id ? { ...a, recoveryCodeHashes: hashes } : a
                    )
                  );
                }
                appendAudit('RECOVERY_CODES_ROTATED', state.user.email, 'Generated 8 new one-time backup recovery codes');
                notify(isVi ? 'Đã tạo 8 mã khôi phục dự phòng mới.' : 'Generated 8 recovery codes.', 'success');
                return plainCodes;
              }}
            />
          )}

          {activeModule === 'admin' && isAdminUser && (
            <AdminConsoleView
              language={state.prefs.language}
              currentUserId={activeUserId}
              currentUserEmail={state.user.email}
              currentUserName={state.user.name}
              localAccountsCount={accounts.length}
              localAuditLogs={state.auditLogs.map((a) => ({
                id: a.id,
                timestamp: a.timestamp,
                actorName: a.actor,
                action: a.action,
                details: a.details,
              }))}
              onSyncFromDatabase={handleManualSyncFromDatabase}
              onAnnouncementsUpdated={setAnnouncements}
              onNotify={notify}
              onBackToSettings={() => navigateTo('settings')}
            />
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Multitasking Quick Dock (Calculator + Notes + Jump) */}
      <MultitaskDock
        open={dockOpen}
        language={state.prefs.language}
        scratchpad={state.prefs.scratchpad || ''}
        recentModules={recentModules}
        isAdmin={isAdminUser}
        onClose={() => setDockOpen(false)}
        onScratchpadChange={(text) =>
          setState((prev) => ({
            ...prev,
            prefs: { ...prev.prefs, scratchpad: text },
          }))
        }
        onNavigate={(mod) => navigateTo(mod)}
        onQuickAdd={(prefill) => {
          openQuickTx('expense');
          if (prefill && prefill > 0) setQAmount(formatNumericInput(String(Math.round(prefill))));
        }}
        onNotify={notify}
      />

      {/* Mobile Floating Action Button (+) — matches screenshot 03 */}
      <button
        type="button"
        onClick={() => openQuickTx('expense')}
        aria-label={isVi ? 'Ghi Thu / Chi mới' : 'Quick Add Transaction'}
        className="md:hidden fixed right-4 bottom-[78px] z-40 w-13 h-13 rounded-[18px] bg-[var(--app-accent)] text-[#042B1E] dark:text-[#042117] shadow-[0_8px_20px_-4px_rgba(5,184,122,0.5)] flex items-center justify-center active:scale-90 transition-transform cursor-pointer no-print"
      >
        <Plus className="w-6 h-6 stroke-[2.2]" />
      </button>

      {/* Mobile Fixed Bottom Tab Bar (< md) — 5 items matching screenshot 03 */}
      <nav
        aria-label={isVi ? 'Điều hướng di động' : 'Mobile Navigation'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--app-chrome)]/95 dark:bg-[#0B110E]/95 backdrop-blur-xl border-t border-[var(--app-border)] pb-safe no-print"
      >
        <div className="grid grid-cols-5 items-center h-[64px] px-1">
          {(
            [
              { id: 'transactions', label: isVi ? 'Thu & Chi' : 'Ledger', icon: ArrowLeftRight },
              { id: 'annual_report', label: isVi ? 'Báo cáo' : 'Reports', icon: BarChart3 },
              { id: 'accounts', label: isVi ? 'Tài khoản' : 'Accounts', icon: Wallet },
              { id: 'accounting', label: isVi ? 'Sổ KT' : 'Journal', icon: BookOpen },
              { id: 'settings', label: isVi ? 'Cài đặt' : 'Settings', icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  navigateTo(item.id);
                  setMobileMoreOpen(false);
                }}
                className={`relative min-h-[52px] flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? 'text-[var(--app-accent-soft-fg)]'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <span
                  className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors ${
                    isActive ? 'bg-[var(--app-accent-soft)]' : ''
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span className={`text-[10.5px] tracking-tight whitespace-nowrap ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile "More" Drawer Sheet */}
      <Modal
        open={mobileMoreOpen}
        onClose={() => setMobileMoreOpen(false)}
        title={isVi ? 'Điều hướng Quản lý tài chính' : 'All Modules'}
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  prefs: { ...prev.prefs, language: prev.prefs.language === 'vi' ? 'en' : 'vi' },
                }))
              }
            >
              {isVi ? 'Ngôn ngữ: Tiếng Việt' : 'Language: English'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  prefs: { ...prev.prefs, theme: prev.prefs.theme === 'dark' ? 'light' : 'dark' },
                }))
              }
            >
              {state.prefs.theme === 'dark' ? (isVi ? 'Chế độ Sáng' : 'Light Mode') : isVi ? 'Đen thuần' : 'Pure Black'}
            </Button>
          </div>
          <div className="flex items-center gap-2 pb-2 border-b border-neutral-100 dark:border-neutral-900">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              icon={<Calculator className="w-3.5 h-3.5" />}
              onClick={() => {
                setMobileMoreOpen(false);
                setDockOpen(true);
              }}
            >
              {isVi ? 'Máy tính & Ghi chú' : 'Calc & Notes'}
            </Button>
            {isSupabaseConfigured && (
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                loading={syncingDb}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => {
                  setMobileMoreOpen(false);
                  void handleManualSyncFromDatabase();
                }}
              >
                {isVi ? 'Đồng bộ DB' : 'Sync DB'}
              </Button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {allActiveNavItems
              .filter((i) => !['transactions', 'annual_report', 'accounts'].includes(i.id))
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigateTo(item.id);
                    setMobileMoreOpen(false);
                  }}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border text-left text-xs font-medium flex items-center gap-2 cursor-pointer ${
                    activeModule === item.id
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
          </div>
        </div>
      </Modal>

      {/* Global Quick Transaction Modal */}
      <Modal
        open={quickTxModal.open}
        onClose={() => {
          setQuickTxModal({ ...quickTxModal, open: false });
          setQFeedback(null);
        }}
        title={
          quickTxModal.type === 'income'
            ? isVi
              ? 'Ghi thu nhập'
              : 'Add Income'
            : quickTxModal.type === 'transfer'
            ? isVi
              ? 'Chuyển nội bộ'
              : 'Transfer'
            : quickTxModal.type === 'fx_exchange'
            ? isVi
              ? 'Đổi tiền tệ (FX)'
              : 'Currency Exchange'
            : quickTxModal.type === 'loan'
            ? isVi
              ? 'Vay / Cho vay'
              : 'Loan / Lending'
            : isVi
            ? 'Ghi chi tiêu'
            : 'Add Expense'
        }
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setQuickTxModal({ ...quickTxModal, open: false });
                setQFeedback(null);
              }}
            >
              {isVi ? 'Đóng' : 'Close'}
            </Button>
            <Button variant="primary" type="submit" form="quick-tx-form">
              {isVi ? 'Lưu' : 'Save'}
            </Button>
          </>
        }
      >
        <form id="quick-tx-form" onSubmit={handleQuickTxSubmit} className="space-y-4">
          {qFeedback && (
            <div
              role={qFeedback.tone === 'error' ? 'alert' : 'status'}
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start justify-between gap-2.5 border ${
                qFeedback.tone === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-300'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {qFeedback.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                )}
                <span className="leading-relaxed">{qFeedback.message}</span>
              </div>
              <button
                type="button"
                aria-label={isVi ? 'Ẩn thông báo' : 'Dismiss'}
                onClick={() => setQFeedback(null)}
                className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {(['expense', 'income', 'transfer', 'loan', 'fx_exchange'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => {
                  setQuickTxModal({ open: true, type: tp });
                  if (tp === 'expense') setQCategory('Ăn uống & Thực phẩm');
                  if (tp === 'income') setQCategory('Lương chính thức');
                  if (tp === 'transfer') setQCategory('Chuyển khoản nội bộ');
                  if (tp === 'loan') {
                    const opt = LOAN_FLOW_OPTIONS.find((o) => o.id === qLoanKind) || LOAN_FLOW_OPTIONS[0];
                    setQCategory(opt.category);
                  }
                  if (tp === 'fx_exchange') {
                    setQCategory('Đổi tiền tệ (FX)');
                    const nextTarget: CurrencyCode = qCurrency === 'USD' ? 'VND' : 'USD';
                    setQTargetCurrency(nextTarget);
                    setQFxRate(String(getExchangeRate(qCurrency, nextTarget)));
                  }
                }}
                className={`flex-1 min-w-[60px] h-8 px-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  quickTxModal.type === tp
                    ? 'border-transparent bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                    : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                }`}
              >
                {tp === 'expense'
                  ? isVi
                    ? 'Chi'
                    : 'Out'
                  : tp === 'income'
                  ? isVi
                    ? 'Thu'
                    : 'In'
                  : tp === 'transfer'
                  ? isVi
                    ? 'Chuyển'
                    : 'Move'
                  : tp === 'loan'
                  ? isVi
                    ? 'Vay'
                    : 'Loan'
                  : isVi
                  ? 'Đổi tiền'
                  : 'FX'}
              </button>
            ))}
          </div>

          {quickTxModal.type === 'loan' && (() => {
            const activeLoanOpt = LOAN_FLOW_OPTIONS.find((o) => o.id === qLoanKind) || LOAN_FLOW_OPTIONS[0];
            const flowDescVi: Record<LoanFlowKind, string> = {
              lend: 'Tiền ra khỏi ví → tăng khoản phải thu.',
              collect_lend: 'Tiền vào ví → giảm khoản phải thu.',
              borrow: 'Tiền vào ví → tăng nợ phải trả.',
              repay_borrow: 'Tiền ra khỏi ví → giảm nợ phải trả.',
            };
            const flowDescEn: Record<LoanFlowKind, string> = {
              lend: 'Cash out → increases loan receivable.',
              collect_lend: 'Cash in → reduces loan receivable.',
              borrow: 'Cash in → increases loan liability.',
              repay_borrow: 'Cash out → reduces loan liability.',
            };
            return (
              <div className="space-y-2.5 p-3 rounded-xl bg-[var(--app-surface-muted)] dark:bg-white/[0.04] border border-[var(--app-border)]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-neutral-500 dark:text-neutral-400">
                    {isVi ? 'Loại giao dịch' : 'Loan flow'}
                  </span>
                  <span className="font-semibold text-[var(--app-accent)]">
                    {isVi ? `Đang chọn: ${activeLoanOpt.labelVi}` : `Selected: ${activeLoanOpt.labelEn}`}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {LOAN_FLOW_OPTIONS.map((opt) => {
                    const selected = qLoanKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setQLoanKind(opt.id);
                          setQCategory(opt.category);
                        }}
                        aria-pressed={selected}
                        className={`h-9 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          selected
                            ? 'border-2 border-[var(--app-accent)] bg-[var(--app-accent)]/10 text-[var(--app-accent)] font-semibold'
                            : 'bg-[var(--app-surface)] text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{isVi ? opt.labelVi : opt.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {isVi
                    ? `${flowDescVi[activeLoanOpt.id]} Không tính vào thu chi hay phân bổ lương tháng.`
                    : `${flowDescEn[activeLoanOpt.id]} Excluded from monthly salary allocation.`}
                </p>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <MoneyInput
                label={
                  quickTxModal.type === 'fx_exchange'
                    ? isVi
                      ? `Số tiền gốc (${qCurrency}) *`
                      : `Source Amount (${qCurrency}) *`
                    : isVi
                    ? `Số tiền (${qCurrency}) *`
                    : `Amount (${qCurrency}) *`
                }
                value={qAmount}
                allowDecimal={qCurrency !== 'VND' && qCurrency !== 'JPY'}
                suffix={qCurrency}
                onValueChange={(next) => {
                  setQAmount(next);
                  if (qError) setQError('');
                }}
                placeholder={qCurrency === 'VND' ? '500,000' : '100'}
                error={qError}
                autoFocus
              />
            </div>
            <SelectField
              label={isVi ? 'Đơn vị tiền' : 'Currency'}
              value={qCurrency}
              onChange={(e) => {
                const nextCurr = e.target.value as CurrencyCode;
                setQCurrency(nextCurr);
                const target =
                  quickTxModal.type === 'fx_exchange' ? qTargetCurrency : activeWorkspace.currency;
                setQFxRate(String(getExchangeRate(nextCurr, target)));
              }}
              options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
            />
          </div>

          <InputField
            label={isVi ? 'Ngày giao dịch *' : 'Transaction Date *'}
            type="date"
            value={qDate}
            onChange={(e) => setQDate(e.target.value)}
            required
          />

          {quickTxModal.type === 'fx_exchange' && (
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#121212] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SelectField
                  label={isVi ? 'Đổi sang tiền tệ' : 'Target Currency'}
                  value={qTargetCurrency}
                  onChange={(e) => {
                    const nextTarget = e.target.value as CurrencyCode;
                    setQTargetCurrency(nextTarget);
                    setQFxRate(String(getExchangeRate(qCurrency, nextTarget)));
                  }}
                  options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
                />
                <MoneyInput
                  label={isVi ? `Tỷ giá (1 ${qCurrency} → ${qTargetCurrency})` : `Rate (1 ${qCurrency} → ${qTargetCurrency})`}
                  value={qFxRate}
                  allowDecimal
                  onValueChange={setQFxRate}
                />
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-neutral-200/70 dark:border-neutral-800">
                <span className="text-neutral-500 dark:text-neutral-400">
                  {isVi ? 'Số tiền nhận được:' : 'Converted Receive:'}
                </span>
                <span className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums">
                  {formatCurrency(
                    convertCurrency(parseNumericInput(qAmount), qCurrency, qTargetCurrency, parseNumericInput(qFxRate) || undefined),
                    qTargetCurrency,
                    state.prefs.numberFormat
                  )}
                </span>
              </div>
            </div>
          )}

          {quickTxModal.type !== 'fx_exchange' && qCurrency !== activeWorkspace.currency && (
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#121212] grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <MoneyInput
                label={
                  isVi
                    ? `Tỷ giá (1 ${qCurrency} = ? ${activeWorkspace.currency})`
                    : `FX Rate (1 ${qCurrency} → ${activeWorkspace.currency})`
                }
                value={qFxRate}
                allowDecimal
                onValueChange={setQFxRate}
              />
              <div className="pb-2 text-xs flex items-center justify-between sm:justify-end gap-2">
                <span className="text-neutral-500 dark:text-neutral-400">{isVi ? 'Quy đổi:' : 'Converted:'}</span>
                <span className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums">
                  {formatCurrency(
                    convertCurrency(
                      parseNumericInput(qAmount),
                      qCurrency,
                      activeWorkspace.currency,
                      parseNumericInput(qFxRate) || undefined
                    ),
                    activeWorkspace.currency,
                    state.prefs.numberFormat
                  )}
                </span>
              </div>
            </div>
          )}

          {(quickTxModal.type === 'expense' ||
            quickTxModal.type === 'transfer' ||
            quickTxModal.type === 'fx_exchange' ||
            (quickTxModal.type === 'loan' && (qLoanKind === 'lend' || qLoanKind === 'repay_borrow'))) && (
            <div className="space-y-2 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-surface-muted)]/35 dark:bg-white/[0.02]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[var(--app-accent)]" />
                  {quickTxModal.type === 'loan'
                    ? qLoanKind === 'lend'
                      ? isVi
                        ? 'Chi tiền cho vay từ ví *'
                        : 'Lend from Wallet *'
                      : isVi
                      ? 'Trả nợ vay từ ví *'
                      : 'Repay from Wallet *'
                    : quickTxModal.type === 'expense'
                    ? isVi
                      ? 'Ví / Tài khoản thanh toán *'
                      : 'Payment Wallet / Account *'
                    : isVi
                    ? 'Từ ví / tài khoản nguồn *'
                    : 'From Wallet / Account *'}
                </span>
                <button
                  type="button"
                  onClick={() => setQQuickWalletOpen((v) => !v)}
                  className="text-xs font-medium text-[var(--app-accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  {isVi ? 'Thêm ví mới' : 'New Wallet'}
                </button>
              </div>

              {(qQuickWalletOpen || activeWorkspace.accounts.filter((a) => a.status === 'active').length === 0) && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={qQuickWalletName}
                    onChange={(e) => setQQuickWalletName(e.target.value)}
                    placeholder={isVi ? 'Tên ví (VD: Tiền mặt, Momo, VCB...)' : 'Wallet name (e.g. Cash, Bank...)'}
                    className="flex-1 h-9 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-[var(--app-surface)] text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/40"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      const createdId = handleQuickCreateAccount(qQuickWalletName);
                      if (createdId) {
                        setQSourceId(createdId);
                        if (!qDestId) setQDestId(createdId);
                      }
                      setQQuickWalletName('');
                      setQQuickWalletOpen(false);
                    }}
                  >
                    {isVi ? 'Tạo' : 'Add'}
                  </Button>
                </div>
              )}

              {activeWorkspace.accounts.filter((a) => a.status === 'active').length > 0 ? (
                <div className="flex items-center gap-2.5">
                  {(() => {
                    const activeAccs = activeWorkspace.accounts.filter((a) => a.status === 'active');
                    const picked = activeAccs.find((a) => a.id === qSourceId) || activeAccs[0];
                    return picked ? (
                      <BankBadge
                        name={picked.name}
                        institution={picked.institution}
                        type={picked.type}
                        size="sm"
                      />
                    ) : null;
                  })()}
                  <div className="flex-1 min-w-0">
                    <SelectField
                      label=""
                      aria-label={isVi ? 'Chọn ví hoặc tài khoản thanh toán' : 'Select payment wallet'}
                      value={qSourceId || activeWorkspace.accounts.filter((a) => a.status === 'active')[0]?.id || ''}
                      onChange={(e) => setQSourceId(e.target.value)}
                      options={activeWorkspace.accounts
                        .filter((a) => a.status === 'active')
                        .map((a) => ({
                          value: a.id,
                          label: `${a.name} (${a.currency}) · ${formatCurrency(a.currentBalance, a.currency, state.prefs.numberFormat)}`,
                        }))}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {isVi
                    ? 'Chưa có ví nào. Hãy nhập tên ví ở trên để tạo nhanh và chọn khi chi tiêu.'
                    : 'No wallets yet. Create one above to track balances.'}
                </p>
              )}
            </div>
          )}

          {(quickTxModal.type === 'income' ||
            quickTxModal.type === 'transfer' ||
            quickTxModal.type === 'fx_exchange' ||
            (quickTxModal.type === 'loan' && (qLoanKind === 'collect_lend' || qLoanKind === 'borrow'))) && (
            <div className="space-y-2 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[var(--app-surface-muted)]/35 dark:bg-white/[0.02]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {quickTxModal.type === 'loan'
                    ? qLoanKind === 'collect_lend'
                      ? isVi
                        ? 'Nhận tiền thu hồi vào ví *'
                        : 'Receive Repayment into Wallet *'
                      : isVi
                      ? 'Nhận tiền đi vay vào ví *'
                      : 'Deposit Borrowed Funds into Wallet *'
                    : quickTxModal.type === 'income'
                    ? isVi
                      ? 'Nhận vào ví / tài khoản *'
                      : 'Deposit Wallet / Account *'
                    : isVi
                    ? 'Sang ví / tài khoản đích *'
                    : 'To Wallet / Account *'}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                {(() => {
                  const activeAccs = activeWorkspace.accounts.filter((a) => a.status === 'active');
                  const picked = activeAccs.find((a) => a.id === qDestId) || activeAccs[0];
                  return picked ? (
                    <BankBadge
                      name={picked.name}
                      institution={picked.institution}
                      type={picked.type}
                      size="sm"
                    />
                  ) : null;
                })()}
                <div className="flex-1 min-w-0">
                  <SelectField
                    label=""
                    aria-label={isVi ? 'Chọn ví nhận tiền' : 'Select destination wallet'}
                    value={qDestId || activeWorkspace.accounts.filter((a) => a.status === 'active')[0]?.id || ''}
                    onChange={(e) => setQDestId(e.target.value)}
                    options={activeWorkspace.accounts
                      .filter((a) => a.status === 'active')
                      .map((a) => ({
                        value: a.id,
                        label: `${a.name} (${a.currency}) · ${formatCurrency(a.currentBalance, a.currency, state.prefs.numberFormat)}`,
                      }))}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quickTxModal.type === 'expense' ? (
              <SelectField
                label={isVi ? 'Danh mục' : 'Category'}
                value={PERSONAL_EXPENSE_CATEGORIES.includes(qCategory) ? qCategory : PERSONAL_EXPENSE_CATEGORIES[0]}
                onChange={(e) => setQCategory(e.target.value)}
                options={PERSONAL_EXPENSE_CATEGORIES.map((c) => ({
                  value: c,
                  label: c,
                }))}
              />
            ) : quickTxModal.type === 'income' ? (
              <SelectField
                label={isVi ? 'Nguồn thu nhập' : 'Income Source'}
                value={PERSONAL_INCOME_CATEGORIES.includes(qCategory) ? qCategory : PERSONAL_INCOME_CATEGORIES[0]}
                onChange={(e) => setQCategory(e.target.value)}
                options={PERSONAL_INCOME_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            ) : (
              <InputField
                label={isVi ? 'Danh mục' : 'Category'}
                value={qCategory}
                onChange={(e) => setQCategory(e.target.value)}
                disabled={quickTxModal.type === 'loan'}
              />
            )}
            <InputField
              label={
                quickTxModal.type === 'loan'
                  ? isVi
                    ? 'Người vay / Bên cho vay *'
                    : 'Borrower / Lender *'
                  : isVi
                  ? 'Đối tác'
                  : 'Party'
              }
              value={qCounterparty}
              onChange={(e) => setQCounterparty(e.target.value)}
              placeholder={
                quickTxModal.type === 'loan'
                  ? isVi
                    ? 'VD: Anh Nam, VPBank...'
                    : 'e.g. Alex, Bank...'
                  : quickTxModal.type === 'transfer'
                  ? 'Nội bộ'
                  : quickTxModal.type === 'fx_exchange'
                  ? 'Ngân hàng / FX'
                  : 'WinMart, Công ty...'
              }
            />
          </div>

          <InputField
            label={isVi ? 'Ghi chú (tùy chọn)' : 'Note (optional)'}
            value={qDesc}
            onChange={(e) => setQDesc(e.target.value)}
            placeholder={qCategory}
          />
        </form>
      </Modal>

      {/* Create Workspace Modal */}
      <CreateWorkspaceModal
        open={createWsOpen}
        language={state.prefs.language}
        onClose={() => setCreateWsOpen(false)}
        onCreate={(name: string, type: WorkspaceType, currency: CurrencyCode) => {
          const newWs = createCleanWorkspace({
            name,
            type,
            currency,
            ownerName: state.user.name,
            ownerEmail: state.user.email,
            ownerInitials: state.user.avatarInitials,
            monthlyIncomePlan: 0,
            isVi,
          });
          setState((prev) => ({
            ...prev,
            workspaces: [...prev.workspaces, newWs],
            activeWorkspaceId: newWs.id,
          }));
          notify(isVi ? `Đã tạo không gian "${name}".` : `Created workspace "${name}".`);
        }}
      />

      {/* Auth & 10-Step Onboarding Modal */}
      <AuthOnboardingModal
        open={authModal.open}
        initialMode={authModal.mode}
        initialAuthScreen={authModal.authScreen || 'signin'}
        language={state.prefs.language}
        onClose={() => setAuthModal({ ...authModal, open: false })}
        onCompleteAuth={(name, email) => {
          setState((prev) => ({ ...prev, user: { ...prev.user, name, email } }));
          appendAudit('USER_AUTHENTICATED', email, 'Completed sign-in / MFA verification');
          notify(isVi ? `Đã xác thực thành công: ${email}` : `Authenticated as ${email}`);
        }}
        onSignOut={() => {
          appendAudit('USER_SIGN_OUT', state.user.email, 'User signed out from current session');
          handleSignOut();
          notify(isVi ? 'Đã đăng xuất khỏi phiên làm việc.' : 'Signed out of session.', 'info');
        }}
        onCompleteOnboarding={(newWs) => {
          setState((prev) => ({
            ...prev,
            workspaces: [...prev.workspaces, newWs],
            activeWorkspaceId: newWs.id,
          }));
          setActiveModule('transactions');
          notify(isVi ? `Đã khởi tạo không gian "${newWs.name}"!` : `Created "${newWs.name}"!`);
        }}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
