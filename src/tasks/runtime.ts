/**
 * MCP Tasks (`io.modelcontextprotocol/tasks`): long tool calls answered with a
 * task the client polls, instead of a request that has to stay open.
 *
 * Off unless MCP_TASKS_ENABLED is set. The SDK marks its tasks module as
 * experimental, so it is imported only then: a change in it cannot stop the
 * server for anyone who does not use tasks.
 *
 * A call starts as usual. When it has not finished after TASK_AFTER_SECONDS and
 * its request declared the extension, it becomes a task and keeps running. The
 * tasks of the process live in one in-memory store, because the HTTP transport
 * builds a server per request. They are lost on restart.
 */

import type { CallToolResult, ServerContext } from '@modelcontextprotocol/server';
import type { InMemoryTaskStore, TasksExtension } from '@modelcontextprotocol/server/ext/tasks';

import { getTaskConfig, MAX_QUERY_TIMEOUT_SECONDS, type TaskConfig } from '../config.js';
import { CANCEL_GRACE_MS } from '../db/driver.js';
import { createChildLogger } from '../utils/logger.js';

const log = createChildLogger({ component: 'tasks' });

type TasksModule = typeof import('@modelcontextprotocol/server/ext/tasks');

/** How often clients are asked to poll. */
const POLL_INTERVAL_MS = 3000;

/** One tool call that may become a task. */
export interface TaskCall {
  ctx: ServerContext;
  /** Who may read and cancel the task. */
  principal: string;
  /** Pool owner of the call. Closing its pools cancels the task first. */
  poolKey: string;
  tool: string;
  /** Milliseconds the call's own time limits allow it to run, 0 for no limit. */
  timeLimitMs: number;
  /** Aborts what the call runs on the IBM i. The statements of the call listen to its signal. */
  controller: AbortController;
  /** Called with the task ID when the call becomes a task, before it finishes. */
  onTask: (taskId: string) => void;
}

interface RunningTask {
  principal: string;
  poolKey: string;
  controller: AbortController;
  /** Settles when the call has ended on the IBM i. Never rejects. */
  ended: Promise<void>;
}

/** The tasks of this process. */
export class TaskRuntime {
  private readonly store: InMemoryTaskStore;
  private readonly running = new Set<RunningTask>();
  /** Sizes of the results kept for polling, dropped once their task has expired. */
  private readonly kept = new Set<{ bytes: number; expiresAt: number }>();
  private closed = false;

  constructor(
    private readonly sdk: TasksModule,
    private readonly config: TaskConfig
  ) {
    this.store = new sdk.InMemoryTaskStore();
  }

  /**
   * The extension for one server instance.
   *
   * @param principal - Who the server's caller is. Only the same caller can
   *   reach a task; for anyone else it does not exist.
   */
  extensionFor(principal: string): TasksExtension {
    return new this.sdk.TasksExtension(this.store, {
      defaultPollIntervalMs: POLL_INTERVAL_MS,
      principal: () => principal,
    });
  }

  /** Whether a request can be answered with a task: 2026-07-28, with the extension declared. */
  accepts(ctx: ServerContext | undefined): ctx is ServerContext {
    return !this.closed && ctx?.mcpReq !== undefined && this.sdk.declaresTasksExtension(ctx);
  }

  /**
   * Answer a call with its result, or with a task when it takes longer than
   * TASK_AFTER_SECONDS. When a limit on tasks is reached, or the client has
   * gone, the call stays synchronous.
   *
   * @param call - The call's caller, limits and abort controller
   * @param work - The call, already started
   */
  async answer(call: TaskCall, work: Promise<CallToolResult>): Promise<CallToolResult> {
    let timer: NodeJS.Timeout | undefined;
    const slow = new Promise<'slow'>((resolve) => {
      timer = setTimeout(() => resolve('slow'), this.config.afterSeconds * 1000);
    });
    const first = await Promise.race([work, slow]).finally(() => clearTimeout(timer));
    if (first !== 'slow') {
      return first;
    }
    if (this.closed || call.ctx.mcpReq.signal?.aborted || !this.hasRoom(call.principal)) {
      return work;
    }
    return this.start(call, work);
  }

  private async start(call: TaskCall, work: Promise<CallToolResult>): Promise<CallToolResult> {
    const { controller, principal, poolKey, tool } = call;
    let settled: () => void = () => undefined;
    const entry: RunningTask = {
      principal,
      poolKey,
      controller,
      ended: new Promise((resolve) => {
        settled = resolve;
      }),
    };
    // Counted before the first await, so calls that turn slow together cannot pass the limit
    this.running.add(entry);
    const end = (): void => {
      this.running.delete(entry);
      settled();
    };

    const ttlMs = this.ttlMs(call.timeLimitMs);
    let handle: Awaited<ReturnType<TasksExtension['create']>>;
    try {
      handle = await this.extensionFor(principal).create(call.ctx, { ttlMs });
    } catch (error) {
      log.warn({ err: error, tool }, 'Could not create a task; the call stays synchronous');
      return work.finally(end);
    }
    const expiresAt = Date.now() + ttlMs;
    const task = this.store.handle(handle.taskId);
    call.onTask(handle.taskId);
    const onAbort = (): void => controller.abort(task.signal.reason);
    if (task.signal.aborted) {
      onAbort();
    } else {
      task.signal.addEventListener('abort', onAbort, { once: true });
    }
    log.info({ taskId: handle.taskId, tool, running: this.running.size }, 'Tool call continues as a task');

    void work
      .catch((error: unknown): CallToolResult => ({
        // What the server answers when a synchronous tool call throws
        content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
        isError: true,
      }))
      .then((result) => task.complete(this.keep(result, expiresAt)))
      .catch((err: unknown) => {
        log.error({ err, taskId: handle.taskId }, 'Could not store the result of a task');
      })
      .finally(() => {
        task.signal.removeEventListener('abort', onAbort);
        end();
      });
    return handle;
  }

  /**
   * How long a task is kept. The SDK counts from creation and aborts a task
   * that expires while it runs, so the call's own time limits come first. A
   * call without a limit gets a day.
   */
  private ttlMs(timeLimitMs: number): number {
    const limit = timeLimitMs > 0 ? timeLimitMs : MAX_QUERY_TIMEOUT_SECONDS * 1000;
    return limit + CANCEL_GRACE_MS + this.config.ttlMinutes * 60_000;
  }

  private hasRoom(principal: string): boolean {
    const own = [...this.running].filter((task) => task.principal === principal).length;
    const reason =
      this.running.size >= this.config.maxConcurrent ? 'TASK_MAX_CONCURRENT'
      : own >= this.config.maxPerUser ? 'TASK_MAX_PER_USER'
      : this.keptBytes() >= this.config.maxResultBytes ? 'TASK_MAX_RESULT_BYTES'
      : undefined;
    if (reason) {
      log.info({ limit: reason, running: this.running.size }, 'Task limit reached; the call stays synchronous');
    }
    return reason === undefined;
  }

  private keptBytes(now = Date.now()): number {
    let bytes = 0;
    for (const entry of this.kept) {
      if (entry.expiresAt <= now) {
        this.kept.delete(entry);
      } else {
        bytes += entry.bytes;
      }
    }
    return bytes;
  }

  /** Count a result against TASK_MAX_RESULT_BYTES, or replace one that does not fit with an error. */
  private keep(result: CallToolResult, expiresAt: number): CallToolResult {
    const bytes = Buffer.byteLength(JSON.stringify(result));
    if (this.keptBytes() + bytes <= this.config.maxResultBytes) {
      this.kept.add({ bytes, expiresAt });
      return result;
    }
    const error =
      'The query finished, but the server has no room to keep its result (TASK_MAX_RESULT_BYTES). ' +
      'Ask for fewer rows or columns, or try again later.';
    log.warn({ bytes, limit: this.config.maxResultBytes }, 'Result of a task dropped: no room to keep it');
    return {
      content: [{ type: 'text', text: error }],
      structuredContent: { success: false, error },
      isError: true,
    };
  }

  /**
   * Cancel the running tasks of one pool owner and wait until their statements
   * have ended. Call before closing the owner's pools: a statement is cancelled
   * over those pools. Finished tasks stay readable until they expire.
   */
  async cancelFor(poolKey: string): Promise<void> {
    await this.cancel([...this.running].filter((task) => task.poolKey === poolKey));
  }

  /** Cancel every running task and drop the finished ones. No call becomes a task afterwards. */
  async close(): Promise<void> {
    this.closed = true;
    await this.cancel([...this.running]);
    this.store.close();
    this.kept.clear();
  }

  private async cancel(tasks: RunningTask[]): Promise<void> {
    if (tasks.length === 0) {
      return;
    }
    log.info({ tasks: tasks.length }, 'Cancelling running tasks');
    for (const task of tasks) {
      task.controller.abort();
    }
    await Promise.all(tasks.map((task) => task.ended));
  }
}

let runtime: TaskRuntime | undefined;

/**
 * Turn tasks on when MCP_TASKS_ENABLED is set. If the installed SDK has no
 * usable tasks module, the server runs without tasks.
 *
 * @throws Error when tasks are on and a TASK_* setting is invalid
 */
export async function initTasks(): Promise<void> {
  runtime = undefined;
  const config = getTaskConfig();
  if (!config) {
    return;
  }
  try {
    runtime = new TaskRuntime(await import('@modelcontextprotocol/server/ext/tasks'), config);
  } catch (err) {
    log.error({ err }, 'MCP_TASKS_ENABLED is set, but the MCP SDK tasks module could not be loaded. Running without tasks.');
    return;
  }
  log.info({ afterSeconds: config.afterSeconds, ttlMinutes: config.ttlMinutes }, 'MCP Tasks enabled (experimental)');
}

/** The tasks of this process, or undefined when tasks are off. */
export function getTaskRuntime(): TaskRuntime | undefined {
  return runtime;
}

/** Cancel the running tasks of a pool owner, before its pools close. */
export async function cancelTasksFor(poolKey: string): Promise<void> {
  await runtime?.cancelFor(poolKey);
}

/** Cancel every running task, for shutdown. */
export async function closeTasks(): Promise<void> {
  await runtime?.close();
}
