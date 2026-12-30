/**
 * MCP Tasks over HTTP: a long tool call becomes a task, driven by the official
 * tasks client against a fake jt400 pool whose statements wait until cancelled
 * or released.
 */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { TasksClientExtension } from '@modelcontextprotocol/client/ext/tasks';

const db = vi.hoisted(() => ({
  /** Release functions of the statements that are waiting. */
  waiting: [] as Array<(rows: Record<string, unknown>[]) => void>,
  cancels: 0,
  /** What happened on the fake IBM i, in order. */
  events: [] as string[],
}));

vi.mock('node-jt400', async () => {
  const { withExecute } = await import('./helpers/jt400Fake.js');
  return {
    pool: vi.fn(() =>
      withExecute({
        query: async (sql: string) => {
          if (sql === 'CALL QSYS2.CANCEL_SQL(?)') {
            db.cancels += 1;
            db.events.push('cancel');
            for (const finish of db.waiting.splice(0)) finish([{ N: -1 }]);
            return [];
          }
          if (sql === 'VALUES QSYS2.JOB_NAME') {
            return [{ J: '123456/QUSER/QZDASOINIT' }];
          }
          if (sql.includes('MYLIB.SLOW')) {
            return new Promise((resolve) => {
              db.waiting.push(resolve);
            });
          }
          return [{ ORDERNO: 1001 }];
        },
        close: async () => {
          db.events.push('close');
        },
      })
    ),
  };
});

import { getTokenManager } from '../src/auth/tokenManager.js';
import { closeAllSessionPools } from '../src/db/connection.js';
import { resetSystems } from '../src/systems.js';
import { closeTasks, initTasks } from '../src/tasks/runtime.js';
import { createHttpApp } from '../src/transports/http.js';
import { closeAuditLog, initAuditLog } from '../src/utils/auditLog.js';

const SLOW = { name: 'execute_query', arguments: { sql: 'SELECT * FROM MYLIB.SLOW' } };
const FAST = { name: 'execute_query', arguments: { sql: 'SELECT * FROM MYLIB.ORDERS' } };

describe('MCP Tasks', () => {
  const originalEnv = process.env;
  const clients: Client[] = [];
  let dir: string;
  let auditFile: string;
  let server: http.Server;
  let baseUrl: string;

  async function start(env: Record<string, string> = {}): Promise<void> {
    process.env = {
      ...originalEnv,
      MCP_AUTH_MODE: 'required',
      MCP_SESSION_MODE: 'stateless',
      DB2I_DRIVER: 'jt400',
      DB2I_HOSTNAME: 'ibmi.example.com',
      DB2I_USERNAME: 'MCPREAD',
      DB2I_PASSWORD: 'secret',
      QUERY_PARSE_CHECK: 'false',
      MCP_AUDIT_LOG: auditFile,
      MCP_TASKS_ENABLED: 'true',
      TASK_AFTER_SECONDS: '1',
      ...env,
    };
    delete process.env.DB2I_PROFILES;
    delete process.env.QUERY_ALLOWED_SCHEMAS;
    resetSystems();
    initAuditLog();
    await initTasks();
    server = http.createServer(createHttpApp());
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'db2i-tasks-'));
    auditFile = path.join(dir, 'audit.jsonl');
    db.waiting.length = 0;
    db.cancels = 0;
    db.events.length = 0;
  });

  afterEach(async () => {
    await closeTasks();
    await Promise.all(clients.splice(0).map((client) => client.close().catch(() => undefined)));
    await getTokenManager().shutdown();
    await closeAllSessionPools();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    closeAuditLog();
    process.env = originalEnv;
    await initTasks();
    resetSystems();
    rmSync(dir, { recursive: true, force: true });
  });

  async function signIn(username: string): Promise<string> {
    const res = await fetch(`${baseUrl}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password: 'callerpass' }),
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { access_token: string }).access_token;
  }

  async function connect(token: string, options: { tasks?: boolean; legacy?: boolean } = {}) {
    const tasks = new TasksClientExtension();
    const client = new Client(
      { name: 'tasks-test', version: '1' },
      {
        ...(options.legacy ? {} : { versionNegotiation: { mode: 'auto' as const } }),
        ...(options.tasks === false ? {} : { extensions: [tasks] }),
      }
    );
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      })
    );
    clients.push(client);
    return { client, tasks };
  }

  /** Start a slow query and return its task ID. */
  async function startTask(tasks: TasksClientExtension): Promise<string> {
    const outcome = await tasks.callTool(SLOW);
    if (outcome.kind !== 'task') {
      throw new Error('Expected a task');
    }
    return outcome.task.taskId;
  }

  function release(rows: Record<string, unknown>[] = [{ ORDERNO: 1001 }]): void {
    for (const finish of db.waiting.splice(0)) finish(rows);
  }

  function auditCalls(): Array<Record<string, unknown>> {
    return readFileSync(auditFile, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((line) => line.tool === 'execute_query');
  }

  it('answers a fast call with its result', async () => {
    await start();
    const { tasks } = await connect(await signIn('CALLER'));
    const outcome = await tasks.callTool(FAST);
    expect(outcome.kind).toBe('result');
    expect(auditCalls()[0]).not.toHaveProperty('taskId');
  });

  it('turns a slow call into a task with the result a synchronous call has', async () => {
    await start();
    const { client, tasks } = await connect(await signIn('CALLER'));
    expect(client.getServerCapabilities()?.extensions).toHaveProperty(['io.modelcontextprotocol/tasks']);
    const taskId = await startTask(tasks);
    expect((await tasks.get(taskId)).status).toBe('working');

    release();
    const done = await tasks.waitFor(taskId, { pollIntervalMs: 20 });
    if (done.status !== 'completed') {
      throw new Error(`Expected a completed task, got ${done.status}`);
    }
    const plain = await tasks.callTool(FAST);
    if (plain.kind !== 'result') {
      throw new Error('Expected a result');
    }
    expect(done.result.structuredContent).toEqual(plain.result.structuredContent);
    expect(done.result.content).toEqual(plain.result.content);
    expect(auditCalls()[0]).toMatchObject({ outcome: 'success', taskId, rowCount: 1 });
  });

  it('cancels the statement on the IBM i with tasks/cancel', async () => {
    await start();
    const { tasks } = await connect(await signIn('CALLER'));
    const taskId = await startTask(tasks);
    await tasks.cancel(taskId);
    expect((await tasks.get(taskId)).status).toBe('cancelled');
    await vi.waitFor(() => expect(db.cancels).toBe(1));
    await vi.waitFor(() => expect(auditCalls()[0]).toMatchObject({ outcome: 'error', errorKind: 'cancelled', taskId }));
  });

  it('hides a task from another user, and shows it to the same user after a new sign-in', async () => {
    await start();
    const { tasks } = await connect(await signIn('CALLER'));
    const taskId = await startTask(tasks);

    const other = await connect(await signIn('OTHER'));
    await expect(other.tasks.get(taskId)).rejects.toThrow('Task not found');
    await expect(other.tasks.cancel(taskId)).rejects.toThrow('Task not found');
    expect(db.cancels).toBe(0);

    const again = await connect(await signIn('caller'));
    expect((await again.tasks.get(taskId)).status).toBe('working');
  });

  it('cancels running tasks before the pools of a signed-out user close', async () => {
    await start();
    const token = await signIn('CALLER');
    const { tasks } = await connect(token);
    const taskId = await startTask(tasks);
    db.events.length = 0;
    await getTokenManager().revokeToken(token);
    await vi.waitFor(() => expect(db.events).toContain('close'));
    expect(db.events[0]).toBe('cancel');

    const again = await connect(await signIn('CALLER'));
    const task = await again.tasks.get(taskId);
    expect(task).toMatchObject({ status: 'completed', result: { isError: true } });
  });

  it('cancels running tasks when the server stops, and starts no new ones', async () => {
    await start();
    const { tasks } = await connect(await signIn('CALLER'));
    await startTask(tasks);
    await closeTasks();
    expect(db.cancels).toBe(1);
  });

  it('keeps the call synchronous when the user has TASK_MAX_PER_USER tasks', async () => {
    await start({ TASK_MAX_PER_USER: '1' });
    const { tasks } = await connect(await signIn('CALLER'));
    await startTask(tasks);
    const second = tasks.callTool(SLOW);
    await new Promise((resolve) => setTimeout(resolve, 1300));
    release();
    expect((await second).kind).toBe('result');
  });

  it('says so when there is no room to keep a result', async () => {
    await start({ TASK_MAX_RESULT_BYTES: '1024' });
    const { tasks } = await connect(await signIn('CALLER'));
    const taskId = await startTask(tasks);
    release(Array.from({ length: 200 }, (_, i) => ({ ORDERNO: 1001 + i })));
    const done = await tasks.waitFor(taskId, { pollIntervalMs: 20 });
    expect(done).toMatchObject({
      status: 'completed',
      result: { isError: true, structuredContent: { error: expect.stringContaining('TASK_MAX_RESULT_BYTES') } },
    });
  });

  it.each([
    ['does not declare the extension', { tasks: false }],
    ['is on an earlier protocol version', { tasks: false, legacy: true }],
  ])('stays synchronous for a client that %s', async (_name, options) => {
    await start();
    const { client } = await connect(await signIn('CALLER'), options);
    const call = client.callTool(SLOW);
    await new Promise((resolve) => setTimeout(resolve, 1300));
    release();
    expect((await call).structuredContent).toMatchObject({ success: true, rowCount: 1 });
  });

  it('is off by default: not advertised, and calls stay synchronous', async () => {
    await start({ MCP_TASKS_ENABLED: '' });
    const { client, tasks } = await connect(await signIn('CALLER'));
    expect(client.getServerCapabilities()?.extensions ?? {}).not.toHaveProperty(['io.modelcontextprotocol/tasks']);
    const call = tasks.callTool(SLOW);
    await new Promise((resolve) => setTimeout(resolve, 1300));
    release();
    expect((await call).kind).toBe('result');
  });

  it('refuses an invalid setting only when tasks are on', async () => {
    await start({ MCP_TASKS_ENABLED: 'false', TASK_AFTER_SECONDS: '0' });
    await expect(initTasks()).resolves.toBeUndefined();
    process.env.MCP_TASKS_ENABLED = 'true';
    await expect(initTasks()).rejects.toThrow('TASK_AFTER_SECONDS');
  });
});
