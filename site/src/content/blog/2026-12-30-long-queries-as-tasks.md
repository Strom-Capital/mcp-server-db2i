---
title: Long queries can continue in the background
description: Version 3.9 can hand a long query or export back to the client as an MCP task, so the assistant can check on it, collect the result later or cancel it on the IBM i. Experimental and off by default.
date: 2026-12-30T18:00:00Z
audience: ibmi
tags: [release, tasks, web-app]
---

A tool call is one request, and the client waits until it ends. That is fine for a query that takes two seconds. For a month-end report that takes five minutes, the client or a proxy in between may give up first. The query then keeps running on the IBM i until `QUERY_TIMEOUT` stops it, and nobody gets the result. Version 3.9 adds another way: a call that takes long can continue as a task.

This uses the Tasks extension of the Model Context Protocol (MCP). It is experimental and off by default.

## What happens to a long query

With `MCP_TASKS_ENABLED=true`, `execute_query`, `export_query` and your business SQL tools start as before. If the call finishes within 20 seconds, the client gets the result and nothing is different.

If it takes longer, the client gets a task ID, and the query keeps running on the IBM i. The client checks the task now and then, and collects the result when it is ready. It is the same result the call would have returned.

The client can also cancel the task. That cancels the statement on the IBM i, not just the waiting.

## In Claude Code

In an interactive Claude Code session, the query moves to the background and you can go on with something else. `/tasks` shows what is running, and `x` stops it. You can also ask Claude to stop it.

<figure class="shot wide">
  <img class="light" src="/images/blog/claude-code-task-panel.png" width="1768" height="916" alt="Claude Code after a question about the most ordered items: Claude says the query is still running as a background task, and the /tasks panel below shows db2i/execute_query with the status working, its runtime, and the key x to stop it" />
  <img class="dark" src="/images/blog/claude-code-task-panel-dark.png" width="1768" height="954" alt="Claude Code after a question about the most ordered items: Claude says the query is still running as a background task, and the /tasks panel below shows db2i/execute_query with the status working, its runtime, and the key x to stop it" />
  <figcaption>A running query in Claude Code. Sample data, recorded with <code>TASK_AFTER_SECONDS=2</code>.</figcaption>
</figure>

When the query finishes, Claude picks up the result and answers.

<figure class="shot wide">
  <img class="light" src="/images/blog/claude-code-task-done.png" width="1768" height="878" alt="Claude Code reports that the MCP task completed, then answers that item A-1040 is ordered most with 18,412 orders, with a table of the top five items" />
  <img class="dark" src="/images/blog/claude-code-task-done-dark.png" width="1768" height="878" alt="Claude Code reports that the MCP task completed, then answers that item A-1040 is ordered most with 18,412 orders, with a table of the top five items" />
  <figcaption>The answer arrives when the task completes. Sample data.</figcaption>
</figure>

I tested this with Claude Code 2.1.358. In non-interactive mode (`claude -p`) it did not ask for a task, so the call waited for the result as usual.

The [example web app](/blog/a-chat-app-without-a-subscription-for-everyone) supports tasks too. On its Tools page, a long run shows a Cancel button, and you can leave the page or reload it and come back. In the chat, stopping an answer also cancels its query.

I have not tested claude.ai with tasks yet. A client that does not support the extension sees no change: its calls stay open until the query ends.

## What stays the same

The read-only connection, the SQL validator, the library (schema) allowlist, row limits, column masking and the rate limit all apply when the call starts. A task does not get around any of them.

`QUERY_TIMEOUT` and `EXPORT_TIMEOUT` still cancel the statement. The default query timeout is 120 seconds, so a five-minute report needs a higher limit, with or without tasks.

## Before you turn it on

- **Authority to cancel.** With the `jt400` and `mapepire` drivers, cancelling a statement needs `*JOBCTL` special authority or the `QIBM_DB_SQLADM` function usage. Without it, the task is cancelled for the client, but the statement runs on. `QUERY_TIMEOUT` has the same requirement.
- **Load.** Long queries become practical, so you may see more of them. One user can have 3 tasks running, and all users together 10. Past that, a call stays an ordinary call. You can change both limits.
- **Who can read a result.** With OAuth sign-in, a task belongs to the IBM i user who started it. With a shared token or no authentication, all callers count as one user, so anyone with the task ID can read it.
- **Memory only.** Results are kept in the server's memory until they expire. A restart cancels running tasks and forgets finished ones.

I checked completing and cancelling on a real IBM i with `odbc`, `jt400` and `mapepire`. After each cancel, the waiting job was gone from the system.

It is marked experimental because the MCP SDK marks its own support that way, and may change it in a minor release. The server loads that part of the SDK only when you turn tasks on.

## Upgrading

```bash
npx -y -p mcp-server-db2i@latest mcp-server-db2i
```

Add `-p node-jt400` or `-p @ibm/mapepire-js -p ssh2` for those drivers, as before. Nothing changes until you set this:

```bash
MCP_TASKS_ENABLED=true
```

`TASK_AFTER_SECONDS` changes the 20 seconds. The other settings are in [Long-running queries](https://docs.db2i-mcp.com/configuration#long-running-queries-mcp-tasks), and the [security page](https://docs.db2i-mcp.com/security#mcp-tasks) covers who can read a task.

## What this means for business users

Some questions take the system a few minutes to answer. If your IT team turns this on and your assistant supports it, you can carry on while the answer is prepared, or stop it if you asked for the wrong thing.
