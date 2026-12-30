import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TASKS = 'io.modelcontextprotocol/tasks';
const RESULT = { content: [{ type: 'text', text: 'ok' }], structuredContent: { success: true, rowCount: 1 } };

let endpoint: URL;
vi.mock('@/lib/server/config', () => ({
  getConfig: () => ({ mcpEndpoint: endpoint, appUrl: new URL('http://localhost:3001') }),
}));
vi.mock('@/lib/server/session', () => ({ getSession: vi.fn(async () => ({ save: vi.fn() })) }));
vi.mock('@/lib/server/oauth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/oauth')>()),
  ensureAccessToken: vi.fn(async () => ({ accessToken: 'token-1', changed: false })),
}));

const run = await import('@/app/api/tools/run/route');
const task = await import('@/app/api/tasks/[id]/route');
const { connectTasks, offersTasks, runAsTasks } = await import('@/lib/server/tasks');

/** A small MCP server that speaks just enough 2026-07-28 for the official client. */
const mcp = { status: 'working', offersTasks: true, unauthorized: false, calls: [] as string[], declared: false };
let server: http.Server;

function reply(method: string, params: Record<string, unknown>): { result: unknown } | { error: { code: number; message: string } } {
  const stamps = { createdAt: '2026-12-30T10:00:00Z', lastUpdatedAt: '2026-12-30T10:00:00Z', ttlMs: 60_000, pollIntervalMs: 10 };
  switch (method) {
    case 'server/discover':
      return {
        result: {
          resultType: 'complete',
          supportedVersions: ['2026-07-28'],
          capabilities: { tools: {}, ...(mcp.offersTasks ? { extensions: { [TASKS]: {} } } : {}) },
          serverInfo: { name: 'fake', version: '1' },
          ttlMs: 0,
          cacheScope: 'private',
        },
      };
    case 'tools/list':
      return { result: { resultType: 'complete', tools: [{ name: 'execute_query', inputSchema: { type: 'object' } }], ttlMs: 0, cacheScope: 'private' } };
    case 'tools/call':
      return mcp.offersTasks
        ? { result: { resultType: 'task', taskId: 'task-1', status: 'working', ...stamps } }
        : { result: { resultType: 'complete', ...RESULT } };
    case 'tasks/get':
      if (params.taskId !== 'task-1') {
        return { error: { code: -32602, message: 'Task not found' } };
      }
      return {
        result: {
          resultType: 'complete',
          taskId: 'task-1',
          status: mcp.status,
          ...stamps,
          ...(mcp.status === 'completed' ? { result: { resultType: 'complete', ...RESULT } } : {}),
          ...(mcp.status === 'failed' ? { error: { code: -32603, message: 'It broke' } } : {}),
        },
      };
    case 'tasks/cancel':
      mcp.status = 'cancelled';
      return { result: { resultType: 'complete' } };
    default:
      return { error: { code: -32601, message: `No ${method}` } };
  }
}

beforeEach(async () => {
  Object.assign(mcp, { status: 'working', offersTasks: true, unauthorized: false, calls: [], declared: false });
  server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => (text += String(chunk)));
    req.on('end', () => {
      if (mcp.unauthorized || req.headers.authorization !== 'Bearer token-1') {
        res.writeHead(401).end();
        return;
      }
      const message = JSON.parse(text) as { id?: number; method: string; params?: Record<string, unknown> };
      mcp.calls.push(message.method);
      if (message.method === 'tools/call') {
        mcp.declared = JSON.stringify(message.params?._meta ?? {}).includes(TASKS);
      }
      if (message.id === undefined) {
        res.writeHead(202).end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, ...reply(message.method, message.params ?? {}) }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  endpoint = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`);
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const ORIGIN = { origin: 'http://localhost:3001' };

function start(name = 'execute_query'): Promise<Response> {
  return run.POST(new Request('http://localhost:3001/api/tools/run', { method: 'POST', headers: ORIGIN, body: JSON.stringify({ name, arguments: { sql: 'SELECT 1' } }) }));
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function get(id = 'task-1', headers: Record<string, string> = {}): Promise<Response> {
  return task.GET(new Request(`http://localhost:3001/api/tasks/${id}`, { headers }), context(id));
}

describe('POST /api/tools/run', () => {
  it('answers with the task ID when the server continues the run', async () => {
    const response = await start();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ taskId: 'task-1' });
    expect(mcp.declared).toBe(true);
  });

  it('answers with the result on a server without tasks', async () => {
    mcp.offersTasks = false;
    expect(await (await start()).json()).toMatchObject({ result: RESULT, durationMs: expect.any(Number) });
  });

  it('refuses a tool the server does not list', async () => {
    expect((await start('drop_everything')).status).toBe(404);
    expect(mcp.calls).not.toContain('tools/call');
  });

  it('asks for a new sign-in when the server refuses the token', async () => {
    mcp.unauthorized = true;
    const response = await start();
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ signIn: true });
  });
});

describe('/api/tasks/[id]', () => {
  it('reports the state, then the result', async () => {
    expect(await (await get()).json()).toEqual({ status: 'working' });
    mcp.status = 'completed';
    expect(await (await get()).json()).toMatchObject({ status: 'completed', result: RESULT });
    mcp.status = 'failed';
    expect(await (await get()).json()).toEqual({ status: 'failed', error: 'It broke' });
  });

  it('answers 404 for a task the server does not know', async () => {
    expect((await get('other')).status).toBe(404);
  });

  it('refuses a read another site started', async () => {
    expect((await get('task-1', { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect(mcp.calls).toEqual([]);
  });

  it('cancels, only from this app', async () => {
    const remove = (headers: Record<string, string>) =>
      task.DELETE(new Request('http://localhost:3001/api/tasks/task-1', { method: 'DELETE', headers }), context('task-1'));
    expect((await remove({ origin: 'http://evil.example.com' })).status).toBe(403);
    expect(mcp.calls).toEqual([]);
    expect((await remove(ORIGIN)).status).toBe(200);
    expect(await (await get()).json()).toEqual({ status: 'cancelled' });
  });
});

describe('runAsTasks', () => {
  async function chatTool() {
    const connection = await connectTasks();
    const tools = runAsTasks({ execute_query: { description: 'Run SQL', inputSchema: {} as never } }, connection);
    const execute = (tools.execute_query as unknown as { execute: (args: unknown, options: unknown) => Promise<unknown> }).execute;
    return { connection, execute };
  }

  it('gives the model the result of the finished task', async () => {
    const { connection, execute } = await chatTool();
    const result = execute({ sql: 'SELECT 1' }, {});
    await vi.waitFor(() => expect(mcp.calls).toContain('tasks/get'));
    mcp.status = 'completed';
    expect(await result).toMatchObject(RESULT);
    await connection.close();
  });

  it('cancels the task when the answer is stopped, before the connection closes', async () => {
    const { connection, execute } = await chatTool();
    const controller = new AbortController();
    const result = execute({ sql: 'SELECT 1' }, { abortSignal: controller.signal });
    controller.abort();
    await expect(result).rejects.toThrow();
    await connection.close();
    expect(mcp.calls).toContain('tasks/cancel');
  });

  it('is used only when the server offers tasks', () => {
    expect(offersTasks({ extensions: { [TASKS]: {} } })).toBe(true);
    expect(offersTasks({ tools: {} })).toBe(false);
    expect(offersTasks(undefined)).toBe(false);
  });
});
