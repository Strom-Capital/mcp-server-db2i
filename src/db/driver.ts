/**
 * Database driver interface.
 *
 * connection.ts manages pools; a driver knows how to create one. Each driver
 * module is loaded with a dynamic import on first use, so an ODBC install never
 * resolves node-jt400 or starts a JVM, a JT400 install never loads libodbc, and
 * neither loads the Mapepire client or ssh2.
 */

import type { DB2iConfig, DbDriverName } from '../config.js';

export type QueryParam = string | number | Date | null;

export interface DbQueryOptions {
  /** Milliseconds before the statement is cancelled on the IBM i. 0 means no limit. */
  timeoutMs: number;
  /**
   * Cancel the statement running in another job with QSYS2.CANCEL_SQL. For
   * drivers that know the job name but cannot cancel on their own connection.
   */
  cancelJob?: (jobName: string) => Promise<void>;
  /**
   * The statement returns no result set, such as a CALL of a procedure
   * without one. JT400 fails such a statement when it is read as a query.
   */
  noResultSet?: boolean;
  /**
   * Aborting cancels the statement on the IBM i, the same way the time limit
   * does. The query then rejects with a QueryAbortedError.
   */
  signal?: AbortSignal;
}

/**
 * Rows from DbPool.query. `roundedColumns` names the columns whose values the
 * driver rounded, so the tool can say so. `columns` is the result set's columns
 * in order, when the driver reported them.
 */
export type DbRows = Record<string, unknown>[] & { roundedColumns?: string[]; columns?: DbColumn[] };

/** How a column's values are written to a file. */
export type ColumnKind =
  | 'int'
  | 'bigint'
  | 'decimal'
  | 'float'
  | 'string'
  | 'date'
  | 'time'
  | 'timestamp'
  | 'binary'
  | 'other';

/** One result column, the same shape from every driver. */
export interface DbColumn {
  name: string;
  kind: ColumnKind;
  /** The type name the driver reported, such as DECIMAL or CHAR. */
  dbType: string;
  precision?: number;
  scale?: number;
  /**
   * The driver rounds this column's values: node-odbc reads every DECIMAL and
   * NUMERIC as a JavaScript number, so digits past 15 are lost.
   */
  lossy?: boolean;
}

export interface DbCursorOptions {
  /** Rows per round trip. */
  fetchSize: number;
  /**
   * Aborting cancels whatever the cursor is doing on the IBM i, the open or a
   * fetch. The pending call then rejects.
   */
  signal?: AbortSignal;
  /** Cancel the statement running in another job with QSYS2.CANCEL_SQL. */
  cancelJob?: (jobName: string) => Promise<void>;
  /**
   * The caller's overall time limit in milliseconds. A driver that times each
   * request itself allows a request at least this long plus CANCEL_GRACE_MS.
   */
  timeoutMs?: number;
}

/**
 * A result set read a batch at a time, so a large result never sits in memory.
 * Values are normalized with normalizeValue.
 */
export interface RowCursor {
  readonly columns: readonly DbColumn[];
  /** The next batch of rows as arrays in column order, or null at the end. */
  next(): Promise<unknown[][] | null>;
  /** Release the connection or job. Safe to call twice, and never throws. */
  close(): Promise<void>;
}

export interface DbPool {
  /** Run a statement with positional `?` parameters and return its rows. */
  query(
    sql: string,
    params: readonly QueryParam[],
    options?: DbQueryOptions
  ): Promise<DbRows>;
  /**
   * Run a query and read its rows in batches. The cursor holds one connection
   * or job until it is closed. Optional, so test pools need not implement it.
   */
  openCursor?(sql: string, params: readonly QueryParam[], options: DbCursorOptions): Promise<RowCursor>;
  /**
   * Prepare a statement and close it without running it. Resolves when Db2
   * accepts the statement, and rejects with a DbError carrying the SQLSTATE
   * and SQLCODE when it does not. Optional: JT400 has no prepare-only call.
   */
  prepare?(sql: string): Promise<void>;
  /** Close every connection in the pool. */
  close(): Promise<void>;
}

export interface CreatePoolOptions {
  /**
   * When false, omit the driver's read-only setting so QSYS2.GENERATE_SQL can
   * return its result set. The default connection stays read only.
   */
  readOnly: boolean;
}

export interface DbDriver {
  readonly name: DbDriverName;
  createPool(config: DB2iConfig, options: CreatePoolOptions): Promise<DbPool>;
}

async function importDriver(name: DbDriverName): Promise<DbDriver> {
  switch (name) {
    case 'jt400': {
      const mod = await import('./drivers/jt400.js');
      return mod.jt400Driver;
    }
    case 'odbc': {
      const mod = await import('./drivers/odbc.js');
      return mod.odbcDriver;
    }
    case 'mapepire': {
      const mod = await import('./drivers/mapepire.js');
      return mod.mapepireDriver;
    }
    default: {
      const unknown: never = name;
      throw new Error(`Unknown database driver: ${String(unknown)}`);
    }
  }
}

// One import per driver, shared by every pool that asks for it concurrently
// (several HTTP sessions can open their first connection at the same time).
// A failed import is forgotten so the next pool tries again.
const loading = new Map<DbDriverName, Promise<DbDriver>>();

/**
 * Load the driver module for the configured name.
 */
export function loadDriver(name: DbDriverName): Promise<DbDriver> {
  const existing = loading.get(name);
  if (existing) {
    return existing;
  }
  const pending = importDriver(name);
  loading.set(name, pending);
  pending.catch(() => {
    if (loading.get(name) === pending) {
      loading.delete(name);
    }
  });
  return pending;
}

/** What Db2 reported for a failed statement. Either field may be missing. */
export type SqlDiagnostics = {
  /** Five-character SQLSTATE. ODBC reports its own mapping (42S02 for 42704). */
  sqlstate?: string;
  /** Signed SQLCODE, such as -204 for SQL0204. */
  sqlcode?: number;
};

/**
 * A statement that Db2 rejected. Drivers throw this instead of a plain Error
 * when they know the SQLSTATE or SQLCODE, so callers can look up the cause and
 * recovery for the SQLCODE. The message keeps the `[SQLSTATE] text` shape.
 */
export class DbError extends Error implements SqlDiagnostics {
  readonly sqlstate?: string;
  readonly sqlcode?: number;

  constructor(message: string, diagnostics: SqlDiagnostics, options?: ErrorOptions) {
    super(message, options);
    this.name = 'DbError';
    this.sqlstate = diagnostics.sqlstate;
    this.sqlcode = diagnostics.sqlcode;
  }
}

/**
 * Whether a statement failed because its connection or job is gone (SQLSTATE
 * class 08), for example after the IBM i ended the QZDASOINIT job behind it.
 * IBM i Access reports that as 08S01 with CWBCO1047.
 *
 * @param error - Error thrown by a driver
 */
export function isConnectionLost(error: unknown): boolean {
  return error instanceof DbError && error.sqlstate?.startsWith('08') === true;
}

/**
 * The SQLCODE from a message that starts with a JT400 message ID, such as
 * `[SQL0204] ...`. A statement that fails has a negative SQLCODE.
 */
export function sqlcodeFromMessageId(message: string): number | undefined {
  const match = /^\[SQL(\d{4,5})\]/.exec(message);
  return match ? -Number(match[1]) : undefined;
}

/** How long a cancelled statement gets to end before the caller stops waiting. */
export const CANCEL_GRACE_MS = 10_000;

/**
 * A statement ran past its time limit. `cancelled` is false when the cancel
 * failed, in which case the statement may still be running on the IBM i.
 */
export class QueryTimeoutError extends Error {
  constructor(
    readonly timeoutMs: number,
    readonly cancelled: boolean,
    options?: ErrorOptions
  ) {
    const seconds = Math.round(timeoutMs / 100) / 10;
    const hint = 'Narrow the filter, or add a condition on an indexed column.';
    super(
      cancelled
        ? `Query cancelled on the IBM i after ${seconds} seconds (QUERY_TIMEOUT). ${hint}`
        : `Query stopped after ${seconds} seconds (QUERY_TIMEOUT), but it could not be cancelled and may still be running on the IBM i. ${hint}`,
      options
    );
    this.name = 'QueryTimeoutError';
  }
}

/**
 * A statement stopped because its caller aborted it, such as a cancelled MCP
 * task. `cancelled` is false when the cancel failed, in which case the
 * statement may still be running on the IBM i.
 */
export class QueryAbortedError extends Error {
  constructor(
    readonly cancelled: boolean = true,
    options?: ErrorOptions
  ) {
    super(
      cancelled
        ? 'Query cancelled before it finished.'
        : 'Query stopped before it finished, but it could not be cancelled and may still be running on the IBM i.',
      options
    );
    this.name = 'QueryAbortedError';
  }
}

/** A statement this server stopped, at its time limit or because the caller aborted it. */
export function isStoppedByServer(error: unknown): error is QueryTimeoutError | QueryAbortedError {
  return error instanceof QueryTimeoutError || error instanceof QueryAbortedError;
}

/** @throws QueryAbortedError when the caller already aborted, so nothing more is sent to the IBM i */
export function throwIfQueryAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new QueryAbortedError();
  }
}

/**
 * Settle with `execution`, unless it runs past `timeoutMs` or `signal` aborts.
 * Then call `cancel` and reject with a QueryTimeoutError or QueryAbortedError,
 * even when the cancelled statement returns rows: a cancelled statement's
 * result is not the answer.
 *
 * After a successful cancel the rejection waits up to CANCEL_GRACE_MS for the
 * statement to end, so its connection is idle again before the caller moves on.
 * A failed cancel rejects at once. `execution` is always observed, so a late
 * failure never becomes an unhandled rejection.
 */
export function withQueryTimeout<T>(
  execution: Promise<T>,
  timeoutMs: number,
  cancel: () => Promise<void>,
  signal?: AbortSignal
): Promise<T> {
  if (timeoutMs <= 0 && !signal) {
    return execution;
  }
  return new Promise<T>((resolve, reject) => {
    let stopped = false;
    let timer: NodeJS.Timeout | undefined;
    const stop = (makeError: (cancelled: boolean, options?: ErrorOptions) => Error): void => {
      if (stopped) {
        return;
      }
      stopped = true;
      release();
      cancel().then(
        () => {
          const fail = (): void => reject(makeError(true));
          const grace = setTimeout(fail, CANCEL_GRACE_MS);
          const ended = (): void => {
            clearTimeout(grace);
            fail();
          };
          execution.then(ended, ended);
        },
        (error: unknown) => reject(makeError(false, { cause: error }))
      );
    };
    const onAbort = (): void => stop((cancelled, options) => new QueryAbortedError(cancelled, options));
    const release = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    execution.then(
      (value) => {
        if (!stopped) {
          release();
          resolve(value);
        }
      },
      (error: unknown) => {
        if (!stopped) {
          release();
          reject(error);
        }
      }
    );
    if (timeoutMs > 0) {
      timer = setTimeout(
        () => stop((cancelled, options) => new QueryTimeoutError(timeoutMs, cancelled, options)),
        timeoutMs
      );
    }
    if (signal?.aborted) {
      onAbort();
    } else {
      signal?.addEventListener('abort', onAbort, { once: true });
    }
  });
}

/**
 * Narrow caller parameters to what the drivers bind. `undefined` entries are
 * dropped; anything that is not a string, number, Date or null becomes a string.
 */
export function toParams(params: readonly unknown[]): QueryParam[] {
  return params
    .filter((p) => p !== undefined)
    .map((p) => {
      if (p === null) return null;
      if (typeof p === 'string') return p;
      if (typeof p === 'number') return p;
      if (p instanceof Date) return p;
      return String(p);
    });
}

/**
 * Db2 for i accepts `YYYY-MM-DD HH:MM:SS.ffffff` for a timestamp parameter.
 * The value is rendered in UTC, the same instant a Date represents.
 */
export function toDb2Timestamp(date: Date): string {
  return `${date.toISOString().slice(0, 23).replace('T', ' ')}000`;
}

const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** Bytes as upper-case hex, the way every driver returns binary columns. */
export function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('hex').toUpperCase();
}

/**
 * Make row values safe for JSON. Rows are changed in place; drivers hand over
 * fresh row objects.
 * - node-odbc returns BIGINT as a `bigint`, which `JSON.stringify` rejects. A
 *   value within the safe integer range becomes a number, and a larger one an
 *   exact string, the same as Mapepire returns.
 * - node-odbc returns BINARY, VARBINARY and BLOB as an ArrayBuffer, which
 *   `JSON.stringify` turns into `{}`. Binary values become upper-case hex, the
 *   same as JT400 and Mapepire return.
 */
export function toJsonSafeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      const value = row[key];
      if (typeof value === 'bigint') {
        row[key] = value >= MIN_SAFE && value <= MAX_SAFE ? Number(value) : value.toString();
      } else if (value instanceof ArrayBuffer) {
        row[key] = hex(new Uint8Array(value));
      } else if (value instanceof Uint8Array) {
        row[key] = hex(value);
      }
    }
  }
  return rows;
}

/**
 * The warning a tool returns for columns the driver rounded. Masked columns
 * are left out, since their values are replaced anyway.
 *
 * @param roundedColumns - QueryResult.roundedColumns
 * @param maskedColumns - Upper-case names of the masked columns
 */
export function roundedColumnsWarnings(
  roundedColumns: readonly string[] | undefined,
  maskedColumns: ReadonlySet<string> = new Set()
): string[] | undefined {
  const names = (roundedColumns ?? []).filter((name) => !maskedColumns.has(name.toUpperCase()));
  if (names.length === 0) {
    return undefined;
  }
  return [
    `The ODBC driver rounds DECIMAL and NUMERIC values past 15 digits, so the values in ${names.join(', ')} are not exact. ` +
      'Selecting a column as CAST(<column> AS VARCHAR(40)) keeps every digit, and so do the jt400 and mapepire drivers.',
  ];
}
