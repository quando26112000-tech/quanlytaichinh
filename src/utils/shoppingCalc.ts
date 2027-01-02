export interface ShoppingCartItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  checked: boolean;
  category?: string;
}

export interface ShoppingCartSummary {
  itemCount: number;
  checkedCount: number;
  totalUnits: number;
  totalAmount: number;
  checkedAmount: number;
  remainingAmount: number;
  budget: number;
  budgetUsedPct: number;
  isOverBudget: boolean;
  noteSummary: string;
}

export interface ShoppingPreset {
  id: string;
  labelVi: string;
  labelEn: string;
  defaultPrice: number;
}

export const SHOPPING_PRESETS: ShoppingPreset[] = [
  { id: 'veg', labelVi: 'Rau củ', labelEn: 'Vegetables', defaultPrice: 35000 },
  { id: 'meat', labelVi: 'Thịt cá', labelEn: 'Meat & Fish', defaultPrice: 120000 },
  { id: 'eggs', labelVi: 'Trứng & sữa', labelEn: 'Eggs & Dairy', defaultPrice: 45000 },
  { id: 'spice', labelVi: 'Gia vị', labelEn: 'Seasoning', defaultPrice: 30000 },
  { id: 'dry', labelVi: 'Đồ khô / Mì', labelEn: 'Dry Goods', defaultPrice: 55000 },
  { id: 'drink', labelVi: 'Nước uống', labelEn: 'Drinks', defaultPrice: 40000 },
  { id: 'home', labelVi: 'Gia dụng', labelEn: 'Household', defaultPrice: 65000 },
  { id: 'fruit', labelVi: 'Trái cây', labelEn: 'Fruit', defaultPrice: 60000 },
];

export function computeShoppingSummary(
  items: ShoppingCartItem[],
  tripBudget = 0,
  onlyCheckedForNote = false
): ShoppingCartSummary {
  const safeBudget = Number.isFinite(tripBudget) && tripBudget > 0 ? Math.round(tripBudget) : 0;

  let itemCount = 0;
  let checkedCount = 0;
  let totalUnits = 0;
  let totalAmount = 0;
  let checkedAmount = 0;

  for (const item of items) {
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
    const price = Number.isFinite(item.unitPrice) && item.unitPrice > 0 ? item.unitPrice : 0;
    const line = Math.round(qty * price);
    itemCount += 1;
    totalUnits += qty;
    totalAmount += line;
    if (item.checked) {
      checkedCount += 1;
      checkedAmount += line;
    }
  }

  const budgetUsedPct = safeBudget > 0 ? Math.round((totalAmount / safeBudget) * 100) : 0;
  const remainingAmount = safeBudget > 0 ? safeBudget - totalAmount : 0;
  const isOverBudget = safeBudget > 0 && totalAmount > safeBudget;

  const sourceItems = onlyCheckedForNote
    ? items.filter((i) => i.checked && i.quantity > 0 && i.unitPrice > 0)
    : items.filter((i) => i.quantity > 0 && i.unitPrice > 0);

  const noteSummary = buildShoppingExpenseNote(sourceItems);

  return {
    itemCount,
    checkedCount,
    totalUnits,
    totalAmount,
    checkedAmount,
    remainingAmount,
    budget: safeBudget,
    budgetUsedPct,
    isOverBudget,
    noteSummary,
  };
}

export function buildShoppingExpenseNote(items: ShoppingCartItem[], maxPreview = 5): string {
  const valid = items.filter((i) => i.quantity > 0 && i.unitPrice > 0);
  if (valid.length === 0) return 'Đi siêu thị';

  const named = valid
    .map((i) => {
      const cleanName = i.name.trim();
      if (!cleanName || /^khoản\s*#\d+$/i.test(cleanName) || /^item\s*#\d+$/i.test(cleanName)) {
        return '';
      }
      return i.quantity > 1 ? `${cleanName} x${i.quantity}` : cleanName;
    })
    .filter(Boolean);

  if (named.length === 0) {
    return `Đi siêu thị (${valid.length} khoản)`;
  }
  if (named.length <= maxPreview && named.length === valid.length) {
    return `Đi siêu thị: ${named.join(', ')}`;
  }
  const shown = named.slice(0, maxPreview).join(', ');
  const rest = valid.length - Math.min(named.length, maxPreview);
  return rest > 0 ? `Đi siêu thị: ${shown} (+${rest} khoản)` : `Đi siêu thị: ${shown}`;
}

export function createQuickShoppingItem(
  amount: number,
  existingCount: number,
  options?: { name?: string; quantity?: number; isVi?: boolean }
): ShoppingCartItem {
  const cleanPrice = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0;
  const cleanQty =
    options?.quantity && Number.isFinite(options.quantity) && options.quantity > 0
      ? Math.min(999, Math.round(options.quantity))
      : 1;
  const trimmedName = (options?.name || '').trim();
  const label = trimmedName || `${options?.isVi === false ? 'Item' : 'Khoản'} #${existingCount + 1}`;
  return {
    id: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: label,
    quantity: cleanQty,
    unitPrice: cleanPrice,
    checked: false,
  };
}

export function sanitizeShoppingState(raw: unknown): { items: ShoppingCartItem[]; budget: number } {
  if (!raw || typeof raw !== 'object') {
    return { items: [], budget: 0 };
  }
  const obj = raw as { items?: unknown; budget?: unknown };
  const budget =
    typeof obj.budget === 'number' && Number.isFinite(obj.budget) && obj.budget > 0
      ? Math.round(obj.budget)
      : 0;
  const items: ShoppingCartItem[] = Array.isArray(obj.items)
    ? obj.items
        .map((entry, idx): ShoppingCartItem | null => {
          if (!entry || typeof entry !== 'object') return null;
          const e = entry as Record<string, unknown>;
          const id = typeof e.id === 'string' && e.id ? e.id : '';
          const rawName = typeof e.name === 'string' ? e.name.trim() : '';
          const quantity =
            typeof e.quantity === 'number' && Number.isFinite(e.quantity) && e.quantity > 0
              ? Math.min(999, e.quantity)
              : 1;
          const unitPrice =
            typeof e.unitPrice === 'number' && Number.isFinite(e.unitPrice) && e.unitPrice >= 0
              ? Math.round(e.unitPrice)
              : 0;
          const checked = Boolean(e.checked);
          if (!id || (unitPrice <= 0 && !rawName)) return null;
          return {
            id,
            name: rawName || `Khoản #${idx + 1}`,
            quantity,
            unitPrice,
            checked,
          };
        })
        .filter((x): x is ShoppingCartItem => x !== null)
    : [];

  return { items, budget };
}
