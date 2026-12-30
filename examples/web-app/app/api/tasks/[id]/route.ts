import { z } from 'zod';
import { checkFetchSite, checkOrigin, errorResponse } from '@/lib/server/http';
import { cancelTask, readTask, TaskGoneError, withTasks } from '@/lib/server/tasks';

export const dynamic = 'force-dynamic';

const idSchema = z.string().min(1).max(128);

interface Context {
  params: Promise<{ id: string }>;
}

async function answer(context: Context, work: (taskId: string) => Promise<unknown>): Promise<Response> {
  const id = idSchema.safeParse((await context.params).id);
  if (!id.success) {
    return Response.json({ error: 'Invalid task.' }, { status: 400 });
  }
  try {
    return Response.json(await work(id.data));
  } catch (error) {
    if (error instanceof TaskGoneError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    return errorResponse(error);
  }
}

/** Where a long tool run stands, with its result once it is done. */
export async function GET(request: Request, context: Context): Promise<Response> {
  return checkFetchSite(request) ?? answer(context, (taskId) => withTasks((connection) => readTask(connection, taskId)));
}

/** Cancel a long tool run and its statement on the IBM i. */
export async function DELETE(request: Request, context: Context): Promise<Response> {
  return (
    checkOrigin(request) ??
    answer(context, async (taskId) => {
      await withTasks((connection) => cancelTask(connection, taskId));
      return { cancelled: true };
    })
  );
}
