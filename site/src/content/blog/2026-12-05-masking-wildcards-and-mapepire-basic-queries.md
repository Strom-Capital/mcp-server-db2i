---
title: Column masking now covers wildcards, and Mapepire works in basic-query-only mode
description: Version 3.8.10 closes ways a query could return masked columns in clear text, and keeps the Mapepire driver working with Mapepire server 2.6, which runs read-only connections in basic-query-only mode.
date: 2026-12-05T12:00:00Z
audience: ibmi
tags: [release, security, masking, drivers, mapepire]
---

Version 3.8.10 of the Model Context Protocol (MCP) server has two fixes worth reading about. The first is a security fix: some queries could return masked columns in clear text. If you have a `masking` section in your business tools YAML, upgrade. The second is for the Mapepire driver. Mapepire server 2.6, bundled with mapepire-js 1.1.1 since 25 November, runs read-only connections in a stricter mode, and every `execute_query` call failed on this driver because of it.

## Column masking and wildcards

Column masking matches result columns by name. A rule such as `redact` on `CUSTOMERS.EMAIL` masks the `EMAIL` column wherever it comes back. To keep that name check honest, the server already refused statements that select a masked column under another name, through an alias or a function such as `UPPER(EMAIL)`.

The wildcard check had gaps. It treated only a bare `SELECT *` as a wildcard, so these statements got through, and the masked column came back unmasked:

- A qualified wildcard in the select list, such as `SELECT C.* FROM MYLIB.CUSTOMERS C`, `MYLIB.CUSTOMERS.*` or `MYLIB/CUSTOMERS.*`.
- A `*` inside a common table expression, a derived table or a subquery, with the columns renamed outside it: `WITH X (A, B) AS (SELECT * FROM MYLIB.CUSTOMERS) SELECT A, B FROM X`.
- A correlation column list on the table itself, `SELECT A FROM MYLIB.CUSTOMERS T (A, B, C)`, which renames columns with no `*` at all.

This affected `execute_query`, `export_query` and business SQL tools.

From 3.8.10:

- A qualified `*` in the outer select list counts as `SELECT *`. Every masked column of that table is masked by name and must be in the result, or no rows are returned.
- Any other `*` that stands for columns is rejected when the statement reads a masked table. `COUNT(*)` and `EXISTS (SELECT * ...)` are still accepted, since they return no columns.
- A correlation column list is rejected when the statement reads a masked table.

If masking protects data that matters, look in the audit log for statements against masked tables that use `.*`, a correlation column list, or a `*` inside a subquery. Those are the ones the old check let through.

Masking in this server is a guard on what the agent receives. It does not limit what the IBM i user profile can read with another client. Db2 row and column access control (RCAC) is the control that holds everywhere, and the [security page](https://docs.db2i-mcp.com/security#column-masking) says the same.

## Mapepire server 2.6 and basic-query-only mode

Mapepire server 2.6 added a basic-query-only mode, and it turns on by itself for any connection with `access=read only`. That is this server's default. In that mode Mapepire accepts a single query over tables and views with unqualified built-in functions only. It refuses schema-qualified functions and table functions with `[42505] Only basic queries are allowed`.

Before running a query, `execute_query` asks Db2 to parse it with `QSYS2.PARSE_STATEMENT`. The schema allowlist and column masking rely on that check. In the new mode the check itself was refused, so no query ran. `get_related_objects`, `get_journal_info` and the explanation for SQL errors failed the same way.

You got the new server in one of two ways:

- npx installed mapepire-js 1.1.1, released on 25 November, which bundles server 2.6.
- A newer Mapepire server JAR was already in `$HOME/.mapepire` or `$HOME/.vscode` on the IBM i, for example from the VS Code extension. mapepire-js uses the newest JAR it finds there, so the version you pin is not always the server that runs.

3.8.10 runs those fixed service statements on the second, writable connection that `get_object_ddl` already opens for `QSYS2.GENERATE_SQL`. Your SQL only ever reaches them as a bound parameter. Your own queries stay on the read-only connection.

That means your own queries now get Mapepire's stricter rule as well. A query such as `SELECT * FROM TABLE(QSYS2.ACTIVE_JOB_INFO())` is refused on this driver, and the error now explains why and what to change. To allow it, set `access=read call` in `DB2I_JDBC_OPTIONS`. The driver then still refuses statements that change data, and `execute_query` still rejects `CALL`. The `odbc` and `jt400` drivers have no such mode. The details are in [Basic-query-only mode](https://docs.db2i-mcp.com/configuration#basic-query-only-mode).

I tested the change on a test system with Mapepire server 2.6 and 2.5.1, and with `odbc` and `jt400` for comparison.

## node-jt400 8

The jt400 driver now accepts node-jt400 8 as well as 7. On Node.js 22.22.2 or later (24.15 or later on Node.js 24), the install picks version 8, which installs without the old `glob` deprecation warnings. On an older Node.js it still uses 7.0.1.

## Upgrading

```bash
npx -y -p mcp-server-db2i@latest mcp-server-db2i
```

Add `-p node-jt400` or `-p @ibm/mapepire-js -p ssh2` for those drivers, as before. With a global install, run `npm install -g mcp-server-db2i` with the same packages. No configuration change is needed. The new rejections only apply to statements that read a masked table.

## What this means for business users

If your IT team set up masking for columns such as email addresses or bank details, those values were not always hidden from the assistant. This release closes those gaps. Your IT team can check the audit log to see whether any query took advantage of them.
