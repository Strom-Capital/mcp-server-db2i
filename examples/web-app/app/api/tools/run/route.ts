import { z } from 'zod';
import { checkOrigin, errorResponse } from '@/lib/server/http';
import { withTasks } from '@/lib/server/tasks';
import { startListedTool, ToolNotOfferedError } from '@/lib/server/tools';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const bodySchema = z.object({
  name: z.string().trim().min(1).max(128),
  arguments: z.record(z.string(), z.unknown()).default({}),
});

/**
 * Run one MCP tool directly, without a model: the tool forms and exports run
 * again. When the server continues a long run as a task, the answer holds the
 * task ID, and the browser follows it at `/api/tasks/<id>`.
 */
export async function POST(request: Request): Promise<Response> {
  const refused = checkOrigin(request);
  if (refused) {
    return refused;
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) {
    return Response.json({ error: 'Invalid tool request.' }, { status: 400 });
  }
  const started = Date.now();
  try {
    const outcome = await withTasks((connection) => startListedTool(connection, parsed.data.name, parsed.data.arguments));
    return outcome.kind === 'task'
      ? Response.json({ taskId: outcome.task.taskId })
      : Response.json({ result: outcome.result, durationMs: Date.now() - started });
  } catch (error) {
    if (error instanceof ToolNotOfferedError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    return errorResponse(error);
  }
}
