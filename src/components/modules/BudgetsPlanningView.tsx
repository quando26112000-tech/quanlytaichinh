import React, { useState } from 'react';
import { CheckCircle2, Copy, Edit3, GripVertical, Plus, RotateCcw, Sparkles, Target, Trash2 } from 'lucide-react';
import type { BudgetItem, DateRangeFilter, ExpenseGroup, FinancialGoal, Language, WorkspaceData } from '../../types/finance';
import {
  STARTER_LIFE_BUDGETS,
  buildMonthlyAllocationRows,
  computeMonthlyAllocationSummary,
  findPreviousConfiguredMonth,
  formatCurrency,
  getAvailableMonths,
  getCurrentYear,
  getCurrentYearMonth,
  getMergedExpenseCategories,
  getMonthBudgets,
  reorderAllocationCategoryKeys,
} from '../../utils/accounting';
import { Button, Card, ConfirmDialog, DropdownSelect, InfoHint, InputField, Modal, MoneyInput, SelectField } from '../ui/Primitives';
import { formatNumericInput, numberToInputString, parseNumericInput } from '../../utils/numberInput';
import { EmptyState } from '../ui/StateViews';

interface BudgetsPlanningViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  dateRange?: DateRangeFilter;
  onUpdateMonthlyIncomePlan?: (amount: number, monthKey?: string) => void;
  onApplyAllocationRule?: (salaryBase: number, monthKey?: string) => void;
  onCopyAllocationFromPreviousMonth?: (targetMonthKey: string) => void;
  onUpdateCustomCategories?: (categories: string[]) => void;
  onReorderBudgetCategories?: (orderedCategories: string[]) => void;
  onCreateBudget: (budget: Omit<BudgetItem, 'id'>, monthKey?: string) => void;
  onUpdateBudget?: (budget: BudgetItem, options?: { silent?: boolean; monthKey?: string }) => void;
  onDeleteBudget?: (budgetId: string, monthKey?: string) => void;
  onContributeGoal: (goalId: string, amount: number) => void;
  onCreateGoal: (goal: Omit<FinancialGoal, 'id'>) => void;
}

const PRESET_ALLOCATION_PCT: { keywords: string[]; pct: number }[] = [
  { keywords: ['nhà', 'housing', 'thuê'], pct: 35 },
  { keywords: ['ăn', 'thực phẩm', 'food', 'dining'], pct: 15 },
  { keywords: ['di chuyển', 'xăng', 'transport'], pct: 7 },
  { keywords: ['tiện ích', 'điện', 'nước', 'internet', 'utilities'], pct: 5 },
  { keywords: ['giáo dục', 'học', 'education'], pct: 8 },
  { keywords: ['sức khỏe', 'y tế', 'thể thao', 'health'], pct: 5 },
  { keywords: ['khác', 'other', 'cá nhân'], pct: 5 },
];

export const BudgetsPlanningView: React.FC<BudgetsPlanningViewProps> = ({
  workspace,
  language,
  numberFormat,
  dateRange = getCurrentYearMonth(),
  onUpdateMonthlyIncomePlan,
  onApplyAllocationRule,
  onCopyAllocationFromPreviousMonth,
  onUpdateCustomCategories,
  onReorderBudgetCategories,
  onCreateBudget,
  onUpdateBudget,
  onDeleteBudget,
  onContributeGoal,
  onCreateGoal,
}) => {
  const isVi = language === 'vi';
  const [periodFilter, setPeriodFilter] = useState<'all' | 'monthly' | 'annual'>('all');
  const [budgetModal, setBudgetModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [deleteBudgetTarget, setDeleteBudgetTarget] = useState<BudgetItem | null>(null);
  const [goalModal, setGoalModal] = useState(false);
  const [isCustomCategoryMode, setIsCustomCategoryMode] = useState(false);
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: 'amount' | 'pct';
    value: string;
  } | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const effectiveMonthRange =
    dateRange.includes('-') && dateRange.length === 7
      ? dateRange
      : getAvailableMonths(workspace)[0] || getCurrentYearMonth();

  const mergedCategories = getMergedExpenseCategories(workspace);
  const prevConfiguredMonth = findPreviousConfiguredMonth(workspace, effectiveMonthRange);

  const allocation = computeMonthlyAllocationSummary(workspace, effectiveMonthRange);
  const numericSalary = allocation.incomeActual;
  const liveAllocation = allocation;

  const [bName, setBName] = useState(mergedCategories[0] || '');
  const [bGroup, setBGroup] = useState<ExpenseGroup>('essential');
  const [bPeriod, setBPeriod] = useState<'monthly' | 'annual'>('monthly');
  const [bAmount, setBAmount] = useState('5,000,000');
  const [budgetError, setBudgetError] = useState('');

  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('100,000,000');
  const [gDate, setGDate] = useState(`${Number(getCurrentYear()) + 1}-12-31`);
  const [goalError, setGoalError] = useState('');

  const filteredItems = buildMonthlyAllocationRows(workspace, effectiveMonthRange, periodFilter);

  const openCreateBudget = () => {
    if (budgetModal && !editingBudget) {
      setBudgetModal(false);
      return;
    }
    setEditingBudget(null);
    setBName(mergedCategories[0] || '');
    setIsCustomCategoryMode(false);
    setBGroup('essential');
    setBPeriod('monthly');
    setBAmount('5,000,000');
    setBudgetError('');
    setBudgetModal(true);
  };

  const openEditBudget = (b: BudgetItem) => {
    setEditingBudget(b);
    setBName(b.name);
    setIsCustomCategoryMode(!mergedCategories.includes(b.name));
    setBGroup(b.expenseGroup || 'essential');
    setBPeriod(b.period);
    setBAmount(numberToInputString(b.allocatedAmount));
    setBudgetError('');
    setBudgetModal(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = bName.trim();
    if (!cleanName) {
      setBudgetError(isVi ? 'Chọn hoặc nhập tên danh mục.' : 'Category name is required.');
      return;
    }
    const amt = parseNumericInput(bAmount);
    if (!amt || amt <= 0) {
      setBudgetError(isVi ? 'Hạn mức phải > 0.' : 'Limit must be positive.');
      return;
    }

    if (
      isCustomCategoryMode &&
      onUpdateCustomCategories &&
      !mergedCategories.some((c) => c.toLowerCase() === cleanName.toLowerCase())
    ) {
      onUpdateCustomCategories([cleanName, ...(workspace.customExpenseCategories || [])]);
    }

    if (editingBudget && onUpdateBudget) {
      onUpdateBudget(
        {
          ...editingBudget,
          name: cleanName,
          category: cleanName,
          expenseGroup: bGroup,
          period: bPeriod,
          allocatedAmount: amt,
        },
        { monthKey: effectiveMonthRange }
      );
    } else {
      onCreateBudget(
        {
          name: cleanName,
          category: cleanName,
          expenseGroup: bGroup,
          period: bPeriod,
          scope: 'category',
          allocatedAmount: amt,
          spentAmount: 0,
          alertThresholdPct: 85,
        },
        effectiveMonthRange
      );
    }
    setBudgetModal(false);
    setEditingBudget(null);
    setBName(mergedCategories[0] || '');
    setIsCustomCategoryMode(false);
    setBudgetError('');
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gName.trim()) {
      setGoalError(isVi ? 'Nhập tên mục tiêu.' : 'Goal name is required.');
      return;
    }
    const targetAmt = parseNumericInput(gTarget);
    if (!targetAmt || targetAmt <= 0) {
      setGoalError(isVi ? 'Số tiền phải > 0.' : 'Target must be positive.');
      return;
    }
    onCreateGoal({
      name: gName.trim(),
      targetAmount: targetAmt,
      currentAmount: 0,
      targetDate: gDate,
      priority: 'medium',
    });
    setGoalModal(false);
    setGName('');
    setGoalError('');
  };

  const handleAmountChange = (budget: BudgetItem, raw: string) => {
    const formatted = formatNumericInput(raw);
    setEditingCell({ id: budget.id, field: 'amount', value: formatted });
    if (formatted.trim() === '') return;
    const num = parseNumericInput(formatted);
    if (!Number.isFinite(num) || num < 0) return;
    if (budget.id.startsWith('virtual-starter-')) {
      onCreateBudget(
        {
          name: budget.name,
          category: budget.category,
          expenseGroup: budget.expenseGroup,
          period: 'monthly',
          scope: 'category',
          allocatedAmount: Math.round(num),
          spentAmount: 0,
          alertThresholdPct: 85,
        },
        effectiveMonthRange
      );
      setEditingCell(null);
      return;
    }
    if (!onUpdateBudget) return;
    onUpdateBudget({ ...budget, allocatedAmount: Math.round(num) }, { silent: true, monthKey: effectiveMonthRange });
  };

  const handlePctChange = (budget: BudgetItem, raw: string) => {
    setEditingCell({ id: budget.id, field: 'pct', value: raw });
    if (raw.trim() === '') return;
    const pct = Number(raw);
    if (!Number.isFinite(pct) || pct < 0 || numericSalary <= 0) return;
    const newAmount = Math.round((numericSalary * pct) / 100);
    if (budget.id.startsWith('virtual-starter-')) {
      onCreateBudget(
        {
          name: budget.name,
          category: budget.category,
          expenseGroup: budget.expenseGroup,
          period: 'monthly',
          scope: 'category',
          allocatedAmount: newAmount,
          spentAmount: 0,
          alertThresholdPct: 85,
        },
        effectiveMonthRange
      );
      setEditingCell(null);
      return;
    }
    if (!onUpdateBudget) return;
    onUpdateBudget({ ...budget, allocatedAmount: newAmount }, { silent: true, monthKey: effectiveMonthRange });
  };

  const applyPresetPercentages = () => {
    if (!onUpdateBudget || numericSalary <= 0) return;
    getMonthBudgets(workspace, effectiveMonthRange).forEach((b) => {
      const lower = b.category.toLowerCase();
      const matched = PRESET_ALLOCATION_PCT.find((rule) =>
        rule.keywords.some((kw) => lower.includes(kw))
      );
      const pct = matched ? matched.pct : 5;
      onUpdateBudget(
        { ...b, allocatedAmount: Math.round((numericSalary * pct) / 100) },
        { silent: true, monthKey: effectiveMonthRange }
      );
    });
  };

  const handleLoadStarterLifeBudgets = () => {
    const existingNames = new Set(
      getMonthBudgets(workspace, effectiveMonthRange).map((b) => b.category.toLowerCase())
    );
    STARTER_LIFE_BUDGETS.forEach((tpl) => {
      if (existingNames.has(tpl.category.toLowerCase())) return;
      onCreateBudget(
        {
          name: tpl.name,
          category: tpl.category,
          expenseGroup: tpl.expenseGroup,
          period: 'monthly',
          scope: 'category',
          allocatedAmount: numericSalary > 0 ? Math.round((numericSalary * tpl.defaultPct) / 100) : 0,
          spentAmount: 0,
          alertThresholdPct: 85,
        },
        effectiveMonthRange
      );
    });
  };

  const monthTitle =
    effectiveMonthRange.includes('-') && effectiveMonthRange.length === 7
      ? isVi
        ? `Tháng ${Number(effectiveMonthRange.split('-')[1])}/${effectiveMonthRange.split('-')[0]}`
        : effectiveMonthRange
      : effectiveMonthRange;

  const totalPctFormatted =
    numericSalary > 0
      ? Number(((liveAllocation.totalAllocated / numericSalary) * 100).toFixed(1))
      : 0;
  const savingsPctFormatted = Math.max(0, Number((100 - totalPctFormatted).toFixed(1)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-semibold text-neutral-950 dark:text-white tracking-tight">
            {isVi ? `Phân bổ lương · ${monthTitle}` : `Salary Allocation · ${monthTitle}`}
          </h1>
          <InfoHint
            text={
              isVi
                ? 'Bảng thiết lập hạn mức theo tháng. Nhập Số tiền hoặc % Lương, cột còn lại tự động tính theo mức lương tháng.'
                : 'Enter either an amount or % of salary; the opposite column updates automatically.'
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCopyAllocationFromPreviousMonth && (
            <Button
              variant="outline"
              size="sm"
              icon={<Copy className="w-3.5 h-3.5" />}
              onClick={() => onCopyAllocationFromPreviousMonth(effectiveMonthRange)}
              title={
                prevConfiguredMonth
                  ? isVi ? `Copy từ tháng ${prevConfiguredMonth}` : `Copy from ${prevConfiguredMonth}`
                  : isVi ? 'Copy từ cấu hình hiện tại' : 'Copy from previous'
              }
            >
              {isVi ? 'Copy từ tháng trước' : 'Copy prev month'}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            icon={<Target className="w-4 h-4" />}
            onClick={() => {
              setGoalError('');
              setGoalModal(true);
            }}
          >
            {isVi ? 'Mục tiêu' : 'New Goal'}
          </Button>
          <Button variant={budgetModal && !editingBudget ? 'secondary' : 'primary'} size="sm" icon={<Plus className="w-4 h-4" />} onClick={openCreateBudget}>
            {budgetModal && !editingBudget
              ? isVi ? 'Đóng' : 'Close'
              : isVi ? 'Thêm danh mục' : 'Add Category'}
          </Button>
        </div>
      </div>

      {/* Inline Accordion Add/Edit Category Form */}
      {budgetModal && (
        <section className="rounded-[10px] bg-[var(--app-surface)] dark:bg-[#0D0E12] p-4 border border-[var(--app-border)] shadow-[var(--app-card-shadow)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {editingBudget
                ? isVi ? `Sửa danh mục "${editingBudget.name}"` : `Edit "${editingBudget.name}"`
                : isVi ? `Thêm danh mục hạn mức (${monthTitle})` : `Add category (${monthTitle})`}
            </h2>
            <button
              type="button"
              onClick={() => {
                setBudgetModal(false);
                setEditingBudget(null);
              }}
              className="text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              {isVi ? 'Đóng' : 'Close'}
            </button>
          </div>
          <form onSubmit={handleSaveBudget} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4 space-y-1.5">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                {isVi ? 'Danh mục (chọn gợi ý hoặc tạo mới)' : 'Category'}
              </label>
              <DropdownSelect
                fullWidth
                value={isCustomCategoryMode ? '__custom__' : bName}
                onChange={(val) => {
                  if (val === '__custom__') {
                    setIsCustomCategoryMode(true);
                    setBName('');
                  } else {
                    setIsCustomCategoryMode(false);
                    setBName(val);
                  }
                  if (budgetError) setBudgetError('');
                }}
                options={[
                  ...mergedCategories.map((c) => ({ value: c, label: c })),
                  { value: '__custom__', label: isVi ? '+ Tạo danh mục mới...' : '+ Create new category...' },
                ]}
              />
              {isCustomCategoryMode && (
                <input
                  type="text"
                  autoFocus
                  value={bName}
                  onChange={(e) => {
                    setBName(e.target.value);
                    if (budgetError) setBudgetError('');
                  }}
                  placeholder={isVi ? 'Nhập tên danh mục mới...' : 'Enter new category name...'}
                  className="w-full min-h-[40px] px-3 py-1.5 text-[16px] sm:text-sm rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/50"
                />
              )}
              {budgetError && <p className="text-xs text-rose-600 dark:text-rose-400">{budgetError}</p>}
            </div>

            <div className="lg:col-span-2">
              <SelectField
                label={isVi ? 'Nhóm' : 'Group'}
                value={bGroup}
                onChange={(e) => setBGroup(e.target.value as ExpenseGroup)}
                options={[
                  { value: 'essential', label: isVi ? 'Thiết yếu' : 'Essential' },
                  { value: 'lifestyle', label: isVi ? 'Cá nhân' : 'Lifestyle' },
                  { value: 'savings', label: isVi ? 'Tích lũy' : 'Savings' },
                ]}
              />
            </div>

            <div className="lg:col-span-2">
              <SelectField
                label={isVi ? 'Chu kỳ' : 'Period'}
                value={bPeriod}
                onChange={(e) => setBPeriod(e.target.value as 'monthly' | 'annual')}
                options={[
                  { value: 'monthly', label: isVi ? 'Hằng tháng' : 'Monthly' },
                  { value: 'annual', label: isVi ? 'Hằng năm' : 'Annual' },
                ]}
              />
            </div>

            <div className="lg:col-span-2">
              <MoneyInput
                label={isVi ? `Số tiền (${workspace.currency})` : `Amount (${workspace.currency})`}
                value={bAmount}
                onValueChange={(val) => {
                  setBAmount(val);
                  if (budgetError) setBudgetError('');
                }}
                suffix={workspace.currency}
              />
            </div>

            <div className="lg:col-span-2 flex items-center gap-2">
              <Button variant="primary" type="submit" className="w-full h-[44px] sm:h-[42px]">
                {editingBudget ? (isVi ? 'Cập nhật' : 'Update') : isVi ? 'Lưu danh mục' : 'Save'}
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Salary Allocation Summary Strip */}
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          <div className="p-3 rounded-xl bg-[var(--app-surface-muted)] flex flex-col justify-between">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Lương tháng (Cố định)' : 'Monthly Salary (Fixed)'}
              </p>
              <InfoHint
                text={
                  isVi
                    ? 'Chỉ tự động cộng mục "Lương chính thức" + "Thưởng & KPI" đã ghi trong Sổ Thu & Chi tháng này. Các khoản thu nhập khác không tính vào phân bổ lương.'
                    : 'Automatically sums only "Official Salary" + "Bonus & KPI" recorded in this month. Other income categories are excluded.'
                }
              />
            </div>
            <p
              id="salary-base-readonly"
              className="text-lg font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1"
            >
              {formatCurrency(liveAllocation.incomeActual, workspace.currency, numberFormat)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              {isVi ? 'Lương chính thức + Thưởng & KPI' : 'Salary + Bonus & KPI only'}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[var(--app-surface-muted)] flex flex-col justify-between">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Tổng phân bổ' : 'Total Allocated'}
            </p>
            <p className="text-lg font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
              {formatCurrency(liveAllocation.totalAllocated, workspace.currency, numberFormat)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
              {totalPctFormatted}% {isVi ? 'lương' : 'salary'}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[var(--app-surface-muted)] flex flex-col justify-between">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? `Đã chi (${monthTitle})` : `Spent (${monthTitle})`}
            </p>
            <p className="text-lg font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
              {formatCurrency(liveAllocation.actualExpenses, workspace.currency, numberFormat)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
              {isVi ? 'Còn:' : 'Left:'}{' '}
              {formatCurrency(
                liveAllocation.totalAllocated - liveAllocation.actualExpenses,
                workspace.currency,
                numberFormat
              )}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[var(--app-surface-muted)] flex flex-col justify-between">
            <div className="flex items-center gap-1">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Tiết kiệm dự kiến' : 'Unallocated Savings'}
              </p>
              <InfoHint
                text={
                  isVi
                    ? 'Phần thu nhập còn lại sau khi trừ tổng các hạn mức đã chia.'
                    : 'Remaining income after subtracting total allocated caps.'
                }
              />
            </div>
            <p
              className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                liveAllocation.unallocatedAmount >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatCurrency(liveAllocation.unallocatedAmount, workspace.currency, numberFormat)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
              {liveAllocation.unallocatedAmount >= 0
                ? `${savingsPctFormatted}% ${isVi ? 'lương' : 'salary'}`
                : isVi
                ? 'Vượt mức lương'
                : 'Exceeds salary'}
            </p>
          </div>
        </div>
      </Card>

      {/* Borderless 3-Column Bidirectional Setup Table */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
              {isVi ? 'Bảng thiết lập tỷ lệ phân bổ' : 'Allocation Setup Table'}
            </h2>
            <InfoHint
              text={
                isVi
                  ? 'Chỉnh sửa trực tiếp cột Tiền hoặc cột %, hệ thống tự động quy đổi hai chiều theo Lương tháng.'
                  : 'Edit either amount or percentage directly to recalculate in real time.'
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={applyPresetPercentages}
            >
              {isVi ? 'Mẫu chuẩn %' : 'Preset %'}
            </Button>
            {onApplyAllocationRule && (
              <Button
                variant="outline"
                size="sm"
                icon={<Sparkles className="w-3.5 h-3.5" />}
                onClick={() => onApplyAllocationRule(numericSalary)}
              >
                {isVi ? 'Mẫu 50/30/20' : '50/30/20'}
              </Button>
            )}
            <DropdownSelect
              size="sm"
              value={periodFilter}
              onChange={(val) => setPeriodFilter(val as 'all' | 'monthly' | 'annual')}
              ariaLabel={isVi ? 'Chu kỳ' : 'Period'}
              options={[
                { value: 'all', label: isVi ? 'Tất cả' : 'All' },
                { value: 'monthly', label: isVi ? 'Hằng tháng' : 'Monthly' },
                { value: 'annual', label: isVi ? 'Hằng năm' : 'Annual' },
              ]}
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            title={isVi ? 'Chưa có danh mục phân bổ' : 'No allocation categories'}
            description={
              isVi
                ? 'Tạo nhanh các mục chi phí đời sống cơ bản (Tiền nhà, Điện, Nước, Ăn uống, Shopping...).'
                : 'Quickly load everyday living categories to start allocating.'
            }
            actionLabel={isVi ? 'Tạo danh mục cơ bản' : 'Load Starter Categories'}
            onAction={handleLoadStarterLifeBudgets}
          />
        ) : (
          <div className="space-y-2">
            {/* Desktop header */}
            <div className="hidden md:grid md:grid-cols-12 items-center gap-3 px-2 pb-2 border-b border-neutral-200/70 dark:border-neutral-800/80 text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
              <div className="col-span-4">{isVi ? 'Danh mục' : 'Category'}</div>
              <div className="col-span-4 flex items-center gap-2.5">
                <span className="w-[104px] text-right shrink-0">{isVi ? 'Thực chi' : 'Spent'}</span>
                <span className="flex-1">{isVi ? 'Tiến độ / % hạn mức' : 'Progress'}</span>
              </div>
              <div className="col-span-2 text-right">{isVi ? `Hạn mức (${workspace.currency})` : 'Limit'}</div>
              <div className="col-span-2 text-right">{isVi ? '% Lương' : '% Salary'}</div>
            </div>

            <div
              className="divide-y divide-neutral-100/80 dark:divide-neutral-900"
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOverIdx(null);
                }
              }}
            >
              {filteredItems.map((item, rowIdx) => {
                const {
                  budget: b,
                  actualSpentInMonth,
                  utilizationPct,
                  isOverBudget: isOver,
                } = item;

                const commitReorder = (fromIdx: number, toIdx: number) => {
                  if (!onReorderBudgetCategories || fromIdx === toIdx) return;
                  const allCurrentRows = buildMonthlyAllocationRows(workspace, effectiveMonthRange, 'all');
                  const allKeys = allCurrentRows.map((r) => r.budget.category);
                  const fromKey = filteredItems[fromIdx]?.budget.category;
                  const toKey = filteredItems[toIdx]?.budget.category;
                  if (!fromKey || !toKey) return;
                  const fullFrom = allKeys.findIndex((k) => k.toLowerCase() === fromKey.toLowerCase());
                  const fullTo = allKeys.findIndex((k) => k.toLowerCase() === toKey.toLowerCase());
                  if (fullFrom === -1 || fullTo === -1) return;
                  onReorderBudgetCategories(reorderAllocationCategoryKeys(allKeys, fullFrom, fullTo));
                };

                const computedPct =
                  numericSalary > 0
                    ? Number(((b.allocatedAmount / numericSalary) * 100).toFixed(1))
                    : 0;

                const amountDisplay =
                  editingCell?.id === b.id && editingCell.field === 'amount'
                    ? editingCell.value
                    : numberToInputString(b.allocatedAmount);

                const pctDisplay =
                  editingCell?.id === b.id && editingCell.field === 'pct'
                    ? editingCell.value
                    : String(computedPct);

                const barWidth = Math.min(100, Math.max(0, utilizationPct));
                const isDraggingThis = draggingIdx === rowIdx;
                const isDropTarget = dragOverIdx === rowIdx && draggingIdx !== null && draggingIdx !== rowIdx;

                return (
                  <div
                    key={b.id}
                    data-alloc-row-index={rowIdx}
                    data-alloc-category={b.category}
                    draggable={Boolean(onReorderBudgetCategories)}
                    onDragStart={(e) => {
                      if (!onReorderBudgetCategories) return;
                      const targetEl = e.target as HTMLElement | null;
                      const isHandle = Boolean(targetEl?.closest('[data-drag-handle]'));
                      if (!isHandle && (targetEl?.tagName === 'INPUT' || targetEl?.tagName === 'BUTTON' || targetEl?.closest('input, button'))) {
                        e.preventDefault();
                        return;
                      }
                      setDraggingIdx(rowIdx);
                      setDragOverIdx(rowIdx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(rowIdx));
                    }}
                    onDragOver={(e) => {
                      if (!onReorderBudgetCategories || draggingIdx === null) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverIdx !== rowIdx) setDragOverIdx(rowIdx);
                    }}
                    onDrop={(e) => {
                      if (!onReorderBudgetCategories) return;
                      e.preventDefault();
                      const rawFrom = e.dataTransfer.getData('text/plain');
                      const from = draggingIdx !== null ? draggingIdx : Number(rawFrom);
                      if (Number.isFinite(from) && from !== rowIdx) {
                        commitReorder(from, rowIdx);
                      }
                      setDraggingIdx(null);
                      setDragOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDraggingIdx(null);
                      setDragOverIdx(null);
                    }}
                    className={`group py-2.5 px-1 sm:px-2 rounded-[8px] transition-all flex flex-col md:grid md:grid-cols-12 md:items-center gap-2 md:gap-3 ${
                      isDraggingThis
                        ? 'opacity-50 bg-[var(--app-surface-muted)] dark:bg-white/[0.08]'
                        : 'hover:bg-neutral-50/80 dark:hover:bg-white/[0.03]'
                    } ${
                      isDropTarget
                        ? draggingIdx! < rowIdx
                          ? 'border-b-2 !border-b-[var(--app-accent)]'
                          : 'border-t-2 !border-t-[var(--app-accent)]'
                        : ''
                    }`}
                  >
                    {/* Row part 1: Drag Handle + Category Name + actions */}
                    <div className="md:col-span-4 flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {onReorderBudgetCategories && (
                          <button
                            type="button"
                            data-drag-handle="true"
                            aria-label={`${isVi ? 'Kéo để sắp xếp' : 'Drag to reorder'} ${b.name}`}
                            title={isVi ? 'Kéo thả để sắp xếp' : 'Drag to reorder'}
                            onPointerDown={(e) => {
                              // Touch/pointer drag support for mobile & tablets
                              if (e.pointerType === 'mouse') return;
                              e.preventDefault();
                              setDraggingIdx(rowIdx);
                              setDragOverIdx(rowIdx);
                              let latestOver = rowIdx;
                              const onMove = (ev: PointerEvent) => {
                                const el = document.elementFromPoint(ev.clientX, ev.clientY);
                                const rowEl = el?.closest('[data-alloc-row-index]');
                                if (rowEl) {
                                  const idx = Number(rowEl.getAttribute('data-alloc-row-index'));
                                  if (Number.isFinite(idx) && idx !== latestOver) {
                                    latestOver = idx;
                                    setDragOverIdx(idx);
                                  }
                                }
                              };
                              const onUp = () => {
                                window.removeEventListener('pointermove', onMove);
                                window.removeEventListener('pointerup', onUp);
                                window.removeEventListener('pointercancel', onUp);
                                if (latestOver !== rowIdx) commitReorder(rowIdx, latestOver);
                                setDraggingIdx(null);
                                setDragOverIdx(null);
                              };
                              window.addEventListener('pointermove', onMove);
                              window.addEventListener('pointerup', onUp);
                              window.addEventListener('pointercancel', onUp);
                            }}
                            className="p-1 -ml-1 rounded-[5px] text-neutral-300 hover:text-neutral-600 dark:text-neutral-600 dark:hover:text-neutral-300 cursor-grab active:cursor-grabbing touch-none shrink-0"
                          >
                            <GripVertical className="w-4 h-4" />
                          </button>
                        )}
                        <span className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                          {b.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity shrink-0">
                        {onUpdateBudget && (
                          <button
                            type="button"
                            onClick={() => openEditBudget(b)}
                            aria-label={`${isVi ? 'Sửa' : 'Edit'} ${b.name}`}
                            className="p-1.5 rounded-[6px] text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteBudget && (
                          <button
                            type="button"
                            onClick={() => setDeleteBudgetTarget(b)}
                            aria-label={`${isVi ? 'Xóa' : 'Delete'} ${b.name}`}
                            className="p-1.5 rounded-[6px] text-neutral-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row part 2: 1-line Actual Spent | short bar | % of limit */}
                    <div className="md:col-span-4 flex items-center gap-2.5 min-w-0">
                      <span
                        className={`md:w-[104px] md:text-right text-xs sm:text-sm font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                          isOver ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        {formatCurrency(actualSpentInMonth, workspace.currency, numberFormat)}
                      </span>
                      <div className="h-2 w-20 sm:w-24 shrink-0 rounded-[4px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 overflow-hidden">
                        <div
                          className={`h-full rounded-[4px] transition-[width] duration-300 ${
                            isOver ? 'bg-rose-500' : 'bg-[var(--app-accent)]'
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs font-mono font-semibold tabular-nums w-10 text-right shrink-0 ${
                          isOver ? 'text-rose-600 dark:text-rose-400' : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {Math.round(utilizationPct)}%
                      </span>
                    </div>

                    {/* Row part 3: Editable Amount & % Salary */}
                    <div className="md:col-span-4 grid grid-cols-2 gap-2 items-center">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9,]*"
                        aria-label={`${isVi ? 'Số tiền phân bổ cho' : 'Allocated amount for'} ${b.name}`}
                        value={amountDisplay}
                        onFocus={() =>
                          setEditingCell({
                            id: b.id,
                            field: 'amount',
                            value: numberToInputString(b.allocatedAmount),
                          })
                        }
                        onChange={(e) => handleAmountChange(b, e.target.value)}
                        onBlur={() => setEditingCell(null)}
                        className="w-full min-h-[36px] px-2.5 py-1 text-right font-mono text-[15px] sm:text-sm font-medium tabular-nums rounded-[8px] border border-transparent bg-neutral-100/80 dark:bg-white/[0.05] text-neutral-950 dark:text-white hover:border-neutral-300 dark:hover:border-neutral-700 focus:border-[var(--app-accent)] focus:bg-[var(--app-surface)] focus:outline-none transition-colors"
                      />
                      <div className="relative inline-flex items-center w-full">
                        <input
                          type="number"
                          min={0}
                          max={200}
                          step="0.5"
                          aria-label={`${isVi ? 'Tỷ lệ phần trăm lương cho' : 'Salary percentage for'} ${b.name}`}
                          value={pctDisplay}
                          onFocus={() =>
                            setEditingCell({
                              id: b.id,
                              field: 'pct',
                              value: String(computedPct),
                            })
                          }
                          onChange={(e) => handlePctChange(b, e.target.value)}
                          onBlur={() => setEditingCell(null)}
                          className="w-full min-h-[36px] pl-2.5 pr-6 py-1 text-right font-mono text-[15px] sm:text-sm font-semibold tabular-nums rounded-[8px] border border-transparent bg-neutral-100/80 dark:bg-white/[0.05] text-neutral-950 dark:text-white hover:border-neutral-300 dark:hover:border-neutral-700 focus:border-[var(--app-accent)] focus:bg-[var(--app-surface)] focus:outline-none transition-colors"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-xs font-mono text-neutral-400">
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer totals */}
            <div className="pt-3 px-2 border-t border-neutral-200/70 dark:border-neutral-800/80 flex flex-wrap md:grid md:grid-cols-12 items-center justify-between gap-3 text-sm font-semibold">
              <div className="md:col-span-8 text-neutral-950 dark:text-white">
                {isVi ? 'Tổng phân bổ chi tiêu' : 'Total Allocated'}
              </div>
              <div className="md:col-span-2 text-right font-mono tabular-nums text-neutral-950 dark:text-white">
                {formatCurrency(liveAllocation.totalAllocated, workspace.currency, numberFormat)}
              </div>
              <div
                className={`md:col-span-2 text-right font-mono tabular-nums ${
                  totalPctFormatted > 100
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {totalPctFormatted}%
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Financial Goals */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
          {isVi ? 'Mục tiêu tích lũy' : 'Savings Goals'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {workspace.goals.map((g) => {
            const pct = Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100));
            return (
              <Card key={g.id} padding="sm" className="flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-neutral-950 dark:text-white truncate">{g.name}</h3>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{g.targetDate}</p>
                  </div>
                  {pct >= 100 && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                </div>

                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 max-w-[140px] bg-[var(--app-surface-muted)] dark:bg-neutral-900 rounded-[4px] overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-[4px]" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                    {pct}%
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  <span>{formatCurrency(g.currentAmount, workspace.currency, numberFormat)}</span>
                  <span className="text-neutral-400">/ {formatCurrency(g.targetAmount, workspace.currency, numberFormat)}</span>
                </div>

                <Button variant="outline" size="sm" onClick={() => onContributeGoal(g.id, 5_000_000)}>
                  {isVi ? `+ ${formatCurrency(5_000_000, workspace.currency, numberFormat)}` : '+ 5M'}
                </Button>
              </Card>
            );
          })}
        </div>
      </div>



      {/* Create Goal Modal */}
      <Modal
        open={goalModal}
        onClose={() => setGoalModal(false)}
        title={isVi ? 'Mục tiêu tích lũy' : 'New Savings Goal'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setGoalModal(false)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button variant="primary" type="submit" form="goal-form">
              {isVi ? 'Lưu' : 'Save'}
            </Button>
          </>
        }
      >
        <form id="goal-form" onSubmit={handleSaveGoal} className="space-y-4">
          <InputField
            label={isVi ? 'Tên mục tiêu *' : 'Goal Name *'}
            value={gName}
            onChange={(e) => {
              setGName(e.target.value);
              if (goalError) setGoalError('');
            }}
            placeholder={isVi ? 'VD: Quỹ dự phòng' : 'e.g. Emergency Fund'}
            error={goalError}
          />
          <MoneyInput
            label={isVi ? `Số tiền (${workspace.currency}) *` : 'Target *'}
            value={gTarget}
            onValueChange={(val) => {
              setGTarget(val);
              if (goalError) setGoalError('');
            }}
            suffix={workspace.currency}
          />
          <InputField
            label={isVi ? 'Hạn hoàn thành' : 'Target Date'}
            type="date"
            value={gDate}
            onChange={(e) => setGDate(e.target.value)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteBudgetTarget)}
        onClose={() => setDeleteBudgetTarget(null)}
        onConfirm={() => {
          if (deleteBudgetTarget && onDeleteBudget) {
            onDeleteBudget(deleteBudgetTarget.id, effectiveMonthRange);
          }
        }}
        title={isVi ? 'Xóa danh mục' : 'Delete Category'}
        description={
          deleteBudgetTarget
            ? isVi
              ? `Xóa "${deleteBudgetTarget.name}"?`
              : `Delete "${deleteBudgetTarget.name}"?`
            : ''
        }
        confirmLabel={isVi ? 'Xóa' : 'Delete'}
        destructive
      />
    </div>
  );
};
