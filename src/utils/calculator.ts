// Safe recursive-descent arithmetic evaluator for the multitasking quick calculator.
// Never uses eval() or new Function().

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' }
  | { type: 'paren'; value: '(' | ')' };

function tokenize(expression: string): Token[] | null {
  const cleaned = expression
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '.')
    .replace(/\s+/g, '');
  if (!cleaned || cleaned.length > 120) return null;

  const tokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
        if (cleaned[i] === '.') dotCount += 1;
        if (dotCount > 1) return null;
        numStr += cleaned[i];
        i += 1;
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) return null;
      tokens.push({ type: 'number', value });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }

    return null;
  }

  return tokens;
}

export function evaluateQuickExpression(expression: string): number | null {
  const tokens = tokenize(expression);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;

    while (true) {
      const token = peek();
      if (token?.type === 'op' && (token.value === '+' || token.value === '-')) {
        consume();
        const right = parseTerm();
        if (right === null) return null;
        left = token.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseUnary();
    if (left === null) return null;

    while (true) {
      const token = peek();
      if (token?.type === 'op' && (token.value === '*' || token.value === '/')) {
        consume();
        const right = parseUnary();
        if (right === null) return null;
        if (token.value === '/' && right === 0) return null;
        left = token.value === '*' ? left * right : left / right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number | null {
    const token = peek();
    if (token?.type === 'op' && (token.value === '+' || token.value === '-')) {
      consume();
      const val = parseUnary();
      if (val === null) return null;
      return token.value === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number | null {
    const token = peek();
    if (!token) return null;

    let value: number | null = null;
    if (token.type === 'number') {
      consume();
      value = token.value;
    } else if (token.type === 'paren' && token.value === '(') {
      consume();
      value = parseExpression();
      const closing = consume();
      if (closing?.type !== 'paren' || closing.value !== ')') return null;
    } else {
      return null;
    }

    while (value !== null && peek()?.type === 'op' && peek()?.value === '%') {
      consume();
      value = value / 100;
    }
    return value;
  }

  const result = parseExpression();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) {
    return null;
  }

  return Math.round(result * 10000) / 10000;
}
