import type { AccountType } from '../types/finance';

export interface BankBrandInfo {
  id: string;
  label: string;
  shortCode: string;
  bgHex: string;
  fgHex: string;
  accentHex?: string;
  category: 'bank' | 'ewallet' | 'digital_bank' | 'card' | 'cash' | 'savings' | 'investment' | 'loan';
  aliases: string[];
}

export const BANK_BRAND_CATALOG: BankBrandInfo[] = [
  // Digital Banks in Vietnam (listed before parent banks so e.g. "Cake by VPBank" resolves to Cake)
  { id: 'timo', label: 'Timo', shortCode: 'Timo', bgHex: '#5A2D82', fgHex: '#FFFFFF', category: 'digital_bank', aliases: ['timo'] },
  { id: 'cake', label: 'Cake by VPBank', shortCode: 'Cake', bgHex: '#EC008C', fgHex: '#FFFFFF', accentHex: '#FFDE00', category: 'digital_bank', aliases: ['cake by vpbank', 'cake'] },
  { id: 'tnex', label: 'TNEX', shortCode: 'TNEX', bgHex: '#00C4B4', fgHex: '#FFFFFF', category: 'digital_bank', aliases: ['tnex'] },
  { id: 'ubank', label: 'Ubank', shortCode: 'UB', bgHex: '#00A99D', fgHex: '#FFFFFF', category: 'digital_bank', aliases: ['ubank', 'u bank'] },

  // Major Vietnamese Commercial Banks
  { id: 'vcb', label: 'Vietcombank', shortCode: 'VCB', bgHex: '#006B3F', fgHex: '#FFFFFF', accentHex: '#7BC043', category: 'bank', aliases: ['vietcombank', 'vcb', 'ngoai thuong', 'ngoại thương'] },
  { id: 'tcb', label: 'Techcombank', shortCode: 'TCB', bgHex: '#E30613', fgHex: '#FFFFFF', accentHex: '#000000', category: 'bank', aliases: ['techcombank', 'tcb', 'ky thuong', 'kỹ thương'] },
  { id: 'mb', label: 'MB Bank', shortCode: 'MB', bgHex: '#141ED2', fgHex: '#FFFFFF', accentHex: '#EE0033', category: 'bank', aliases: ['mb bank', 'mbbank', 'mb ', 'quan doi', 'quân đội', 'mb'] },
  { id: 'bidv', label: 'BIDV', shortCode: 'BIDV', bgHex: '#006B68', fgHex: '#FFFFFF', accentHex: '#FFC627', category: 'bank', aliases: ['bidv', 'dau tu va phat trien'] },
  { id: 'vtb', label: 'VietinBank', shortCode: 'CTG', bgHex: '#00599D', fgHex: '#FFFFFF', accentHex: '#E31837', category: 'bank', aliases: ['vietinbank', 'vietin', 'ctg', 'cong thuong', 'công thương'] },
  { id: 'acb', label: 'ACB', shortCode: 'ACB', bgHex: '#0066B3', fgHex: '#FFFFFF', category: 'bank', aliases: ['acb', 'a chau', 'á châu'] },
  { id: 'vpbank', label: 'VPBank', shortCode: 'VPB', bgHex: '#009E49', fgHex: '#FFFFFF', accentHex: '#E31E24', category: 'bank', aliases: ['vpbank', 'vpb', 'viet nam thinh vuong', 'thịnh vượng'] },
  { id: 'tpbank', label: 'TPBank', shortCode: 'TPB', bgHex: '#5B2C90', fgHex: '#FFFFFF', accentHex: '#F37021', category: 'bank', aliases: ['tpbank', 'tpb', 'tien phong', 'tiên phong'] },
  { id: 'sacombank', label: 'Sacombank', shortCode: 'STB', bgHex: '#0054A6', fgHex: '#FFFFFF', accentHex: '#F7941D', category: 'bank', aliases: ['sacombank', 'stb', 'sai gon thuong tin'] },
  { id: 'hdbank', label: 'HDBank', shortCode: 'HDB', bgHex: '#C8102E', fgHex: '#FFFFFF', accentHex: '#FFCD00', category: 'bank', aliases: ['hdbank', 'hdb', 'hd bank'] },
  { id: 'vib', label: 'VIB', shortCode: 'VIB', bgHex: '#0061AF', fgHex: '#FFFFFF', accentHex: '#F37021', category: 'bank', aliases: ['vib', 'quoc te', 'quốc tế'] },
  { id: 'shb', label: 'SHB', shortCode: 'SHB', bgHex: '#F37021', fgHex: '#FFFFFF', category: 'bank', aliases: ['shb', 'sai gon ha noi'] },
  { id: 'agribank', label: 'Agribank', shortCode: 'AGB', bgHex: '#9E1B32', fgHex: '#FFFFFF', accentHex: '#007A33', category: 'bank', aliases: ['agribank', 'agri', 'nong nghiep', 'nông nghiệp'] },
  { id: 'ocb', label: 'OCB', shortCode: 'OCB', bgHex: '#008C45', fgHex: '#FFFFFF', accentHex: '#F37021', category: 'bank', aliases: ['ocb', 'phuong dong', 'phương đông', 'liobank', 'lio bank'] },
  { id: 'msb', label: 'MSB', shortCode: 'MSB', bgHex: '#E31837', fgHex: '#FFFFFF', accentHex: '#F37021', category: 'bank', aliases: ['msb', 'maritime', 'hang hai', 'hàng hải'] },
  { id: 'seabank', label: 'SeABank', shortCode: 'SEA', bgHex: '#E31837', fgHex: '#FFFFFF', category: 'bank', aliases: ['seabank', 'sea bank', 'dong nam a'] },
  { id: 'lpbank', label: 'LPBank', shortCode: 'LPB', bgHex: '#7A421D', fgHex: '#FFFFFF', accentHex: '#F7B731', category: 'bank', aliases: ['lpbank', 'lpb', 'lienviet', 'liên việt', 'loc phat', 'lộc phát'] },
  { id: 'eximbank', label: 'Eximbank', shortCode: 'EIB', bgHex: '#005BAC', fgHex: '#FFFFFF', category: 'bank', aliases: ['eximbank', 'exim', 'eib'] },
  { id: 'abbank', label: 'ABBank', shortCode: 'ABB', bgHex: '#0093A9', fgHex: '#FFFFFF', accentHex: '#F7941D', category: 'bank', aliases: ['abbank', 'abb', 'an binh', 'an bình'] },
  { id: 'namabank', label: 'Nam A Bank', shortCode: 'NAB', bgHex: '#FDB913', fgHex: '#003A70', category: 'bank', aliases: ['nam a', 'nama', 'nab'] },
  { id: 'scb', label: 'SCB', shortCode: 'SCB', bgHex: '#004A8D', fgHex: '#FFFFFF', category: 'bank', aliases: ['scb', 'sai gon'] },
  { id: 'bacabank', label: 'Bac A Bank', shortCode: 'BAB', bgHex: '#006838', fgHex: '#FFFFFF', category: 'bank', aliases: ['bac a', 'baca', 'bắc á'] },
  { id: 'vietcapital', label: 'BVBank', shortCode: 'BVB', bgHex: '#0056A6', fgHex: '#FFFFFF', category: 'bank', aliases: ['bvbank', 'vietcapital', 'ban viet', 'bản việt'] },
  { id: 'pvcombank', label: 'PVcomBank', shortCode: 'PVC', bgHex: '#FDB813', fgHex: '#004B87', category: 'bank', aliases: ['pvcombank', 'pvc'] },
  { id: 'ncb', label: 'NCB', shortCode: 'NCB', bgHex: '#0055A5', fgHex: '#FFFFFF', category: 'bank', aliases: ['ncb', 'quoc dan', 'quốc dân'] },
  { id: 'vietabank', label: 'VietABank', shortCode: 'VAB', bgHex: '#004B91', fgHex: '#FFFFFF', category: 'bank', aliases: ['vietabank', 'vab', 'việt á'] },
  { id: 'kienlong', label: 'KienlongBank', shortCode: 'KLB', bgHex: '#009CA6', fgHex: '#FFFFFF', category: 'bank', aliases: ['kienlong', 'klb', 'kiên long'] },
  { id: 'dongabank', label: 'Vikki / DongA', shortCode: 'VKI', bgHex: '#0072BC', fgHex: '#FFFFFF', category: 'bank', aliases: ['vikki', 'donga', 'đông á', 'dong a'] },

  // Vietnamese & Global E-Wallets
  { id: 'momo', label: 'MoMo', shortCode: 'MoMo', bgHex: '#A50064', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['momo', 'mo mo'] },
  { id: 'zalopay', label: 'ZaloPay', shortCode: 'ZLP', bgHex: '#0068FF', fgHex: '#FFFFFF', accentHex: '#00B14F', category: 'ewallet', aliases: ['zalopay', 'zalo pay', 'zlp'] },
  { id: 'vnpay', label: 'VNPAY', shortCode: 'VNP', bgHex: '#005BAA', fgHex: '#FFFFFF', accentHex: '#ED1C24', category: 'ewallet', aliases: ['vnpay', 'vn pay'] },
  { id: 'shopeepay', label: 'ShopeePay', shortCode: 'SPP', bgHex: '#EE4D2D', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['shopeepay', 'shopee pay', 'airpay'] },
  { id: 'viettelmoney', label: 'Viettel Money', shortCode: 'VTM', bgHex: '#EE0033', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['viettel money', 'viettelpay', 'viettel pay'] },
  { id: 'vnptmoney', label: 'VNPT Money', shortCode: 'VNPT', bgHex: '#0066B3', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['vnpt money', 'vnpt pay'] },
  { id: 'grabpay', label: 'GrabPay', shortCode: 'Grab', bgHex: '#00B14F', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['grabpay', 'grab pay', 'grab', 'moca'] },
  { id: 'foxpay', label: 'Foxpay (FPT)', shortCode: 'FOX', bgHex: '#F37021', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['foxpay', 'fpt pay'] },
  { id: 'payoo', label: 'Payoo', shortCode: 'PYO', bgHex: '#00A3E0', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['payoo'] },
  { id: '9pay', label: '9Pay', shortCode: '9Pay', bgHex: '#15B263', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['9pay', '9 pay'] },
  { id: 'appotapay', label: 'AppotaPay', shortCode: 'APP', bgHex: '#008C45', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['appotapay', 'appota'] },
  { id: 'applepay', label: 'Apple Pay', shortCode: 'APay', bgHex: '#111111', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['apple pay', 'applepay'] },
  { id: 'googlepay', label: 'Google Pay', shortCode: 'GPay', bgHex: '#1A73E8', fgHex: '#FFFFFF', accentHex: '#34A853', category: 'ewallet', aliases: ['google pay', 'gpay'] },
  { id: 'paypal', label: 'PayPal', shortCode: 'PP', bgHex: '#003087', fgHex: '#FFFFFF', accentHex: '#009CDE', category: 'ewallet', aliases: ['paypal'] },
  { id: 'wise', label: 'Wise', shortCode: 'Wise', bgHex: '#9FE870', fgHex: '#163300', category: 'ewallet', aliases: ['wise', 'transferwise'] },
  { id: 'payoneer', label: 'Payoneer', shortCode: 'PO', bgHex: '#FF4800', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['payoneer'] },
  { id: 'revolut', label: 'Revolut', shortCode: 'REV', bgHex: '#0075EB', fgHex: '#FFFFFF', category: 'ewallet', aliases: ['revolut'] },

  // Vietnamese Investment, Brokerage & Wealth Management Apps
  { id: 'tcbs', label: 'TCBS (TCInvest)', shortCode: 'TCBS', bgHex: '#C8102E', fgHex: '#FFFFFF', accentHex: '#111111', category: 'investment', aliases: ['tcbs', 'tcinvest', 'techcom securities'] },
  { id: 'ssi', label: 'SSI (iBoard)', shortCode: 'SSI', bgHex: '#D71920', fgHex: '#FFFFFF', category: 'investment', aliases: ['ssi', 'iboard'] },
  { id: 'vndirect', label: 'VNDIRECT', shortCode: 'VND', bgHex: '#F37021', fgHex: '#FFFFFF', category: 'investment', aliases: ['vndirect', 'vnd stock', 'dgo'] },
  { id: 'vps', label: 'VPS (SmartOne)', shortCode: 'VPS', bgHex: '#5B2C90', fgHex: '#FFFFFF', accentHex: '#EE0033', category: 'investment', aliases: ['vps', 'smartone'] },
  { id: 'dnse', label: 'DNSE (Entrade X)', shortCode: 'DNSE', bgHex: '#1F2937', fgHex: '#FFFFFF', accentHex: '#EF4444', category: 'investment', aliases: ['dnse', 'entrade x', 'entrade'] },
  { id: 'finhay', label: 'Finhay', shortCode: 'FNH', bgHex: '#12B76A', fgHex: '#FFFFFF', category: 'investment', aliases: ['finhay'] },
  { id: 'tikop', label: 'Tikop', shortCode: 'TKP', bgHex: '#0EA5E9', fgHex: '#FFFFFF', category: 'investment', aliases: ['tikop'] },
  { id: 'infina', label: 'Infina', shortCode: 'IFN', bgHex: '#2563EB', fgHex: '#FFFFFF', category: 'investment', aliases: ['infina'] },
  { id: 'dragoncapital', label: 'Dragon Capital', shortCode: 'DC', bgHex: '#047857', fgHex: '#FFFFFF', category: 'investment', aliases: ['dragon capital', 'dragonx', 'dc'] },
  { id: 'vinacapital', label: 'VinaCapital', shortCode: 'VINA', bgHex: '#1E3A8A', fgHex: '#FFFFFF', accentHex: '#F59E0B', category: 'investment', aliases: ['vinacapital', 'mioc'] },
  { id: 'mirae', label: 'Mirae Asset', shortCode: 'MAS', bgHex: '#F37021', fgHex: '#FFFFFF', category: 'investment', aliases: ['mirae asset', 'mirae', 'masvn'] },
  { id: 'yuanta', label: 'Yuanta Việt Nam', shortCode: 'YSV', bgHex: '#005BAC', fgHex: '#FFFFFF', category: 'investment', aliases: ['yuanta', 'ysradar'] },
  { id: 'mbs', label: 'MBS (M24)', shortCode: 'MBS', bgHex: '#141ED2', fgHex: '#FFFFFF', category: 'investment', aliases: ['mbs', 'mb securities'] },
  { id: 'hsc', label: 'HSC (ONE)', shortCode: 'HSC', bgHex: '#0F172A', fgHex: '#FFFFFF', accentHex: '#38BDF8', category: 'investment', aliases: ['hsc', 'ck hcm'] },
  { id: 'kis', label: 'KIS Việt Nam', shortCode: 'KIS', bgHex: '#00599D', fgHex: '#FFFFFF', category: 'investment', aliases: ['kis viet nam', 'kisvn'] },
  { id: 'fireant', label: 'FireAnt', shortCode: 'FA', bgHex: '#DC2626', fgHex: '#FFFFFF', category: 'investment', aliases: ['fireant', 'fire ant'] },
  { id: 'fmarket', label: 'Fmarket', shortCode: 'FMK', bgHex: '#059669', fgHex: '#FFFFFF', category: 'investment', aliases: ['fmarket'] },
  { id: 'binance', label: 'Binance', shortCode: 'BNB', bgHex: '#F0B90B', fgHex: '#181A20', category: 'investment', aliases: ['binance'] },
  { id: 'okx', label: 'OKX', shortCode: 'OKX', bgHex: '#111111', fgHex: '#FFFFFF', category: 'investment', aliases: ['okx'] },
  { id: 'bybit', label: 'Bybit', shortCode: 'BYB', bgHex: '#18181B', fgHex: '#F7A600', category: 'investment', aliases: ['bybit'] },
  { id: 'moneylover', label: 'Money Lover', shortCode: 'ML', bgHex: '#2DB84C', fgHex: '#FFFFFF', category: 'savings', aliases: ['money lover', 'moneylover'] },
  { id: 'sothuchi', label: 'Sổ Thu Chi MISA', shortCode: 'MISA', bgHex: '#0068FF', fgHex: '#FFFFFF', category: 'savings', aliases: ['so thu chi', 'misa'] },
  { id: 'liobank', label: 'Liobank', shortCode: 'LIO', bgHex: '#7C3AED', fgHex: '#FFFFFF', category: 'digital_bank', aliases: ['liobank', 'lio bank'] },

  // International Banks in Vietnam & Asia
  { id: 'shinhan', label: 'Shinhan Bank', shortCode: 'SHIN', bgHex: '#0046FF', fgHex: '#FFFFFF', category: 'bank', aliases: ['shinhan', '신한'] },
  { id: 'hsbc', label: 'HSBC', shortCode: 'HSBC', bgHex: '#DB0011', fgHex: '#FFFFFF', category: 'bank', aliases: ['hsbc'] },
  { id: 'woori', label: 'Woori Bank', shortCode: 'WR', bgHex: '#0067AC', fgHex: '#FFFFFF', category: 'bank', aliases: ['woori', '우리'] },
  { id: 'standardchartered', label: 'Standard Chartered', shortCode: 'SC', bgHex: '#0072AA', fgHex: '#FFFFFF', accentHex: '#38D200', category: 'bank', aliases: ['standard chartered', 'stanchart'] },
  { id: 'uob', label: 'UOB', shortCode: 'UOB', bgHex: '#0B3A75', fgHex: '#FFFFFF', accentHex: '#ED1C24', category: 'bank', aliases: ['uob'] },
  { id: 'citibank', label: 'Citibank', shortCode: 'Citi', bgHex: '#003B70', fgHex: '#FFFFFF', accentHex: '#E31837', category: 'bank', aliases: ['citibank', 'citi'] },
  { id: 'publicbank', label: 'Public Bank', shortCode: 'PB', bgHex: '#D71920', fgHex: '#FFFFFF', category: 'bank', aliases: ['public bank', 'pbvn'] },
  { id: 'hongleong', label: 'Hong Leong', shortCode: 'HLB', bgHex: '#0033A0', fgHex: '#FFFFFF', category: 'bank', aliases: ['hong leong', 'hlb'] },
  { id: 'toss', label: 'Toss Bank', shortCode: 'Toss', bgHex: '#0064FF', fgHex: '#FFFFFF', category: 'digital_bank', aliases: ['toss', '토스'] },
  { id: 'kakaobank', label: 'KakaoBank', shortCode: 'KKO', bgHex: '#FFE600', fgHex: '#191919', category: 'digital_bank', aliases: ['kakao', '카카오'] },
  { id: 'kb', label: 'KB Kookmin', shortCode: 'KB', bgHex: '#FFB300', fgHex: '#4E342E', category: 'bank', aliases: ['kookmin', '국민', 'kb '] },
  { id: 'hana', label: 'Hana Bank', shortCode: 'Hana', bgHex: '#008485', fgHex: '#FFFFFF', category: 'bank', aliases: ['hana', '하나'] },
  { id: 'nonghyup', label: 'NH Bank', shortCode: 'NH', bgHex: '#009E49', fgHex: '#FFFFFF', category: 'bank', aliases: ['nonghyup', '농협', 'nh bank'] },
  { id: 'ibk', label: 'IBK Bank', shortCode: 'IBK', bgHex: '#004A98', fgHex: '#FFFFFF', category: 'bank', aliases: ['ibk', '기업'] },

  // Card networks
  { id: 'visa', label: 'Visa', shortCode: 'VISA', bgHex: '#1A1F71', fgHex: '#FFFFFF', accentHex: '#F7B600', category: 'card', aliases: ['visa'] },
  { id: 'mastercard', label: 'Mastercard', shortCode: 'MC', bgHex: '#EB001B', fgHex: '#FFFFFF', accentHex: '#F79E1B', category: 'card', aliases: ['mastercard', 'master card'] },
  { id: 'jcb', label: 'JCB', shortCode: 'JCB', bgHex: '#0E4C96', fgHex: '#FFFFFF', accentHex: '#007B40', category: 'card', aliases: ['jcb'] },
  { id: 'amex', label: 'Amex', shortCode: 'AMEX', bgHex: '#006FCF', fgHex: '#FFFFFF', category: 'card', aliases: ['amex', 'american express'] },
];

export const POPULAR_BANK_PRESETS = BANK_BRAND_CATALOG.filter((b) =>
  [
    'vcb',
    'tcb',
    'mb',
    'bidv',
    'vtb',
    'acb',
    'vpbank',
    'tpbank',
    'sacombank',
    'vib',
    'hdbank',
    'agribank',
    'ocb',
    'msb',
    'timo',
    'cake',
    'liobank',
    'momo',
    'zalopay',
    'shopeepay',
    'viettelmoney',
    'grabpay',
    'tcbs',
    'ssi',
    'vndirect',
    'vps',
    'finhay',
    'tikop',
    'infina',
    'binance',
    'shinhan',
    'hsbc',
    'visa',
    'mastercard',
  ].includes(b.id)
);

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveBankBrand(
  name?: string,
  institution?: string,
  type?: AccountType
): BankBrandInfo | null {
  const haystacks = [institution || '', name || ''].map(normalizeForMatch).filter(Boolean);
  for (const h of haystacks) {
    let best: { brand: BankBrandInfo; len: number; priority: number } | null = null;
    for (const brand of BANK_BRAND_CATALOG) {
      for (const alias of brand.aliases) {
        const na = normalizeForMatch(alias);
        if (!na) continue;
        let matched = false;
        if (na.length <= 3) {
          const re = new RegExp(`(^|[^a-z0-9])${na.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
          matched = re.test(h);
        } else {
          matched = h.includes(na);
        }
        if (matched) {
          const priority = brand.category === 'digital_bank' ? 2 : brand.category === 'ewallet' ? 1 : 0;
          if (!best || na.length > best.len || (na.length === best.len && priority > best.priority)) {
            best = { brand, len: na.length, priority };
          }
        }
      }
    }
    if (best) return best.brand;
  }

  // Fallback for savings wallets with no bank name
  if (type === 'savings') {
    return {
      id: 'savings_default',
      label: 'Tiết kiệm',
      shortCode: 'TK',
      bgHex: '#059669',
      fgHex: '#FFFFFF',
      category: 'savings',
      aliases: [],
    };
  }
  return null;
}

const POPULAR_BANK_ID_RANK = new Map(
  POPULAR_BANK_PRESETS.map((bank, idx) => [bank.id, idx])
);

/**
 * Filters bank/wallet presets from the full catalog using diacritic-insensitive
 * matching on official name, short code, and aliases (including reverse matching
 * when the user types a longer wallet label like "VCB Lương").
 */
export function filterBankPresets(query: string, limit?: number): BankBrandInfo[] {
  const nq = normalizeForMatch(query);
  if (!nq) {
    return typeof limit === 'number' ? POPULAR_BANK_PRESETS.slice(0, limit) : POPULAR_BANK_PRESETS;
  }

  const compactQ = nq.replace(/\s+/g, '');
  const scored: Array<{ brand: BankBrandInfo; score: number; popularRank: number; order: number }> = [];

  for (let i = 0; i < BANK_BRAND_CATALOG.length; i++) {
    const brand = BANK_BRAND_CATALOG[i];
    const nLabel = normalizeForMatch(brand.label);
    const compactLabel = nLabel.replace(/\s+/g, '');
    const nShort = normalizeForMatch(brand.shortCode);
    const compactShort = nShort.replace(/\s+/g, '');
    const labelWords = nLabel.split(' ').filter(Boolean);
    const nAliases = brand.aliases.map(normalizeForMatch).filter(Boolean);

    let score = Infinity;

    if (nLabel === nq || nShort === nq || compactShort === compactQ || nAliases.includes(nq)) {
      score = 0;
    } else if (nShort.startsWith(nq) || (compactQ.length >= 2 && compactShort.startsWith(compactQ))) {
      score = 1;
    } else if (nLabel.startsWith(nq) || (compactQ.length >= 2 && compactLabel.startsWith(compactQ))) {
      score = 2;
    } else if (nAliases.some((a) => a.startsWith(nq) || (compactQ.length >= 2 && a.replace(/\s+/g, '').startsWith(compactQ)))) {
      score = 3;
    } else if (labelWords.some((w) => w.startsWith(nq))) {
      score = 4;
    } else if (nq.length >= 2 && (compactLabel.includes(compactQ) || nAliases.some((a) => a.replace(/\s+/g, '').includes(compactQ)))) {
      score = 5;
    } else {
      // Reverse match: user typed a full custom phrase containing a brand alias (e.g. "vcb luong", "vi momo")
      for (const na of nAliases) {
        if (!na) continue;
        const matched =
          na.length <= 3
            ? new RegExp(`(^|[^a-z0-9])${na.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(nq)
            : nq.includes(na);
        if (matched) {
          score = 6;
          break;
        }
      }
    }

    if (score < Infinity) {
      const popularRank = POPULAR_BANK_ID_RANK.get(brand.id) ?? 999;
      scored.push({ brand, score, popularRank, order: i });
    }
  }

  scored.sort((a, b) => a.score - b.score || a.popularRank - b.popularRank || a.order - b.order);
  const results = scored.map((s) => s.brand);
  return typeof limit === 'number' ? results.slice(0, limit) : results;
}

