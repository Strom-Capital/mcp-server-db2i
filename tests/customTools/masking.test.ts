import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// executeServiceQuery runs on another pool only on mapepire; here it is
// executeQuery, so the tests see every statement in one place.
vi.mock('../../src/db/connection.js', () => {
  const executeQuery = vi.fn();
  return {
    executeQuery,
    executeServiceQuery: vi.fn((...args: unknown[]) => executeQuery(...args)),
    executeProcedure: vi.fn(),
  };
});

import { executeQuery } from '../../src/db/connection.js';
import {
  checkMaskedColumns,
  maskRows,
  maskValue,
  requireMaskedColumns,
  tokenizeSql,
} from '../../src/customTools/masking.js';
import { resetCustomTools, setCustomTools } from '../../src/customTools/registry.js';
import { executeQueryTool, prepareReadQuery } from '../../src/tools/query.js';

const query = vi.mocked(executeQuery);
const masked = new Set(['EMAIL', 'PHONE']);

function parsedRow(row: Record<string, unknown>) {
  return {
    NAME_TYPE: null,
    SCHEMA: null,
    NAME: null,
    COLUMN_NAME: null,
    SQL_STATEMENT_TYPE: 'QUERY',
    ...row,
  };
}

describe('checkMaskedColumns', () => {
  it('allows a plain selected column, a qualifier, DISTINCT, and SELECT *', () => {
    for (const sql of [
      'SELECT EMAIL, PHONE FROM MYLIB.CUSTOMERS',
      'SELECT C.EMAIL FROM MYLIB.CUSTOMERS C',
      'SELECT MYLIB.CUSTOMERS.EMAIL FROM MYLIB.CUSTOMERS',
      'SELECT DISTINCT EMAIL FROM MYLIB.CUSTOMERS',
      'SELECT * FROM MYLIB.CUSTOMERS',
    ]) {
      const check = checkMaskedColumns(sql, masked);
      expect(check.violations, sql).toEqual([]);
    }
    expect(checkMaskedColumns('SELECT * FROM MYLIB.CUSTOMERS', masked).selected.sort()).toEqual(['EMAIL', 'PHONE']);
  });

  it('rejects aliases, expressions, predicates, joins, ordering, subqueries, and UNION', () => {
    const cases: Array<[string, RegExp]> = [
      ['SELECT EMAIL AS E FROM MYLIB.CUSTOMERS', /plain selected column/],
      ['SELECT UPPER(EMAIL) FROM MYLIB.CUSTOMERS', /plain selected column/],
      ['SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE EMAIL = ?', /plain selected column/],
      ['SELECT C.CUSTNO FROM MYLIB.CUSTOMERS C JOIN MYLIB.ORDERS O ON O.EMAIL = C.EMAIL', /plain selected column/],
      ['SELECT EMAIL FROM MYLIB.CUSTOMERS ORDER BY EMAIL', /plain selected column/],
      ['SELECT EMAIL, PHONE FROM MYLIB.CUSTOMERS ORDER BY 2', /ORDER BY position/],
      ['WITH c AS (SELECT EMAIL FROM MYLIB.CUSTOMERS) SELECT CUSTNO FROM c', /plain selected column/],
      ['SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE CUSTNO IN (SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE EMAIL = ?)', /plain selected column/],
      ['SELECT EMAIL FROM MYLIB.CUSTOMERS UNION SELECT EMAIL FROM MYLIB.CUSTOMERS', /UNION/],
    ];
    for (const [sql, pattern] of cases) {
      expect(checkMaskedColumns(sql, masked).violations.join(' '), sql).toMatch(pattern);
    }
  });

  it('ignores a masked name inside a string literal or a comment', () => {
    const sql = "SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE CUSTNAME = 'EMAIL' -- EMAIL\n /* PHONE */";
    expect(checkMaskedColumns(sql, masked).violations).toEqual([]);
    const kinds = tokenizeSql(sql).filter((token) => token.text.includes('EMAIL') || token.upper === 'EMAIL');
    expect(kinds.every((token) => token.kind === 'string' || token.kind === 'comment')).toBe(true);
  });

  it('treats a quoted column name like the plain name', () => {
    const plain = checkMaskedColumns('SELECT "EMAIL", C."PHONE" FROM MYLIB.CUSTOMERS C', masked);
    expect(plain.violations).toEqual([]);
    expect(plain.selected.sort()).toEqual(['EMAIL', 'PHONE']);

    for (const sql of [
      'SELECT "EMAIL" AS E FROM MYLIB.CUSTOMERS',
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE "EMAIL" = ?',
      'SELECT UPPER("EMAIL") FROM MYLIB.CUSTOMERS',
      'SELECT "email" AS E FROM MYLIB.CUSTOMERS',
    ]) {
      expect(checkMaskedColumns(sql, masked).violations.join(' '), sql).toMatch(/Masked column EMAIL must be a plain selected column/);
    }
  });

  it('treats a qualified * in the outer select list like SELECT *', () => {
    for (const sql of [
      'SELECT C.* FROM MYLIB.CUSTOMERS C',
      'SELECT C . * FROM MYLIB.CUSTOMERS AS C',
      'SELECT CUSTOMERS.* FROM MYLIB.CUSTOMERS',
      'SELECT MYLIB.CUSTOMERS.* FROM MYLIB.CUSTOMERS',
      'SELECT MYLIB/CUSTOMERS.* FROM MYLIB/CUSTOMERS',
      'SELECT "C".* FROM MYLIB.CUSTOMERS "C"',
      'SELECT "MYLIB"."CUSTOMERS".* FROM "MYLIB"."CUSTOMERS"',
      'SELECT DISTINCT C.* FROM MYLIB.CUSTOMERS C',
      'SELECT C./* note */* FROM MYLIB.CUSTOMERS C',
      'SELECT O.ORDERNO, C.* FROM MYLIB.ORDERS O JOIN MYLIB.CUSTOMERS C ON C.CUSTNO = O.CUSTNO',
    ]) {
      const check = checkMaskedColumns(sql, masked);
      expect(check.violations, sql).toEqual([]);
      expect(check.selected.sort(), sql).toEqual(['EMAIL', 'PHONE']);
    }
  });

  it('rejects * anywhere but the outer select list', () => {
    for (const sql of [
      'WITH X (A, B, C) AS (SELECT * FROM MYLIB.CUSTOMERS) SELECT A, B, C FROM X',
      'WITH X AS (SELECT C.* FROM MYLIB.CUSTOMERS C) SELECT * FROM X',
      'SELECT T.* FROM (SELECT * FROM MYLIB.CUSTOMERS) T',
      'SELECT CUSTNO FROM (SELECT DISTINCT * FROM MYLIB.CUSTOMERS) T',
      'SELECT CUSTNO FROM (SELECT ALL MYLIB.CUSTOMERS.* FROM MYLIB.CUSTOMERS) T',
      'SELECT ORDERNO FROM (SELECT * FROM MYLIB.ORDERS UNION ALL SELECT * FROM MYLIB.CUSTOMERS) T',
      'SELECT O.ORDERNO, L.CUSTNO FROM MYLIB.ORDERS O, LATERAL (SELECT * FROM MYLIB.CUSTOMERS C WHERE C.CUSTNO = O.CUSTNO) L',
      'SELECT ORDERNO, (SELECT * FROM MYLIB.CUSTOMERS FETCH FIRST 1 ROW ONLY) FROM MYLIB.ORDERS',
      'SELECT CUSTNO, HASH_ROW(*) FROM MYLIB.CUSTOMERS',
      '(SELECT * FROM MYLIB.CUSTOMERS)',
    ]) {
      expect(checkMaskedColumns(sql, masked).violations.join(' '), sql).toMatch(/\* is only allowed as the outer select list/);
    }
  });

  it('rejects a correlation column list, which renames columns', () => {
    for (const sql of [
      'SELECT A, B, C FROM MYLIB.CUSTOMERS AS T (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS T (A, B, C)',
      'SELECT A FROM MYLIB/CUSTOMERS T(A, B, C)',
      'SELECT A FROM CUSTOMERS T (A, B, C)',
      'SELECT "A" FROM "MYLIB"."CUSTOMERS" "T" ("A", "B", "C")',
      'SELECT * FROM MYLIB.CUSTOMERS AS T (A, B, C)',
      'SELECT A FROM (SELECT CUSTNO FROM MYLIB.CUSTOMERS) AS T (A)',
      'SELECT O.ORDERNO FROM MYLIB.ORDERS O JOIN MYLIB.CUSTOMERS T (A, B, C) ON A = O.CUSTNO',
      'SELECT O.ORDERNO, A FROM MYLIB.ORDERS O, MYLIB.CUSTOMERS T (A, B, C)',
      'SELECT A FROM MYLIB.ORDERS O JOIN MYLIB.ITEMS I ON I.ITEMNO = O.ITEMNO, MYLIB.CUSTOMERS T (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS FOR SYSTEM_TIME AS OF CURRENT TIMESTAMP T (A, B, C)',
      'WITH X AS (SELECT A FROM MYLIB.CUSTOMERS T (A, B, C)) SELECT A FROM X',
      // IBM i accepts these words as correlation names
      'SELECT A FROM MYLIB.CUSTOMERS IN (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS AS IN (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS SELECT (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS FROM (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS AND (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS DISTINCT (A, B, C)',
      'SELECT A FROM MYLIB.CUSTOMERS AS USING (A, B, C)',
    ]) {
      expect(checkMaskedColumns(sql, masked).violations.join(' '), sql).toMatch(/column list/);
    }
  });

  it('still allows COUNT(*), multiplication, EXISTS (SELECT *), and lists that are not correlation clauses', () => {
    for (const sql of [
      'SELECT COUNT(*) FROM MYLIB.CUSTOMERS',
      'SELECT COUNT_BIG(*), COUNT(*) OVER () FROM MYLIB.CUSTOMERS',
      'SELECT CUSTNO * 2, C.CUSTNO * C.CUSTNO, (CUSTNO) * 2, "CUSTNO" * 2, CUSTNO ** 2 FROM MYLIB.CUSTOMERS C',
      'SELECT C.CUSTNO FROM MYLIB.CUSTOMERS C WHERE NOT EXISTS (SELECT * FROM MYLIB.ORDERS O WHERE O.CUSTNO = C.CUSTNO)',
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE CUSTNO IN (ORDERNO, ITEMNO)',
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE CUSTNO NOT IN (1001, 1002)',
      'SELECT C.CUSTNO FROM MYLIB.CUSTOMERS C JOIN MYLIB.ORDERS O USING (CUSTNO)',
      'SELECT DISTINCT UPPER(CUSTNAME) FROM MYLIB.CUSTOMERS',
      'SELECT CUSTNO CONCAT TRIM(CITY) FROM MYLIB.CUSTOMERS',
      'SELECT CAST(CUSTNO AS DECIMAL(10, 2)) FROM MYLIB.CUSTOMERS',
      'SELECT CUSTNO, CITY FROM MYLIB.CUSTOMERS GROUP BY ROLLUP (CUSTNO, CITY)',
      'SELECT CUSTNO, CITY FROM MYLIB.CUSTOMERS GROUP BY GROUPING SETS (CUSTNO, CITY)',
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE (CUSTNO, CITY) IN (SELECT CUSTNO, CITY FROM MYLIB.ORDERS)',
      "SELECT CUSTNO FROM MYLIB.CUSTOMERS T WHERE CITY = 'A' AND (CUSTNO, CITY) = (1001, 'B')",
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS T WHERE (CUSTNO) > 1',
      'WITH X (A, B) AS (SELECT CUSTNO, CITY FROM MYLIB.CUSTOMERS) SELECT A, B FROM X',
      'WITH X AS (SELECT CUSTNO FROM MYLIB.ORDERS), Y (A) AS (SELECT CUSTNO FROM MYLIB.CUSTOMERS) SELECT A FROM Y',
      'SELECT CUSTNO, COALESCE(CITY, CUSTNAME) FROM MYLIB.CUSTOMERS',
      'SELECT C.CUSTNO FROM MYLIB.CUSTOMERS C JOIN MYLIB.ORDERS O ON O.CUSTNO IN (C.CUSTNO, C.PARENTNO)',
      'SELECT C.CUSTNO FROM MYLIB.CUSTOMERS C JOIN MYLIB.ORDERS O ON (O.CUSTNO, O.CITY) = (C.CUSTNO, C.CITY)',
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS WHERE (CUSTNO, CITY) = (1001, CITY)',
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS T GROUP BY CUSTNO, ROLLUP (CITY, CUSTNAME) HAVING (CUSTNO) > 1',
      'SELECT CUSTNO FROM MYLIB.CUSTOMERS ORDER BY COALESCE(CITY, CUSTNAME)',
      'SELECT ROW_NUMBER() OVER (PARTITION BY CITY ORDER BY COALESCE(CUSTNAME, CITY)) FROM MYLIB.CUSTOMERS',
      'SELECT X FROM TABLE(MYLIB.F(CUSTNO, CITY)) T',
    ]) {
      const check = checkMaskedColumns(sql, masked);
      expect(check.violations, sql).toEqual([]);
      expect(check.selected, sql).toEqual([]);
    }
  });

  it('reads a doubled quote inside a quoted name as one quote', () => {
    const tokens = tokenizeSql('SELECT "A""B", "EMAIL" FROM MYLIB.CUSTOMERS');
    const delims = tokens.filter((token) => token.kind === 'delim').map((token) => token.text);
    expect(delims).toEqual(['A"B', 'EMAIL']);
  });
});

describe('maskRows', () => {
  const rules = new Map<string, 'redact' | 'last4'>([
    ['EMAIL', 'redact'],
    ['PHONE', 'last4'],
  ]);

  it('redacts, keeps the last four characters, and leaves null', () => {
    const result = maskRows(
      [{ EMAIL: 'ada@example.com', phone: '555-0100', NOTE: null }],
      rules,
    );
    expect(result).toEqual({
      ok: true,
      rows: [{ EMAIL: '****', phone: '****0100', NOTE: null }],
    });
  });

  it('masks a short value entirely', () => {
    const result = maskRows([{ PHONE: '1234' }], new Map([['PHONE', 'last4']]));
    expect(result).toEqual({ ok: true, rows: [{ PHONE: '****' }] });
  });

  it('returns an empty result without requiring keys', () => {
    expect(maskRows([], rules)).toEqual({ ok: true, rows: [] });
  });

  it('fails closed when a selected masked column is missing', () => {
    const result = maskRows([{ CUSTNO: '1001' }], rules);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/EMAIL/);
    }
  });
});

describe('requireMaskedColumns and maskValue', () => {
  const rules = new Map<string, 'redact' | 'last4'>([
    ['EMAIL', 'redact'],
    ['PHONE', 'last4'],
  ]);

  it('checks masked columns against a header, case-insensitively', () => {
    expect(requireMaskedColumns(['CUSTNO', 'email', 'Phone'], rules)).toBeUndefined();
    expect(requireMaskedColumns(['CUSTNO', 'EMAIL'], rules)).toMatch(/PHONE/);
    expect(requireMaskedColumns([], new Map())).toBeUndefined();
  });

  it('masks one value and leaves null and undefined alone', () => {
    expect(maskValue('ada@example.com', 'redact')).toBe('****');
    expect(maskValue('555-0100', 'last4')).toBe('****0100');
    expect(maskValue(5550100, 'last4')).toBe('***0100');
    expect(maskValue(null, 'redact')).toBeNull();
    expect(maskValue(undefined, 'last4')).toBeUndefined();
  });
});

describe('execute_query masking', () => {
  const previousEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    resetCustomTools();
    process.env = { ...previousEnv };
    delete process.env.QUERY_PARSE_CHECK;
    delete process.env.QUERY_ALLOWED_SCHEMAS;
  });

  afterEach(() => {
    process.env = previousEnv;
    resetCustomTools();
  });

  function loadMasking(): void {
    setCustomTools({
      tools: [],
      instructions: [],
      annotations: [],
      masking: new Map([['MYLIB.CUSTOMERS', new Map([['EMAIL', 'redact']])]]),
    });
  }

  it('refuses to run when QUERY_PARSE_CHECK is off', async () => {
    process.env.QUERY_PARSE_CHECK = 'false';
    loadMasking();

    const result = await executeQueryTool({ sql: 'SELECT EMAIL FROM MYLIB.CUSTOMERS' });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/QUERY_PARSE_CHECK/);
    expect(result.error).toMatch(/masking/i);
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects an alias', async () => {
    loadMasking();
    query.mockResolvedValueOnce({
      rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'CUSTOMERS' })],
    });

    const result = await executeQueryTool({ sql: 'SELECT EMAIL AS E FROM MYLIB.CUSTOMERS' });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/plain selected column/);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('masks a plainly selected column', async () => {
    loadMasking();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('PARSE_STATEMENT')) {
        return { rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'CUSTOMERS' })] };
      }
      return { rows: [{ EMAIL: 'ada@example.com' }] };
    });

    const result = await executeQueryTool({ sql: 'SELECT EMAIL FROM MYLIB.CUSTOMERS' });

    expect(result.success).toBe(true);
    expect(result.data).toEqual([{ EMAIL: '****' }]);
  });

  it('masks a column selected by its quoted name', async () => {
    loadMasking();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('PARSE_STATEMENT')) {
        return { rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'CUSTOMERS' })] };
      }
      return { rows: [{ EMAIL: 'ada@example.com' }] };
    });

    const result = await executeQueryTool({ sql: 'SELECT "EMAIL" FROM MYLIB.CUSTOMERS' });

    expect(result.success).toBe(true);
    expect(result.data).toEqual([{ EMAIL: '****' }]);
  });

  it('masks the columns of a qualified *', async () => {
    loadMasking();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('PARSE_STATEMENT')) {
        return { rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'CUSTOMERS' })] };
      }
      return { rows: [{ CUSTNO: 1001, EMAIL: 'ada@example.com' }] };
    });

    const result = await executeQueryTool({ sql: 'SELECT C.* FROM MYLIB.CUSTOMERS C' });

    expect(result.success).toBe(true);
    expect(result.data).toEqual([{ CUSTNO: 1001, EMAIL: '****' }]);
  });

  it('rejects a nested * and a column list without running them', async () => {
    loadMasking();
    for (const sql of [
      'WITH X (A, B) AS (SELECT * FROM MYLIB.CUSTOMERS) SELECT A, B FROM X',
      'SELECT A, B FROM MYLIB.CUSTOMERS AS T (A, B)',
    ]) {
      query.mockReset();
      query.mockResolvedValueOnce({
        rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'CUSTOMERS' })],
      });

      const result = await executeQueryTool({ sql });

      expect(result.success, sql).toBe(false);
      expect(result.errorKind, sql).toBe('masking');
      expect(query, sql).toHaveBeenCalledTimes(1);
    }
  });

  it('leaves a table with no rule untouched', async () => {
    loadMasking();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('PARSE_STATEMENT')) {
        return { rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'ORDERS' })] };
      }
      return { rows: [{ ORDERNO: 1001 }] };
    });

    const result = await executeQueryTool({ sql: 'SELECT ORDERNO FROM MYLIB.ORDERS' });

    expect(result.success).toBe(true);
    expect(result.data).toEqual([{ ORDERNO: 1001 }]);
  });

  it('warns about rounded columns, except masked ones', async () => {
    loadMasking();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('PARSE_STATEMENT')) {
        return { rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'CUSTOMERS' })] };
      }
      return { rows: [{ EMAIL: 12345678901234567000, TOTAL: 12345678901234567000 }], roundedColumns: ['EMAIL', 'TOTAL'] };
    });

    const result = await executeQueryTool({ sql: 'SELECT EMAIL, TOTAL FROM MYLIB.CUSTOMERS' });

    expect(result.success).toBe(true);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings?.[0]).toContain('values in TOTAL are not exact');
  });
});

describe('prepareReadQuery', () => {
  const previousEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    resetCustomTools();
    process.env = { ...previousEnv };
    delete process.env.QUERY_PARSE_CHECK;
    delete process.env.QUERY_ALLOWED_SCHEMAS;
  });

  afterEach(() => {
    process.env = previousEnv;
    resetCustomTools();
  });

  it('rejects a write without reaching the IBM i', async () => {
    const result = await prepareReadQuery({ sql: 'DELETE FROM MYLIB.ORDERS' });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/Security validation failed/);
      expect(result.violations?.length).toBeGreaterThan(0);
    }
    expect(query).not.toHaveBeenCalled();
  });

  it('returns the mask rules for the selected columns and runs nothing but the parse check', async () => {
    setCustomTools({
      tools: [],
      instructions: [],
      annotations: [],
      masking: new Map([['MYLIB.CUSTOMERS', new Map([['EMAIL', 'redact']])]]),
    });
    query.mockResolvedValueOnce({
      rows: [parsedRow({ NAME_TYPE: 'TABLE', SCHEMA: 'MYLIB', NAME: 'CUSTOMERS' })],
    });

    const result = await prepareReadQuery({ sql: 'SELECT CUSTNO, EMAIL FROM MYLIB.CUSTOMERS' });

    expect(result).toEqual({
      ok: true,
      maskRules: new Map([['EMAIL', 'redact']]),
      filters: { tables: [], warnings: [] },
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(String(query.mock.calls[0][0])).toMatch(/PARSE_STATEMENT/);
  });

  it('returns no rules when the parse check is off and nothing is masked', async () => {
    process.env.QUERY_PARSE_CHECK = 'false';

    const result = await prepareReadQuery({ sql: 'SELECT ORDERNO FROM MYLIB.ORDERS' });

    expect(result).toEqual({ ok: true, maskRules: new Map(), filters: { tables: [], warnings: [] } });
    expect(query).not.toHaveBeenCalled();
  });
});
