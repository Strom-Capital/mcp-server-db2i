---
title: "Development"
description: "Set up a development environment, run the tests, and add a tool."
---

This guide covers setting up a development environment and contributing to mcp-server-db2i.

## Prerequisites

- **Node.js** 22 or higher (required for `--env-file` flag)
- **unixODBC** and the **IBM i Access ODBC Driver** for the default `odbc` driver (see [Database Drivers](configuration.md#database-drivers))
- **JDK** 11 or higher, optional. Only needed to build and run the `jt400` driver: `npm install` builds its Java bridge when a JDK is present and skips it otherwise. The tests mock both drivers, but `npm run typecheck` needs both packages installed, and CI builds both
- **npm** or **yarn**
- Access to an IBM i system (for integration testing)

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/Strom-Capital/mcp-server-db2i.git
cd mcp-server-db2i
```

### 2. Install Dependencies

```bash
nvm use
npm install
```

`nvm use` reads `.nvmrc` and switches to Node 22. fnm and mise read the same file. `.npmrc` sets `engine-strict`, so `npm install` fails on an older Node instead of building the native modules for the wrong version. If you switch Node versions later, run `npm rebuild` so the native module matches.

### 3. Configure Environment

Create a `.env` file:

```env
DB2I_HOSTNAME=your-ibm-i-host.com
DB2I_USERNAME=your-username
DB2I_PASSWORD=your-password
DB2I_SCHEMA=your-schema

# Development settings
LOG_LEVEL=debug
LOG_PRETTY=true
```

### 4. Run in Development Mode

```bash
npm run dev
```

This uses `tsx` to run TypeScript directly. It does not restart on changes.

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Run the TypeScript source with `tsx` |
| `npm run build` | Build the result view, then compile TypeScript to JavaScript |
| `npm run build:ui` | Build the result view only (`ui/result` to `src/ui/resultHtml.generated.ts`). `dev`, `test` and `typecheck` run it first |
| `npm start` | Run production build |
| `npm test` | Run tests |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Run ESLint |
| `npm run lint:fix` | Run ESLint with auto-fix |
| `npm run typecheck` | Type-check `src` and `tests` |

## Project Structure

```
mcp-server-db2i/
├── src/
│   ├── index.ts           # Entry point: startup checks, transports, shutdown
│   ├── cli.ts             # Command-line flags and validate-tools
│   ├── server.ts          # MCP server factory and tool registration
│   ├── systems.ts         # DB2I_PROFILES and the per-call target system
│   ├── resources.ts       # MCP resources and name completion
│   ├── prompts.ts         # MCP prompts
│   ├── config.ts          # Configuration loading
│   ├── openapi.ts         # OpenAPI specification
│   ├── auth/              # Authentication (HTTP): tokens and middleware
│   ├── db/                # Database layer
│   │   ├── connection.ts  # Connection pools per caller and system
│   │   ├── driver.ts      # Driver interface
│   │   ├── drivers/       # jt400, odbc and mapepire implementations
│   │   ├── queries.ts     # Catalog queries
│   │   ├── sqlErrorInfo.ts # Cause and recovery for failed statements
│   │   ├── indexAdvice.ts # index_advice from SYSIXADV
│   │   ├── routines.ts    # list_routines and describe_routine from SYSROUTINES and SYSPARMS
│   │   ├── profile.ts     # profile_table statistics
│   │   └── sqlServices.ts # PARSE_STATEMENT, GENERATE_SQL, RELATED_OBJECTS
│   ├── customTools/       # YAML business SQL tools, annotations, masking, file watch
│   ├── tools/             # MCP tools
│   │   ├── query.ts       # execute_query
│   │   ├── sqlLimit.ts    # FETCH FIRST row cap
│   │   ├── unknownColumnHint.ts # describe_table hint for SQLCODE -206
│   │   ├── metadata.ts    # Schema, table, and catalog search tools
│   │   ├── indexAdvice.ts # index_advice
│   │   ├── routines.ts    # list_routines, describe_routine
│   │   ├── profile.ts     # profile_table
│   │   └── sqlServices.ts # validate_query, DDL, related objects, journals
│   ├── ui/                # Result view: chart hints, result columns, ui://db2i/result
│   ├── tasks/             # MCP Tasks: long calls that continue as a task
│   ├── transports/        # HTTP transport
│   │   ├── http.ts        # Express server and /auth
│   │   ├── sessionAuth.ts # Session key per auth mode
│   │   └── sessionManager.ts
│   └── utils/
│       ├── logger.ts      # Structured logging
│       ├── auditLog.ts    # One JSON line per tool call
│       ├── formatResult.ts # json, pretty, and markdown tool text
│       ├── rateLimiter.ts # Rate limiting
│       └── security/      # SQL validation and schema allowlist
├── ui/result/             # Result view page (MCP Apps): grid and Chart.js charts
├── scripts/build-ui.mjs   # Bundles ui/result into one HTML file for the server
├── tests/                 # Unit and integration tests (no IBM i needed)
├── examples/              # Business SQL tools and a profiles file
├── docs/                  # Documentation
├── Dockerfile
├── docker-compose.yml
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Testing

### Run All Tests

```bash
npm test
```

### Watch Mode

```bash
npm run test:watch
```

### Test Coverage

```bash
npm run test -- --coverage
```

### Integration Tests

The tests in `tests/integration/` run the MCP server end to end over an in-memory transport, with the database driver mocked. They need no IBM i connection and run as part of `npm test`. To run only them:

```bash
npm run test -- tests/integration/
```

### Db2 for i statement corpus

`tests/fixtures/db2iSqlCorpus.ts` lists Db2 for i statements the way assistants write them. Each entry says what the SQL validator must decide and what the schema allowlist must decide, both from the JavaScript parser and from the names IBM i's own parser returns. `tests/fixtures/parseStatementRows.ts` holds the `QSYS2.PARSE_STATEMENT` rows recorded for every entry, so `npm test` checks the allowlist without an IBM i. `tests/db2iSqlCorpus.test.ts` runs every entry through the validator, both allowlist paths and the row limit.

When a deployment rejects SQL that Db2 for i accepts, add the statement here instead of fixing one construct on its own. The audit log says which check refused it in `rejectedBy`: `validator`, `allowlist`, `parse_check` or `masking` are the server's own checks, and `db2` means Db2 itself found the statement invalid.

1. Reduce the statement to the construct that failed, and rewrite it with generic names (`MYLIB`, `OUTSIDELIB`, `ORDERS`, `ORDERNO`). Never copy a library, table or column name from a real system.
2. Add it to `DB2I_SQL_CORPUS` with the decisions it should get. Statements the validator must accept go with the other valid statements, and a library outside the list goes in the deny section.
3. Record its `PARSE_STATEMENT` rows. This only parses; no statement runs:

   ```bash
   npm run build && npm run corpus:record
   ```

4. Run `npm test`, fix the check that gets it wrong, and keep the entry as the regression test.

## Validating tool files

`validate-tools` runs the startup checks on YAML tool files and then exits. It does not open a database connection and does not need `DB2I_HOSTNAME`.

```bash
npx mcp-server-db2i validate-tools examples/erp-tools
```

`QUERY_ALLOWED_SCHEMAS` and `DB2I_SCHEMA` are applied when they are set. `--connect` also runs each statement through `QSYS2.PARSE_STATEMENT` on `ibmi.example.com` (or whichever host `DB2I_HOSTNAME` names), and checks in `QSYS2.SYSCOLUMNS` that each annotation filter column exists. That path needs credentials. A missing `PARSE_STATEMENT` is a failure.

```bash
npx mcp-server-db2i validate-tools --connect examples/erp-tools
```

A CI job can run the check with no secrets:

```yaml
      - name: Validate tool files
        run: npx mcp-server-db2i validate-tools examples/erp-tools
```

The command exits 0 when every file passes and 1 when any file fails.

## Code Style

The project uses ESLint with TypeScript rules. Format code before committing:

```bash
npm run lint:fix
```

### Conventions

- Use TypeScript strict mode
- Prefer `async`/`await` over callbacks
- Use structured logging with `createChildLogger`
- Document public functions with JSDoc comments
- Keep functions focused and testable

## Adding a New Tool

1. **Create the tool function** in `src/tools/`:

```typescript
// src/tools/myTool.ts
import type { DbTarget } from '../systems.js';
import { createChildLogger } from '../utils/logger.js';

const log = createChildLogger({ component: 'my-tool' });

export interface MyToolInput {
  param1: string;
  param2?: number;
  target?: DbTarget;  // Caller and IBM i system; omit for the stdio default
}

export async function myTool(input: MyToolInput): Promise<{
  success: boolean;
  data?: unknown;
  error?: string;
}> {
  log.debug({ input }, 'Executing myTool');
  
  try {
    // Implementation
    return { success: true, data: result };
  } catch (err) {
    log.error({ err }, 'myTool failed');
    // Type-safe error handling
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}
```

2. **Add the name** to `TOOL_NAMES` in `src/config.ts`, so `MCP_TOOLS_ENABLED` and `MCP_TOOLS_DISABLED` accept it.

3. **Register the tool** in `createServer()` in `src/server.ts`. `withToolHandler` resolves the target system, applies the rate limit, writes the audit line, and formats the result. Spread `common` into the input schema: it adds the optional `system` argument and, with `MCP_TOOL_INTENT`, the `context` argument, which `withToolHandler` removes before your handler runs. When a failure has a known cause, set `errorKind` on the failed result so the audit line records it:

```typescript
if (enabledTools.has('my_tool')) {
  server.registerTool(
    'my_tool',
    {
      title: 'My Tool',
      description: 'Description of what this tool does',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: z.object({
        ...common,
        param1: z.string().describe('First parameter'),
        param2: z.number().optional().describe('Optional second parameter'),
      }),
      outputSchema: myToolOutputSchema,
    },
    withToolHandler(
      (args, target) => myTool({ ...args, target }),
      'My tool failed',
      sessionContext,
      argsAudit('my_tool'),
    )
  );
}
```

4. **Add tests** in `tests/`:

```typescript
// tests/myTool.test.ts
import { describe, it, expect } from 'vitest';
import { myTool } from '../src/tools/myTool.js';

describe('myTool', () => {
  it('should return success for valid input', async () => {
    const result = await myTool({ param1: 'test' });
    expect(result.success).toBe(true);
  });
});
```

## Result View

The result view is a small web page in `ui/result/`: `data.ts` reads the tool result and gives each column a role (measure, time or category), `select.ts` picks the chart, `build.ts` turns it into a Chart.js config in the brand theme (`theme.ts`), and `bridge.ts` speaks the MCP Apps protocol with the host over `postMessage`. `scripts/build-ui.mjs` bundles it with esbuild into one HTML file with no external requests and writes it to `src/ui/resultHtml.generated.ts`, which is not committed. `src/ui/resultView.ts` serves that HTML as `ui://db2i/result`.

To make a row-returning tool use the view, spread `resultViewFields(result.columns, maskedColumns, chart)` into its result, add `columns` (and `chart`, `chartError`) to its output schema, and set `_meta: resultViewMeta()` on the tool. The pure modules are tested in `tests/ui/view.test.ts`. Keep the page under 400 KB; a test checks it.

## Database Layer

### Connection Pool

The `db/connection.ts` module manages connection pools. It does not know which driver it uses: `db/driver.ts` defines the `DbPool` and `DbDriver` interfaces, and `db/drivers/jt400.ts`, `db/drivers/odbc.ts` and `db/drivers/mapepire.ts` implement them. The driver module is imported on first use, and a pool connects on its first query. `tests/db/drivers.contract.test.ts` runs every implementation against fakes.

When a statement, a cursor open or `QSYS2.CANCEL_SQL` fails with an SQLSTATE in class `08` (`isConnectionLost` in `db/driver.ts`), `db/connection.ts` drops that pool and runs it once more on a new pool. The old pool closes when the statements and cursors still using it end. A cursor that loses its connection after handing out rows reports the error, and the next statement gets a new pool.

The `mapepire` driver keeps its own job pool (`JobPool`), which gets jobs from a `JobFactory`. Only the SSH factory exists today. A daemon transport would add a second factory and reuse the pool. `tests/db/mapepirePool.test.ts` tests the pool against a fake factory, and `db/drivers/sshHostKey.ts` holds the host key check.

### Driver Errors

When Db2 rejects a statement, a driver throws a `DbError` (`db/driver.ts`) instead of a plain `Error`. Its message keeps the `[SQLSTATE] text` shape, and it carries `sqlstate` and `sqlcode`:

| Driver | Where the values come from |
|--------|----------------------------|
| `odbc` | The first diagnostic in `odbcErrors`: `state` and the native `code`. ODBC reports its own SQLSTATE mapping, such as `42S02` for `42704` |
| `jt400` | `getSQLState()` and `getErrorCode()` of the Java `SQLException` behind node-jt400's error. If they cannot be read, the SQLCODE comes from the `[SQLnnnn]` message ID |
| `mapepire` | The `message, SQLSTATE, SQLCODE` form mapepire-js reports |

A lost connection is also a `DbError`, with an SQLSTATE in class `08`. The `odbc` driver reports `08S01` (message `CWBCO1047`). The `jt400` driver's `ConnectionPoolException` and the `mapepire` server's `Not connected` come with no SQLSTATE, so both are reported as `08003`. Other failures, such as a `QueryTimeoutError`, stay plain errors.

`db/connection.ts` passes a `DbError` to `explainSqlError` in `db/sqlErrorInfo.ts`. It looks the SQLCODE up with `SYSTOOLS.SQLCODE_INFO` on the same pool, splits the second-level text into `cause` and `recovery`, and throws a `DatabaseQueryError` with those in `details`:

- Each system and SQLCODE is looked up once and cached for the life of the process. A failed lookup is not cached, except when the function does not exist on that system; then the system is not asked again.
- No lookup runs for a lost connection.
- On `mapepire` with `access=read only`, the default, the read-only pool may be in Mapepire's basic-query-only mode, which refuses that table function. There the lookup runs on the procedure pool. Fixed service queries such as `QSYS2.PARSE_STATEMENT` go through `executeServiceQuery` in `db/connection.ts` for the same reason.
- The lookup has a 5 second limit. If it fails for any reason, the error is reported as the driver gave it.
- The second-level text keeps its `&1` placeholders. The first-level message in `error` has the values.
- With the JDBC option `errors=full`, JT400 and Mapepire put the second-level text in the message, with the values filled in. That text is split instead, and no lookup runs.

Tools spread `sqlErrorFields(error)` into their error result (`execute_query` and `export_query` pass it through `withUnknownColumnHint` in `tools/unknownColumnHint.ts` first, which puts a describe_table hint at the start of `recovery` for SQLCODE -206), and `withToolHandler` in `server.ts` returns `sqlstate`, `sqlcode`, `cause` and `recovery` in `structuredContent`, with cause and recovery also in the text. Rejections by the SQL validator, the schema allowlist or masking do not come from Db2 and carry none of these fields.

### Pools

- **Global pool**: For stdio transport
- **Session pools**: For HTTP transport (per-authenticated user)

```typescript
// Global pool (stdio)
initializePool(config);
const result = await executeQuery(sql, params);

// Session pool (HTTP)
initializeSessionPool(sessionId, config);
const result = await executeQuery(sql, params, sessionId);
closeSessionPool(sessionId);
```

### Adding Queries

Add new query functions in `src/db/queries.ts`:

```typescript
export async function myQuery(
  param: string,
  sessionId?: string
): Promise<MyResult[]> {
  const sql = `
    SELECT COLUMN1, COLUMN2
    FROM QSYS2.MY_VIEW
    WHERE FIELD = ?
  `;
  
  const result = await executeQuery(sql, [param], sessionId);
  return result.rows.map(row => ({
    column1: String(row.COLUMN1 || '').trim(),
    column2: Number(row.COLUMN2 || 0),
  }));
}
```

## HTTP Transport

### Adding Endpoints

Add routes in `src/transports/http.ts`:

```typescript
app.get('/my-endpoint', authMiddleware, async (req, res) => {
  // Implementation
  res.json({ status: 'ok' });
});
```

### Authentication

HTTP endpoints use Bearer token authentication:

```typescript
import { authMiddleware, AuthenticatedRequest } from '../auth/index.js';

app.get('/protected', authMiddleware, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const session = authReq.tokenSession;
  // Use session.config for DB operations
});
```

## Debugging

### Enable Debug Logging

```bash
LOG_LEVEL=debug npm run dev
```

### VS Code Launch Configuration

Create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug",
      "runtimeExecutable": "npx",
      "runtimeArgs": ["tsx", "src/index.ts"],
      "envFile": "${workspaceFolder}/.env",
      "console": "integratedTerminal"
    }
  ]
}
```

## Contributing

### 1. Fork the Repository

Fork on GitHub and clone your fork:

```bash
git clone https://github.com/YOUR-USERNAME/mcp-server-db2i.git
```

### 2. Create a Branch

```bash
git checkout -b feature/my-feature
```

### 3. Make Changes

- Write code
- Add tests
- Update documentation if needed
- Run lint and tests

### 4. Commit

Follow conventional commit format:

```bash
git commit -m "feat: add new tool for X"
git commit -m "fix: handle edge case in Y"
git commit -m "docs: update configuration guide"
```

### 5. Push and Create PR

```bash
git push origin feature/my-feature
```

Then create a Pull Request on GitHub.

### Pull Request Guidelines

- Use a [Conventional Commits](https://www.conventionalcommits.org/) PR title (`feat:`, `fix:`, `ci:`, …). That title becomes the squash-commit subject.
- Squash-merge only. Merge commits make Release Please list the same change twice in `CHANGELOG.md`.
- Describe the changes clearly
- Reference any related issues (`Fixes #123` in the PR body)
- Ensure all tests pass
- Update documentation as needed
- Keep changes focused and atomic

## Release Process

Releases are automated via GitHub Actions using [Release Please](https://github.com/googleapis/release-please):

1. Squash-merged conventional commits on `main` are analyzed
2. A release PR is automatically created/updated with the version bump and `CHANGELOG.md`
3. Merging the release PR tags `vX.Y.Z`, creates the GitHub release, runs CI on the tagged commit, and publishes `mcp-server-db2i` to npm via OIDC trusted publishing. Other pushes to `main` only update the release PR: branch protection has already built and tested them
4. CI and npm publish both run on Node 22. Publish installs the latest npm so trusted publishing works. The registry publish retries up to 20 times, 30 seconds apart (about 10 minutes), because a just-published npm version can still 404.

To retry publishing an already-tagged release (for example after an npm outage), run the **Release** workflow with `workflow_dispatch` and set `tag` to `vX.Y.Z`. That path skips Release Please and republishes the existing tag.

`ci:` commits appear under **CI/CD** in the next version’s changelog but do not bump the version by themselves.

## Getting Help

- Open an issue for bugs or feature requests
- Check existing issues before creating new ones
- Provide reproduction steps for bugs
- Include relevant logs and configuration
