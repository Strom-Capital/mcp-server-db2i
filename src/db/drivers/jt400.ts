/**
 * JT400 (JDBC) driver, backed by node-jt400.
 *
 * node-jt400 loads the native `java` addon when imported, so the import is
 * dynamic and happens only when a jt400 pool is first needed. It is an optional
 * dependency that builds only when a JDK is present at install time.
 */

import type { DB2iConfig } from '../../config.js';
import { buildConnectionConfig } from '../../config.js';
import { kindFromTypeName, normalizeValue } from '../columns.js';
import type {
  CreatePoolOptions,
  DbColumn,
  DbCursorOptions,
  DbDriver,
  DbPool,
  DbQueryOptions,
  DbRows,
  QueryParam,
  RowCursor,
  SqlDiagnostics,
} from '../driver.js';
import { DbError, isStoppedByServer, sqlcodeFromMessageId, throwIfQueryAborted, withQueryTimeout } from '../driver.js';
import { driverInstallHelp } from '../driverPackages.js';

type Row = Record<string, unknown>;

// The subset of node-jt400 used here. Typed locally so the project type-checks
// when the optional package is not installed.
interface Jt400Metadata {
  name: string;
  typeName: string;
  precision: number;
  scale: number;
}

interface Jt400Statement {
  metadata(): Promise<Jt400Metadata[]>;
  /** One row per step, every value as text or null. */
  asIterable(): AsyncIterable<unknown[]>;
  /** Every row, every value as text or null. Closes the statement itself. */
  asArray(): Promise<unknown[][]>;
  close(): Promise<void> | void;
}

interface Jt400Queryable {
  query(sql: string, params: unknown[]): Promise<unknown[]>;
  /** executeUpdate: for statements without a result set. */
  update(sql: string, params: unknown[]): Promise<number>;
  /** A prepared statement whose result set is read row by row. */
  execute(sql: string, params: unknown[]): Promise<Jt400Statement>;
}

interface Jt400Connection extends Jt400Queryable {
  /** Runs `fn` on one pooled connection, then commits (or rolls back on failure). */
  transaction<T>(fn: (connection: Jt400Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void> | void;
}

interface Jt400Module {
  pool(config: ReturnType<typeof buildConnectionConfig>): Jt400Connection;
}

// Imported once and shared by every pool. Concurrent first queries from several
// sessions must not each start their own import. A failed import is forgotten.
let jt400Module: Promise<Jt400Module> | undefined;

function loadJt400(): Promise<Jt400Module> {
  if (!jt400Module) {
    const specifier = 'node-jt400';
    const pending = (import(specifier) as Promise<Jt400Module>).catch((error: unknown) => {
      if (jt400Module === pending) {
        jt400Module = undefined;
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Could not load node-jt400: ${message}\n\n${driverInstallHelp('jt400')}`,
        { cause: error }
      );
    });
    jt400Module = pending;
  }
  return jt400Module;
}

export const jt400Driver: DbDriver = {
  name: 'jt400',

  async createPool(config: DB2iConfig, options: CreatePoolOptions): Promise<DbPool> {
    const { pool } = await loadJt400();
    const connection = pool(buildConnectionConfig(config, { readOnly: options.readOnly }));
    return {
      async query(sql, params, options) {
        try {
          return await runStatement(connection, sql, params, options);
        } catch (error) {
          throw toJt400Error(error);
        }
      },
      openCursor(sql, params, options) {
        return openJt400Cursor(connection, sql, params, options);
      },
      async close() {
        await connection.close();
      },
    };
  },
};

/**
 * Open a cursor inside a transaction, which keeps one pooled connection for
 * as long as the cursor is open. With cancelJob, the job name is read first so
 * an abort can end the statement with QSYS2.CANCEL_SQL. Closing the cursor
 * closes the statement and lets the transaction return its connection.
 */
function openJt400Cursor(
  connection: Jt400Connection,
  sql: string,
  params: readonly QueryParam[],
  options: DbCursorOptions
): Promise<RowCursor> {
  return new Promise<RowCursor>((resolveOpen, rejectOpen) => {
    let opened = false;
    let closed = false;
    let jobName: string | undefined;
    let release: () => void = () => undefined;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    const onAbort = (): void => {
      if (jobName && options.cancelJob) {
        void options.cancelJob(jobName).catch(() => undefined);
      }
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const transaction = connection.transaction(async (pinned) => {
      if (options.cancelJob) {
        const [row] = (await pinned.query('VALUES QSYS2.JOB_NAME', [])) as Row[];
        jobName = String(Object.values(row ?? {})[0] ?? '').trim() || undefined;
      }
      options.signal?.throwIfAborted();
      const statement = await pinned.execute(sql, [...params]);
      try {
        const columns: DbColumn[] = (await statement.metadata()).map(jt400Column);
        const rows = statement.asIterable()[Symbol.asyncIterator]();
        let done = false;

        const cursor: RowCursor = {
          columns,
          async next() {
            if (done || closed) {
              return null;
            }
            const batch: unknown[][] = [];
            try {
              while (batch.length < options.fetchSize) {
                const step = await rows.next();
                if (step.done || !step.value) {
                  done = true;
                  break;
                }
                const values = step.value;
                batch.push(columns.map((column, index) => normalizeValue(values[index], column)));
              }
            } catch (error) {
              throw toJt400Error(error);
            }
            return batch.length > 0 ? batch : null;
          },
          async close() {
            if (closed) {
              return;
            }
            closed = true;
            options.signal?.removeEventListener('abort', onAbort);
            release();
            await transaction.catch(() => undefined);
          },
        };
        opened = true;
        resolveOpen(cursor);
        await released;
      } finally {
        await Promise.resolve(statement.close()).catch(() => undefined);
      }
    });

    // Observed at once, so a failure before the cursor opens rejects the open
    // instead of becoming an unhandled rejection.
    transaction.catch((error: unknown) => {
      if (!opened) {
        options.signal?.removeEventListener('abort', onAbort);
        rejectOpen(toJt400Error(error));
      }
    });
  });
}

/** The part of a java.sql.SQLException proxy that node-java exposes. */
interface JavaSqlException {
  getSQLStateSync(): string | null;
  getErrorCodeSync(): number;
}

function isJavaSqlException(value: unknown): value is JavaSqlException {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Partial<JavaSqlException>).getSQLStateSync === 'function' &&
    typeof (value as Partial<JavaSqlException>).getErrorCodeSync === 'function'
  );
}

/**
 * What the JT400 connection pool throws, instead of an SQLException, for the
 * first statement after the IBM i ended the job behind a pooled connection.
 * Reported as SQLSTATE 08003 (connection does not exist), so the connection
 * manager opens a new pool and runs the statement again.
 */
const CONNECTION_GONE = /ConnectionPoolException: The connection does not exist/;
const CONNECTION_GONE_SQLSTATE = '08003';

/**
 * The SQLSTATE and SQLCODE of a failed statement. node-jt400 throws an Oops
 * error whose cause is node-java's error, whose cause in turn is the Java
 * SQLException. If that cannot be read, the SQLCODE comes from the `[SQLnnnn]`
 * message ID at the start of the message.
 */
function jt400Diagnostics(error: Error): SqlDiagnostics {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth++) {
    if (current instanceof Error && CONNECTION_GONE.test(current.message)) {
      return { sqlstate: CONNECTION_GONE_SQLSTATE };
    }
    if (isJavaSqlException(current)) {
      try {
        const sqlstate = current.getSQLStateSync() ?? undefined;
        const sqlcode = current.getErrorCodeSync();
        return { sqlstate, sqlcode: sqlcode !== 0 ? sqlcode : undefined };
      } catch {
        break;
      }
    }
    current = (current as { cause?: unknown }).cause;
  }
  return { sqlcode: sqlcodeFromMessageId(error.message) };
}

/**
 * Rewrite a node-jt400 error as a DbError with `[SQLSTATE] message`, the same
 * shape as the other drivers. Other errors pass through unchanged.
 */
function toJt400Error(error: unknown): unknown {
  if (!(error instanceof Error) || isStoppedByServer(error)) {
    return error;
  }
  const diagnostics = jt400Diagnostics(error);
  if (diagnostics.sqlstate === undefined && diagnostics.sqlcode === undefined) {
    return error;
  }
  const message = diagnostics.sqlstate ? `[${diagnostics.sqlstate}] ${error.message}` : error.message;
  return new DbError(message, diagnostics, { cause: error });
}

/**
 * Run a query and return its rows keyed by column name. node-jt400's query()
 * returns BLOB values as base64; a prepared statement returns them as hex, the
 * same as the other drivers. Duplicate column names keep the last value, as
 * query() does.
 *
 * asArray() closes the statement on success and on failure, and a second
 * close() would return the connection to the pool twice, so the statement is
 * closed here only when reading the metadata fails.
 */
async function queryRows(target: Jt400Queryable, sql: string, params: readonly QueryParam[]): Promise<DbRows> {
  const statement = await target.execute(sql, [...params]);
  let columns: Jt400Metadata[];
  try {
    columns = await statement.metadata();
  } catch (error) {
    await Promise.resolve(statement.close()).catch(() => undefined);
    throw error;
  }
  const values = await statement.asArray();
  const rows: DbRows = values.map((value) => {
    const row: Row = {};
    columns.forEach((column, index) => {
      row[column.name] = value[index] ?? null;
    });
    return row;
  });
  rows.columns = columns.map(jt400Column);
  return rows;
}

function jt400Column(column: Jt400Metadata): DbColumn {
  return {
    name: column.name,
    kind: kindFromTypeName(column.typeName),
    dbType: column.typeName,
    precision: column.precision,
    scale: column.scale,
  };
}

/**
 * Run a statement, cancelling it with QSYS2.CANCEL_SQL once it runs past the
 * time limit or its caller aborts it. node-jt400 exposes neither a query timeout nor a cancel, and its
 * pool does not say which connection ran a statement. A transaction keeps one
 * connection for its callback, so the job name read first is the job that runs
 * the statement.
 *
 * Without a limit or a way to cancel, the statement runs as a plain query. With
 * a limit and no cancel, the caller stops waiting while the statement goes on.
 */
async function runStatement(
  connection: Jt400Connection,
  sql: string,
  params: readonly QueryParam[],
  options: DbQueryOptions | undefined
): Promise<DbRows> {
  const timeoutMs = options?.timeoutMs ?? 0;
  const cancelJob = options?.cancelJob;
  const run = async (target: Jt400Queryable): Promise<DbRows> => {
    if (options?.noResultSet) {
      await target.update(sql, [...params]);
      return [];
    }
    return queryRows(target, sql, params);
  };
  const signal = options?.signal;
  if ((timeoutMs <= 0 && !signal) || !cancelJob) {
    const execution = run(connection);
    return withQueryTimeout(execution, timeoutMs, () =>
      Promise.reject(new Error('No connection is available to cancel the statement')),
      signal
    );
  }

  let jobName: string | undefined;
  const execution = connection.transaction(async (pinned) => {
    const [row] = (await pinned.query('VALUES QSYS2.JOB_NAME', [])) as Row[];
    jobName = String(Object.values(row ?? {})[0] ?? '').trim() || undefined;
    throwIfQueryAborted(signal);
    return run(pinned);
  });
  return withQueryTimeout(execution, timeoutMs, async () => {
    if (!jobName) {
      throw new Error('The job running the statement is not known yet');
    }
    await cancelJob(jobName);
  }, signal);
}
