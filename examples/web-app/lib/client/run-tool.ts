'use client';

import { readToolResult, sqlOf } from '../results';
import { addExport, forgetRun, saveRun, type RunningTool } from './store';

/** What one direct tool run returned. */
export interface ToolRun {
  /** The arguments the tool ran with. */
  input: Record<string, unknown>;
  output: unknown;
  durationMs?: number;
}

/** A run that finished at once, or one that continues on the server. */
export type StartedRun = { done: ToolRun } | { running: RunningTool };

/** The server refused the run because the browser must sign in again. */
export class SignInNeededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignInNeededError';
  }
}

/** The server no longer has the run, or it was cancelled or failed: there is nothing left to follow. */
export class RunEndedError extends Error {
  constructor(
    message: string,
    /** True when the server no longer knows the run. */
    readonly gone = false,
  ) {
    super(message);
    this.name = 'RunEndedError';
  }
}

const POLL_MS = 3000;
/** Failed polls in a row before giving up; the run itself goes on. */
const MAX_POLL_FAILURES = 5;

interface ApiBody {
  result?: unknown;
  error?: string;
  durationMs?: number;
  signIn?: boolean;
  taskId?: string;
  status?: 'working' | 'completed' | 'failed' | 'cancelled';
}

async function call(url: string, init?: RequestInit): Promise<{ response: Response; body: ApiBody }> {
  const response = await fetch(url, init);
  const body = (await response.json().catch(() => ({}))) as ApiBody;
  if (body.signIn) {
    throw new SignInNeededError(body.error ?? 'Sign in again.');
  }
  return { response, body };
}

function finish(tool: string, input: Record<string, unknown>, output: unknown, durationMs?: number): ToolRun {
  const view = readToolResult(output);
  if (view.exportFile) {
    void addExport({ ...view.exportFile, at: Date.now(), tool, sql: sqlOf(input), input });
  }
  return { input, output, durationMs };
}

/**
 * Start one tool without a model. A long run continues on the server as a
 * task, and is remembered so a reload can follow it again.
 *
 * @param name - Tool name
 * @param args - Tool arguments
 * @returns The finished run, or the running one to pass to {@link followRun}
 * @throws SignInNeededError when the session has ended, Error when the run failed
 */
export async function startTool(name: string, args: Record<string, unknown>): Promise<StartedRun> {
  const startedAt = Date.now();
  const { response, body } = await call('/api/tools/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, arguments: args }),
  });
  if (!response.ok) {
    throw new Error(body.error ?? 'The run failed.');
  }
  if (body.taskId) {
    const running = { taskId: body.taskId, tool: name, input: args, startedAt };
    // Without IndexedDB the run still works, it just does not survive a reload
    await saveRun(running).catch(() => undefined);
    return { running };
  }
  return { done: finish(name, args, body.result, body.durationMs) };
}

async function poll(running: RunningTool): Promise<ToolRun> {
  let failures = 0;
  for (;;) {
    let answer: Awaited<ReturnType<typeof call>> | undefined;
    try {
      answer = await call(`/api/tasks/${encodeURIComponent(running.taskId)}`);
    } catch (error) {
      if (error instanceof SignInNeededError) {
        throw error;
      }
      // Offline for a moment; try again
    }
    if (answer?.response.ok) {
      failures = 0;
      const { status, result, error } = answer.body;
      if (status === 'completed') {
        return finish(running.tool, running.input, result, Date.now() - running.startedAt);
      }
      if (status === 'cancelled' || status === 'failed') {
        throw new RunEndedError(status === 'cancelled' ? 'Cancelled.' : (error ?? 'The run failed.'));
      }
    } else if (answer?.response.status === 404) {
      throw new RunEndedError(answer.body.error ?? 'This run is no longer on the server.', true);
    } else if (++failures >= MAX_POLL_FAILURES) {
      throw new Error(answer?.body.error ?? 'The server cannot be reached. Reload the page to check the run again.');
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

const following = new Map<string, Promise<ToolRun>>();

/**
 * Wait for a run that continues on the server. Several callers can follow the
 * same run. Call `forgetRun` once the outcome is shown.
 *
 * @param running - The run
 * @returns The finished run
 * @throws RunEndedError when it was cancelled, failed or is gone, SignInNeededError when the session has ended
 */
export function followRun(running: RunningTool): Promise<ToolRun> {
  let promise = following.get(running.taskId);
  if (!promise) {
    promise = poll(running).finally(() => following.delete(running.taskId));
    following.set(running.taskId, promise);
  }
  return promise;
}

/**
 * Cancel a run and its statement on the IBM i. Whoever follows it gets a RunEndedError.
 *
 * @param running - The run
 * @throws Error when the server could not be asked
 */
export async function cancelRun(running: RunningTool): Promise<void> {
  const { response, body } = await call(`/api/tasks/${encodeURIComponent(running.taskId)}`, { method: 'DELETE' });
  if (!response.ok && response.status !== 404) {
    throw new Error(body.error ?? 'The run could not be cancelled.');
  }
}

/**
 * Run one tool without a model and wait for its result, and record it in the
 * exports list when it wrote a file.
 *
 * @param name - Tool name
 * @param args - Tool arguments
 * @param onRunning - Called when the run continues on the server
 * @returns The tool result and how long it took
 * @throws SignInNeededError when the session has ended, Error when the run failed
 */
export async function runTool(name: string, args: Record<string, unknown>, onRunning?: (running: RunningTool) => void): Promise<ToolRun> {
  const started = await startTool(name, args);
  if ('done' in started) {
    return started.done;
  }
  const { running } = started;
  onRunning?.(running);
  try {
    const run = await followRun(running);
    void forgetRun(running.taskId);
    return run;
  } catch (error) {
    if (error instanceof RunEndedError) {
      void forgetRun(running.taskId);
    }
    throw error;
  }
}
