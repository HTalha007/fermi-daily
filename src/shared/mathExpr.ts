/**
 * Safe, zero-dependency recursive-descent arithmetic evaluator for the Fermi Scratchpad.
 * Never uses eval() or Function().
 *
 * Supports: +, -, *, ×, /, ÷, ^, unary +/-, parentheses (), decimals,
 * scientific notation (3e5, 1.5e-2), commas (12,742), and SI suffixes (k, M, B, T).
 */

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const MAX_EXPR_LENGTH = 120;

const SI_MULTIPLIERS: Record<string, number> = {
  k: 1e3,
  m: 1e6,
  b: 1e9,
  t: 1e12,
};

function tokenize(raw: string): Token[] | null {
  const input = raw.trim().replaceAll(',', '').replaceAll('_', '');
  if (!input || input.length > MAX_EXPR_LENGTH) return null;

  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i] ?? '';

    if (ch === ' ' || ch === '\t') {
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === '+') {
      tokens.push({ type: 'op', value: '+' });
      i += 1;
      continue;
    }
    if (ch === '-' || ch === '−') {
      tokens.push({ type: 'op', value: '-' });
      i += 1;
      continue;
    }
    if (ch === '*' || ch === '×' || ch === 'x' || ch === 'X') {
      tokens.push({ type: 'op', value: '*' });
      i += 1;
      continue;
    }
    if (ch === '/' || ch === '÷') {
      tokens.push({ type: 'op', value: '/' });
      i += 1;
      continue;
    }
    if (ch === '^') {
      tokens.push({ type: 'op', value: '^' });
      i += 1;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      const start = i;
      let sawDot = false;
      while (i < input.length) {
        const c = input[i] ?? '';
        if (c >= '0' && c <= '9') {
          i += 1;
        } else if (c === '.' && !sawDot) {
          sawDot = true;
          i += 1;
        } else {
          break;
        }
      }

      // Optional scientific exponent: e.g. 3e5, 1.5E-2
      if (i < input.length && (input[i] === 'e' || input[i] === 'E')) {
        i += 1;
        if (i < input.length && (input[i] === '+' || input[i] === '-')) {
          i += 1;
        }
        const digitsStart = i;
        while (i < input.length && (input[i] ?? '') >= '0' && (input[i] ?? '') <= '9') {
          i += 1;
        }
        if (i === digitsStart) {
          return null;
        }
      }

      let value = Number(input.slice(start, i));
      if (!Number.isFinite(value)) return null;

      // Optional SI suffix (k, M, B, T)
      if (i < input.length) {
        const suffixChar = (input[i] ?? '').toLowerCase();
        const mult = SI_MULTIPLIERS[suffixChar];
        if (mult !== undefined) {
          value *= mult;
          i += 1;
        }
      }

      if (!Number.isFinite(value)) return null;
      tokens.push({ type: 'number', value });
      continue;
    }

    // Disallowed character
    return null;
  }

  return tokens.length > 0 ? tokens : null;
}

class ExprParser {
  private readonly tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token | undefined {
    const tok = this.tokens[this.pos];
    this.pos += 1;
    return tok;
  }

  parse(): number | null {
    const val = this.parseAddSub();
    if (val === null || !Number.isFinite(val)) return null;
    if (this.pos !== this.tokens.length) return null;
    return val;
  }

  private parseAddSub(): number | null {
    let left = this.parseMulDiv();
    if (left === null) return null;

    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        this.consume();
        const right = this.parseMulDiv();
        if (right === null) return null;
        left = tok.value === '+' ? left + right : left - right;
        if (!Number.isFinite(left)) return null;
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): number | null {
    let left = this.parseUnary();
    if (left === null) return null;

    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        this.consume();
        const right = this.parseUnary();
        if (right === null) return null;
        if (tok.value === '/') {
          if (right === 0) return null;
          left = left / right;
        } else {
          left = left * right;
        }
        if (!Number.isFinite(left)) return null;
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number | null {
    const tok = this.peek();
    if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.consume();
      const operand = this.parseUnary();
      if (operand === null) return null;
      return tok.value === '-' ? -operand : operand;
    }
    return this.parsePower();
  }

  private parsePower(): number | null {
    const base = this.parsePrimary();
    if (base === null) return null;

    const tok = this.peek();
    if (tok?.type === 'op' && tok.value === '^') {
      this.consume();
      // Right-associative: 2^3^2 = 2^(3^2) = 512; allows unary in exponent like 10^-2
      const exponent = this.parseUnary();
      if (exponent === null) return null;
      const val = Math.pow(base, exponent);
      return Number.isFinite(val) ? val : null;
    }

    return base;
  }

  private parsePrimary(): number | null {
    const tok = this.peek();
    if (!tok) return null;

    if (tok.type === 'number') {
      this.consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      this.consume();
      const inner = this.parseAddSub();
      if (inner === null) return null;
      const closing = this.peek();
      if (closing?.type !== 'rparen') return null;
      this.consume();
      return inner;
    }

    return null;
  }
}

export function evaluateFermiExpression(raw: string): number | null {
  const tokens = tokenize(raw);
  if (!tokens) return null;
  const parser = new ExprParser(tokens);
  const result = parser.parse();
  if (result === null || !Number.isFinite(result)) return null;
  return Object.is(result, -0) ? 0 : result;
}
