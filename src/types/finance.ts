export type WorkspaceType = 'personal' | 'family' | 'freelancer' | 'business';
export type AccountingMode = 'basic' | 'advanced';
export type Language = 'vi' | 'en';
export type ThemeMode = 'light' | 'dark' | 'high-contrast';
export type CurrencyCode = 'VND' | 'USD' | 'EUR' | 'SGD' | 'JPY';

export type AccountType =
  | 'cash'
  | 'bank'
  | 'savings'
  | 'ewallet'
  | 'credit_card'
  | 'investment'
  | 'loan'
  | 'other';

export interface FinancialAccount {
  id: string;
  name: string;
  type: AccountType;
  institution: string;
  accountNumberMasked: string;
  currency: CurrencyCode;
  openingBalance: number;
  currentBalance: number;
  availableBalance: number;
  ledgerAccountCode?: string;
  status: 'active' | 'archived';
  openedAt?: string;
  lastReconciledAt?: string;
  description?: string;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'adjustment'
  | 'refund'
  | 'reversal';

export type TransactionStatus =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'posted'
  | 'reversed'
  | 'rejected';

export interface Transaction {
  id: string;
  date: string;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  sourceAccountId?: string;
  destinationAccountId?: string;
  category: string;
  description: string;
  counterparty: string;
  referenceNumber: string;
  status: TransactionStatus;
  costCenter?: string;
  project?: string;
  tags: string[];
  attachmentName?: string;
  journalEntryId?: string;
  reversedById?: string;
  isCurrentMonth?: boolean;
  originalAmount?: number;
  originalCurrency?: CurrencyCode;
  exchangeRate?: number;
  targetCurrency?: CurrencyCode;
  convertedAmount?: number;
}

export interface RecurringRule {
  id: string;
  title: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  cadence: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  nextRunDate: string;
  accountId: string;
  destinationAccountId?: string;
  category: string;
  counterparty: string;
  active: boolean;
}

export type ExpenseGroup = 'essential' | 'lifestyle' | 'savings';

export interface BudgetItem {
  id: string;
  name: string;
  category: string;
  expenseGroup?: ExpenseGroup;
  coaCode?: string;
  period: 'monthly' | 'annual';
  scope: 'category' | 'project' | 'department';
  allocatedAmount: number;
  spentAmount: number;
  alertThresholdPct: number;
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  linkedAccountId?: string;
  priority: 'high' | 'medium' | 'low';
}

export type AssetCategory =
  | 'cash'
  | 'real_estate'
  | 'vehicle'
  | 'investment'
  | 'equipment'
  | 'other';

export interface AssetItem {
  id: string;
  name: string;
  category: AssetCategory;
  acquisitionDate: string;
  acquisitionCost: number;
  carryingValue: number; // Accounting book value after depreciation
  marketValue: number;   // Estimated current market value
  accumulatedDepreciation: number;
  depreciationMethod?: 'straight_line' | 'none';
  usefulLifeMonths?: number;
  status: 'active' | 'disposed';
  notes?: string;
}

export interface LoanItem {
  id: string;
  name: string;
  lender: string;
  direction?: 'borrow' | 'lend'; // 'borrow' = Đi vay (nợ phải trả), 'lend' = Cho vay (phải thu)
  loanType: 'mortgage' | 'auto' | 'credit_line' | 'business_term' | 'personal';
  principalOriginal: number;
  principalRemaining: number;
  annualInterestRate: number; // percentage e.g. 8.5
  termMonths: number;
  monthsPaid: number;
  monthlyPayment: number;
  startDate?: string;
  nextDueDate: string;
  dueDate?: string;
  notes?: string;
  linkedAccountId?: string;
  linkedTxId?: string;
}

export interface SavingsDepositEvent {
  date: string; // YYYY-MM-DD
  type: 'open' | 'topup' | 'settle';
  amount: number;
  accountId?: string;
  linkedTxId?: string;
}

export interface SavingsDepositItem {
  id: string;
  name: string;
  bankAccountId?: string;
  bankName: string;
  principal: number;
  currency: CurrencyCode;
  annualInterestRate: number; // %/year e.g. 5.6
  termMonths: number; // 0 = non-term (không kỳ hạn)
  startDate: string; // YYYY-MM-DD
  maturityDate?: string; // YYYY-MM-DD
  autoRenew: boolean;
  earlyWithdrawRate?: number; // %/year e.g. 0.1
  status: 'active' | 'settled';
  settledAt?: string;
  settledInterest?: number;
  deductedFromBank?: boolean;
  linkedTxId?: string;
  history?: SavingsDepositEvent[];
  notes?: string;
}

export type InvestmentAssetClass =
  | 'stock'
  | 'bond'
  | 'fund'
  | 'gold'
  | 'crypto'
  | 'other';

export interface InvestmentHolding {
  id: string;
  accountId: string; // Links to FinancialAccount (type: 'investment')
  assetClass: InvestmentAssetClass;
  symbol: string;
  name: string;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  currency: CurrencyCode;
  updatedAt: string;
  notes?: string;
}

export type COACategory = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface ChartOfAccount {
  id: string;
  code: string;
  name: string;
  nameEn: string;
  category: COACategory;
  normalBalance: 'debit' | 'credit';
  isSystem: boolean;
  openingBalance: number;
}

export interface JournalLine {
  id: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  currency: CurrencyCode;
  description: string;
  costCenter?: string;
  project?: string;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  transactionDate: string;
  postingDate: string;
  periodId: string;
  description: string;
  reference: string;
  status: 'draft' | 'posted' | 'reversed';
  isAdjusting?: boolean;
  reversedEntryId?: string;
  lines: JournalLine[];
}

export interface AccountingPeriod {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  status: 'open' | 'closed';
  closedAt?: string;
  closedBy?: string;
}

export type InvoiceStatus =
  | 'draft'
  | 'sent'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled';

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRatePct: number;
}

export interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  direction: 'receivable' | 'payable';
  partyName: string;
  partyEmail: string;
  partyTaxId?: string;
  issueDate: string;
  dueDate: string;
  discountAmount: number;
  paidAmount: number;
  status: InvoiceStatus;
  lines: InvoiceLineItem[];
  notes?: string;
}

export type TeamRole =
  | 'owner'
  | 'admin'
  | 'accountant'
  | 'approver'
  | 'employee'
  | 'auditor'
  | 'viewer';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  title: string;
  role: TeamRole;
  department: string;
  status: 'active' | 'pending' | 'suspended';
  lastActiveAt: string;
  avatarInitials: string;
}

export interface ApprovalStep {
  stepNumber: number;
  approverName: string;
  role: TeamRole;
  status: 'pending' | 'approved' | 'rejected' | 'changes_requested';
  actedAt?: string;
  comment?: string;
}

export interface ApprovalRequest {
  id: string;
  referenceCode: string;
  requesterName: string;
  requesterDepartment: string;
  title: string;
  amount: number;
  accountName: string;
  category: string;
  purpose: string;
  submittedAt: string;
  attachmentName?: string;
  status: 'pending' | 'approved' | 'rejected' | 'changes_requested';
  steps: ApprovalStep[];
}

export interface DocumentItem {
  id: string;
  name: string;
  type: 'invoice_pdf' | 'receipt' | 'bank_statement' | 'contract' | 'tax_filing';
  uploadedAt: string;
  uploadedBy: string;
  sizeLabel: string;
  linkedRef?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  resource: string;
  workspaceName: string;
  result: 'success' | 'blocked' | 'warning';
  reference: string;
  details: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'budget' | 'approval' | 'invoice' | 'security' | 'accounting';
  timestamp: string;
  read: boolean;
}

export interface TrustedDevice {
  id: string;
  deviceName: string;
  platform: 'macOS Web' | 'iOS App' | 'Android App' | 'Windows Web';
  location: string;
  lastActive: string;
  current: boolean;
}

export interface LoginHistoryEntry {
  id: string;
  timestamp: string;
  device: string;
  location: string;
  method: string;
  status: 'success' | 'blocked';
}

export interface SecurityState {
  mfaEnabled: boolean;
  mfaMethod: 'authenticator' | 'sms';
  biometricEnabled: boolean;
  lastPasswordChange: string;
  sessionTimeoutMinutes: number;
  devices: TrustedDevice[];
  loginHistory?: LoginHistoryEntry[];
  deletionRequested: boolean;
}

export interface WorkspaceData {
  id: string;
  name: string;
  type: WorkspaceType;
  currency: CurrencyCode;
  country: string;
  timezone: string;
  accountingMode: AccountingMode;
  fiscalYearStartMonth: number;
  monthlyIncomePlan?: number;
  monthlyIncomePlansByMonth?: Record<string, number>;
  monthlyBudgetsByMonth?: Record<string, BudgetItem[]>;
  completedBudgetCategoriesByMonth?: Record<string, Record<string, string>>;
  customExpenseCategories?: string[];
  budgetCategoryOrder?: string[];
  accounts: FinancialAccount[];
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  budgets: BudgetItem[];
  goals: FinancialGoal[];
  assets: AssetItem[];
  loans: LoanItem[];
  savingsDeposits?: SavingsDepositItem[];
  investmentHoldings?: InvestmentHolding[];
  chartOfAccounts: ChartOfAccount[];
  journalEntries: JournalEntry[];
  periods: AccountingPeriod[];
  invoices: InvoiceItem[];
  team: TeamMember[];
  approvals: ApprovalRequest[];
  documents: DocumentItem[];
}

export type DateRangeFilter = string; // e.g. '2026-12', '2026-11', '2026-Q4', '2026', '2025', 'years'

export type ActiveModule =
  | 'overview'
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'shopping'
  | 'annual_report'
  | 'assets_liabilities'
  | 'accounting'
  | 'invoices'
  | 'reports'
  | 'approvals'
  | 'team'
  | 'documents'
  | 'audit'
  | 'security'
  | 'admin'
  | 'settings';

export type SubscriptionPlanId = 'free' | 'personal_pro' | 'business' | 'enterprise';

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  avatarInitials: string;
  plan: SubscriptionPlanId;
  role?: 'user' | 'admin';
  roleTitle?: string;
  bio?: string;
  avatarColor?: string;
  avatarUrl?: string;
  timezone?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  termsAcceptedAt?: string;
  termsVersion?: string;
}

export interface AuthAccountRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  avatarInitials: string;
  plan: SubscriptionPlanId;
  role?: 'user' | 'admin';
  avatarUrl?: string;
  language?: Language;
  timezone?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  termsAcceptedAt?: string;
  termsVersion?: string;
  recoveryCodeHashes?: string[];
  seedTemplate?: 'quan' | 'lananh' | 'fresh';
}

export type ColorTemplateId =
  | 'pure'
  | 'mono'
  | 'dark_oled'
  | 'christmas'
  | 'tet'
  | 'warm_linen'
  | 'emerald_private'
  | 'executive_slate'
  | 'amber_gold';

export type WallpaperPresetId =
  | 'none'
  | 'soft_grid'
  | 'aurora'
  | 'linen'
  | 'ocean'
  | 'lavender'
  | 'sunset';

export type SurfaceToneId = 'neutral' | 'cool' | 'warm' | 'mint';

export type FontFamilyId =
  | 'plus_jakarta'
  | 'be_vietnam'
  | 'dm_sans'
  | 'manrope'
  | 'lora'
  | 'ibm_plex';

export type FontScaleId = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface AppPreferences {
  language: Language;
  theme: ThemeMode;
  timezone?: string;
  numberFormat: 'vi-VN' | 'en-US';
  dateFormat: 'DD/MM/YYYY' | 'YYYY-MM-DD';
  showDemoBanner: boolean;
  enableBusinessAddon: boolean;
  hideAmounts?: boolean;
  colorTemplate?: ColorTemplateId;
  wallpaperPreset?: WallpaperPresetId;
  surfaceTone?: SurfaceToneId;
  fontFamily?: FontFamilyId;
  fontScale?: FontScaleId;
  sidebarCollapsed?: boolean;
  scratchpad?: string;
}
