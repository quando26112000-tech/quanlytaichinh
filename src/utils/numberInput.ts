export function formatNumericInput(
  raw: string,
  options?: { allowNegative?: boolean; allowDecimal?: boolean }
): string {
  const allowNegative = Boolean(options?.allowNegative);
  const allowDecimal = Boolean(options?.allowDecimal);

  const trimmed = raw.trim();
  if (!trimmed) return '';

  const isNegative = allowNegative && trimmed.startsWith('-');
  // Strip everything except digits and (if allowed) decimal point
  const cleaned = allowDecimal
    ? trimmed.replace(/[^0-9.]/g, '')
    : trimmed.replace(/[^0-9]/g, '');

  if (!cleaned) {
    return isNegative ? '-' : '';
  }

  if (allowDecimal) {
    const firstDot = cleaned.indexOf('.');
    const intPartRaw = firstDot >= 0 ? cleaned.slice(0, firstDot) : cleaned;
    const decPart = firstDot >= 0 ? cleaned.slice(firstDot + 1).replace(/\./g, '') : '';
    const intNormalized = intPartRaw.replace(/^0+(?=\d)/, '');
    const grouped = (intNormalized || (firstDot >= 0 ? '0' : '')).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const result = firstDot >= 0 ? `${grouped}.${decPart}` : grouped;
    return isNegative ? `-${result}` : result;
  }

  const normalized = cleaned.replace(/^0+(?=\d)/, '');
  const grouped = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return isNegative ? `-${grouped}` : grouped;
}

export function parseNumericInput(formatted: string): number {
  if (!formatted) return 0;
  const cleaned = formatted.replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function numberToInputString(
  value: number | string | null | undefined,
  options?: { allowNegative?: boolean; allowDecimal?: boolean }
): string {
  if (value === null || value === undefined || value === '') return '';
  return formatNumericInput(String(value), options);
}
