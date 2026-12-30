import 'server-only';

import { Client, StreamableHTTPClientTransport, type CallToolResult } from '@modelcontextprotocol/client';
import { TASKS_EXTENSION_ID, TasksClientExtension } from '@modelcontextprotocol/client/ext/tasks';
import type { ToolSet } from 'ai';
import { getConfig } from './config';
import { CLIENT_NAME, CLIENT_VERSION, connectSignedIn } from './mcp';

/** How long one call may take when the server does not continue it as a task; the routes' `maxDuration`. */
export const CALL_TIMEOUT_MS = 300_000;

/** `Invalid params`, the answer for a task that expired or belongs to someone else. */
const INVALID_PARAMS = -32602;

/** The task expired, the server restarted, or it belongs to another user. */
export class TaskGoneError extends Error {
  constructor() {
    super('This run is no longer on the server. Run it again.');
    this.name = 'TaskGoneError';
  }
}

/**
 * A client for MCP Tasks, which `@ai-sdk/mcp` does not support. Against a
 * server without tasks it calls tools as usual.
 */
export interface TasksConnection {
  client: Client;
  tasks: TasksClientExtension;
  /** Calls that still need the connection, such as one waiting to be cancelled. */
  inFlight: Set<Promise<unknown>>;
  close: () => Promise<void>;
}

/** Where a run stands, as the browser sees it. */
export type TaskState =
  | { status: 'working' }
  | { status: 'cancelled' }
  | { status: 'failed'; error: string }
  | { status: 'completed'; result: CallToolResult };

/**
 * Whether the server offers MCP Tasks (`MCP_TASKS_ENABLED`).
 *
 * @param capabilities - The capabilities the server reported
 * @returns True when long calls can continue as a task
 */
export function offersTasks(capabilities: unknown): boolean {
  const extensions = (capabilities as { extensions?: Record<string, unknown> } | undefined)?.extensions;
  return !!extensions && TASKS_EXTENSION_ID in extensions;
}

/**
 * Connect a tasks client as the signed-in user.
 *
 * @returns The connection; its close function never throws
 * @throws SignInRequiredError when the browser is not signed in, or the server refuses the token
 */
export async function connectTasks(): Promise<TasksConnection> {
  const tasks = new TasksClientExtension();
  const { connected: client } = await connectSignedIn(async (accessToken) => {
    const connecting = new Client(
      { name: CLIENT_NAME, version: CLIENT_VERSION },
      { versionNegotiation: { mode: 'auto' }, extensions: [tasks] },
    );
    await connecting.connect(
      new StreamableHTTPClientTransport(getConfig().mcpEndpoint, {
        requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
      }),
    );
    return connecting;
  });
  const inFlight = new Set<Promise<unknown>>();
  return {
    client,
    tasks,
    inFlight,
    close: async () => {
      await Promise.allSettled(inFlight);
      await client.close().catch(() => undefined);
    },
  };
}

/**
 * Run work with a tasks client and close it afterwards.
 *
 * @param work - What to do with the connection
 * @returns What `work` returns
 */
export async function withTasks<T>(work: (connection: TasksConnection) => Promise<T>): Promise<T> {
  const connection = await connectTasks();
  try {
    return await work(connection);
  } finally {
    await connection.close();
  }
}

function goneOr(error: unknown): unknown {
  return (error as { code?: unknown } | undefined)?.code === INVALID_PARAMS ? new TaskGoneError() : error;
}

/**
 * Where a task stands, with its result once it has one.
 *
 * @param connection - Connected tasks client
 * @param taskId - The task
 * @returns The state
 * @throws TaskGoneError when the server does not know the task for this user
 */
export async function readTask({ tasks }: TasksConnection, taskId: string): Promise<TaskState> {
  const task = await tasks.get(taskId).catch((error: unknown) => {
    throw goneOr(error);
  });
  switch (task.status) {
    case 'completed':
      return { status: 'completed', result: task.result as CallToolResult };
    case 'failed':
      return { status: 'failed', error: task.error.message };
    case 'cancelled':
      return { status: 'cancelled' };
    default:
      return { status: 'working' };
  }
}

/**
 * Cancel a task, which cancels its statement on the IBM i.
 *
 * @param connection - Connected tasks client
 * @param taskId - The task
 * @throws TaskGoneError when the server does not know the task for this user
 */
export async function cancelTask({ tasks }: TasksConnection, taskId: string): Promise<void> {
  await tasks.cancel(taskId).catch((error: unknown) => {
    throw goneOr(error);
  });
}

async function callToEnd({ tasks }: TasksConnection, name: string, args: Record<string, unknown>, signal?: AbortSignal) {
  // Not aborted with the signal: the task ID is needed to cancel the query
  const outcome = await tasks.callTool({ name, arguments: args }, { timeout: CALL_TIMEOUT_MS });
  if (outcome.kind === 'result') {
    return outcome.result;
  }
  const { taskId } = outcome.task;
  try {
    const done = await tasks.waitFor(taskId, { signal });
    if (done.status === 'completed') {
      return done.result as CallToolResult;
    }
    throw new Error(done.status === 'failed' ? done.error.message : 'The run was cancelled.');
  } catch (error) {
    if (signal?.aborted) {
      await tasks.cancel(taskId);
    }
    throw error;
  }
}

/**
 * Let the chat's tools continue as tasks. The model gets the same results.
 * When the answer is stopped, the running query is cancelled on the IBM i.
 *
 * @param tools - Tools from `@ai-sdk/mcp`
 * @param connection - Connected tasks client; closing it waits for cancellations
 * @returns The same tools, run through the tasks client
 */
export function runAsTasks<T extends ToolSet>(tools: T, connection: TasksConnection): T {
  const wrapped = Object.entries(tools).map(([name, tool]) => {
    const execute = async (args: unknown, options?: { abortSignal?: AbortSignal }) => {
      const signal = options?.abortSignal;
      signal?.throwIfAborted();
      const call = callToEnd(connection, name, (args ?? {}) as Record<string, unknown>, signal);
      const settled = call.catch(() => undefined).finally(() => connection.inFlight.delete(settled));
      connection.inFlight.add(settled);
      if (!signal) {
        return call;
      }
      const stopped = new Promise<never>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
      });
      return Promise.race([call, stopped]);
    };
    return [name, { ...tool, execute }];
  });
  return Object.fromEntries(wrapped) as T;
}
