# Changelog

## [3.9.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.10...v3.9.0) (2026-12-30)


### Features

* continue long tool calls as MCP tasks (experimental) ([#431](https://github.com/Strom-Capital/mcp-server-db2i/issues/431)) ([c68d9af](https://github.com/Strom-Capital/mcp-server-db2i/commit/c68d9afa48a07fbf4da029d4f08b1dbd4edc6222))
* **web-app:** follow and cancel long queries as MCP tasks ([#432](https://github.com/Strom-Capital/mcp-server-db2i/issues/432)) ([eb9abca](https://github.com/Strom-Capital/mcp-server-db2i/commit/eb9abca8fe765fda9199e29c76bc37811edb7ed9))


### Bug Fixes

* **web-app:** show a stopped query as stopped in the chat ([#434](https://github.com/Strom-Capital/mcp-server-db2i/issues/434)) ([d7b32f9](https://github.com/Strom-Capital/mcp-server-db2i/commit/d7b32f97edca062e4a43a864fb4bc668fc0d4ca4))


### Dependencies

* bump the MCP SDK, driver packages, hono and web-app example packages ([#426](https://github.com/Strom-Capital/mcp-server-db2i/issues/426)) ([250d14a](https://github.com/Strom-Capital/mcp-server-db2i/commit/250d14ab3038c70cb0dd3b5d8da00adae0cebb75))
* bump the MCP SDK, node-jt400 and web-app example packages ([#413](https://github.com/Strom-Capital/mcp-server-db2i/issues/413)) ([09a909c](https://github.com/Strom-Capital/mcp-server-db2i/commit/09a909caca860febd5b266c3046ddbc7877ae69f))

## [3.8.10](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.9...v3.8.10) (2026-12-04)


### Bug Fixes

* **db:** keep the mapepire driver working in Mapepire's basic-query-only mode ([#398](https://github.com/Strom-Capital/mcp-server-db2i/issues/398)) ([d78c878](https://github.com/Strom-Capital/mcp-server-db2i/commit/d78c87830702984e23130205da454891139c87ce))
* **security:** stop wildcards and column lists from bypassing column masking ([#391](https://github.com/Strom-Capital/mcp-server-db2i/issues/391)) ([6899411](https://github.com/Strom-Capital/mcp-server-db2i/commit/68994117210e5be4cf4f966489d24997bf8688db))


### Dependencies

* bump express-rate-limit, vitest and web-app example packages ([#385](https://github.com/Strom-Capital/mcp-server-db2i/issues/385)) ([7115b81](https://github.com/Strom-Capital/mcp-server-db2i/commit/7115b81c068163ec43f5f884f9f16ee988e7f5ab))
* bump hono, dompurify and dev packages ([#396](https://github.com/Strom-Capital/mcp-server-db2i/issues/396)) ([d461341](https://github.com/Strom-Capital/mcp-server-db2i/commit/d461341d0f088abdfe06e3caefd85598285d672e))
* bump hono, eslint, typescript-eslint and the web-app eslint ([#375](https://github.com/Strom-Capital/mcp-server-db2i/issues/375)) ([301966e](https://github.com/Strom-Capital/mcp-server-db2i/commit/301966efac354d571dda2cc43e496b3f583f79f8))
* bump node-jt400 to 8.0.0 ([#386](https://github.com/Strom-Capital/mcp-server-db2i/issues/386)) ([e0560f1](https://github.com/Strom-Capital/mcp-server-db2i/commit/e0560f1ab4b94948034434b15ccd3c9f92b2cdfd))

## [3.8.9](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.8...v3.8.9) (2026-11-18)


### Bug Fixes

* **db:** reconnect after the IBM i ends a pooled connection ([#369](https://github.com/Strom-Capital/mcp-server-db2i/issues/369)) ([1769010](https://github.com/Strom-Capital/mcp-server-db2i/commit/1769010a390dd0d578079edbc73d3e66328ef2a2)), closes [#368](https://github.com/Strom-Capital/mcp-server-db2i/issues/368)

## [3.8.8](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.7...v3.8.8) (2026-11-16)


### Bug Fixes

* **ui:** steady result view height, focus, states and grid readability ([#366](https://github.com/Strom-Capital/mcp-server-db2i/issues/366)) ([df0448f](https://github.com/Strom-Capital/mcp-server-db2i/commit/df0448fd6bbabf1fe1e795ac43f45c3424dc03a1))


### Dependencies

* bump @hono/node-server, express-rate-limit, hono, astro, dev tooling and web-app example packages ([#364](https://github.com/Strom-Capital/mcp-server-db2i/issues/364)) ([20843ba](https://github.com/Strom-Capital/mcp-server-db2i/commit/20843ba071774feaeed62a8fef8f4c5281b3b662))

## [3.8.7](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.6...v3.8.7) (2026-11-11)


### Bug Fixes

* **ui:** word result warnings for the user too and tighten the result view ([#354](https://github.com/Strom-Capital/mcp-server-db2i/issues/354)) ([7488e07](https://github.com/Strom-Capital/mcp-server-db2i/commit/7488e07520ecab2b2324ef75c29bdc4e6bd2a5a2))

## [3.8.6](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.5...v3.8.6) (2026-11-06)


### Dependencies

* bump express-rate-limit, hono, dev tooling and web-app example packages ([#352](https://github.com/Strom-Capital/mcp-server-db2i/issues/352)) ([cbef137](https://github.com/Strom-Capital/mcp-server-db2i/commit/cbef1372068ae984057e251ad4e29c04bbef4cff))

## [3.8.5](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.4...v3.8.5) (2026-10-29)


### Dependencies

* bump @hono/node-server from 1.19.17 to 2.1.5 ([#340](https://github.com/Strom-Capital/mcp-server-db2i/issues/340)) ([1620cb9](https://github.com/Strom-Capital/mcp-server-db2i/commit/1620cb93df793f69390091ea25ad008abf6ca76a))
* bump the production group with 3 updates ([#334](https://github.com/Strom-Capital/mcp-server-db2i/issues/334)) ([a885d54](https://github.com/Strom-Capital/mcp-server-db2i/commit/a885d54f9f61e7c525bcb7f47dd84e4875833de7))

## [3.8.4](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.3...v3.8.4) (2026-10-29)


### Bug Fixes

* **mapepire:** connect through the host server so job CCSID 65535 works ([#330](https://github.com/Strom-Capital/mcp-server-db2i/issues/330)) ([e7c8ff4](https://github.com/Strom-Capital/mcp-server-db2i/commit/e7c8ff49fc92a67260bc2ed5764148d5997b6810))

## [3.8.3](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.2...v3.8.3) (2026-10-25)


### Dependencies

* bump body-parser, fast-uri, undici and zod for security alerts ([#327](https://github.com/Strom-Capital/mcp-server-db2i/issues/327)) ([f9f44d7](https://github.com/Strom-Capital/mcp-server-db2i/commit/f9f44d723c078b93c80c95418dd72adb031157ad))

## [3.8.2](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.1...v3.8.2) (2026-10-24)


### Dependencies

* bump dev tooling, site vite and web-app dependencies ([#317](https://github.com/Strom-Capital/mcp-server-db2i/issues/317)) ([873c24c](https://github.com/Strom-Capital/mcp-server-db2i/commit/873c24cdf6685dd0e294b696a6519bb01f8c679c))
* bump ip-address from 10.7.2 to 10.7.4 ([#321](https://github.com/Strom-Capital/mcp-server-db2i/issues/321)) ([eb6143e](https://github.com/Strom-Capital/mcp-server-db2i/commit/eb6143e2a820bbd24f30a48b8655a55267de72ec))

## [3.8.1](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.8.0...v3.8.1) (2026-10-15)


### Bug Fixes

* quieter KPI tiles that fit on one line ([#306](https://github.com/Strom-Capital/mcp-server-db2i/issues/306)) ([459044a](https://github.com/Strom-Capital/mcp-server-db2i/commit/459044a44dd7f5b82cb1f8c02a18f2e7db99e07f))

## [3.8.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.7.0...v3.8.0) (2026-10-15)


### Features

* show query results as a grid and chart with MCP Apps ([#303](https://github.com/Strom-Capital/mcp-server-db2i/issues/303)) ([58030bf](https://github.com/Strom-Capital/mcp-server-db2i/commit/58030bf6dada142aa4c4d2a58893a13a7fe3f055))

## [3.7.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.6.1...v3.7.0) (2026-10-15)


### Features

* add an example web app with bring-your-own-model chat, business tools and light and dark themes ([#287](https://github.com/Strom-Capital/mcp-server-db2i/issues/287)) ([ef4a262](https://github.com/Strom-Capital/mcp-server-db2i/commit/ef4a2629fedf1f4e704f739f82d747bf77c4d4ff))
* let the example web app use a company model key set on its server ([#294](https://github.com/Strom-Capital/mcp-server-db2i/issues/294)) ([f9936a7](https://github.com/Strom-Capital/mcp-server-db2i/commit/f9936a7db662ac0164867e4ac4efe956ba87b89c))


### Dependencies

* bump the production group with 3 updates ([#290](https://github.com/Strom-Capital/mcp-server-db2i/issues/290)) ([4a3a714](https://github.com/Strom-Capital/mcp-server-db2i/commit/4a3a7143b5f85a1b8fc84bbbbb2b356beb8d0d2f))

## [3.6.1](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.6.0...v3.6.1) (2026-10-09)


### Dependencies

* bump the MCP SDK to 2.3.1 and fix the Dependabot alerts ([#281](https://github.com/Strom-Capital/mcp-server-db2i/issues/281)) ([e9a8a2a](https://github.com/Strom-Capital/mcp-server-db2i/commit/e9a8a2a0c2447ecc8b11fe752aa1aee80c1e7878))

## [3.6.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.5.0...v3.6.0) (2026-10-09)


### Features

* **mapepire:** add SSH agent authentication support via agent option ([#270](https://github.com/Strom-Capital/mcp-server-db2i/issues/270)) ([9f8b184](https://github.com/Strom-Capital/mcp-server-db2i/commit/9f8b184868fa9727ded81953e6b9ccc5ab3dedb1))

## [3.5.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.4.0...v3.5.0) (2026-10-01)


### Features

* enforce the schema allowlist from PARSE_STATEMENT names ([#260](https://github.com/Strom-Capital/mcp-server-db2i/issues/260)) ([a5f6380](https://github.com/Strom-Capital/mcp-server-db2i/commit/a5f6380274a3dc0e119a5b23e7a4c3ed57d3fd86)), closes [#256](https://github.com/Strom-Capital/mcp-server-db2i/issues/256)
* record the server version and build in the audit log ([#266](https://github.com/Strom-Capital/mcp-server-db2i/issues/266)) ([8773a42](https://github.com/Strom-Capital/mcp-server-db2i/commit/8773a42c0fc65cdf54d8afef81cc3b8f61781e7e)), closes [#265](https://github.com/Strom-Capital/mcp-server-db2i/issues/265)
* record which check rejected a statement, and validate_query's verdict, in the audit log ([#264](https://github.com/Strom-Capital/mcp-server-db2i/issues/264)) ([64d51e5](https://github.com/Strom-Capital/mcp-server-db2i/commit/64d51e5d88a9648b1a09800a94ee2626d49eefe4)), closes [#257](https://github.com/Strom-Capital/mcp-server-db2i/issues/257)
* return Db2's reason when the parse check cannot parse a statement ([#262](https://github.com/Strom-Capital/mcp-server-db2i/issues/262)) ([1c4db07](https://github.com/Strom-Capital/mcp-server-db2i/commit/1c4db076260042e009e83adff11ba0c6fc571593)), closes [#140](https://github.com/Strom-Capital/mcp-server-db2i/issues/140)


### Bug Fixes

* add the row limit before FOR READ ONLY and other trailing clauses ([#263](https://github.com/Strom-Capital/mcp-server-db2i/issues/263)) ([8225685](https://github.com/Strom-Capital/mcp-server-db2i/commit/82256852aa92acdc3322e45b09cfc5af26d07402)), closes [#258](https://github.com/Strom-Capital/mcp-server-db2i/issues/258)
* match writes by shape so the SQL validator accepts Db2 for i functions and names ([#259](https://github.com/Strom-Capital/mcp-server-db2i/issues/259)) ([7fd5b52](https://github.com/Strom-Capital/mcp-server-db2i/commit/7fd5b52b0de75d51ac9836bc22a777d012f40c80)), closes [#255](https://github.com/Strom-Capital/mcp-server-db2i/issues/255)

## [3.4.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.3.0...v3.4.0) (2026-09-30)


### Features

* hint to check columns with describe_table when Db2 reports an unknown column ([#248](https://github.com/Strom-Capital/mcp-server-db2i/issues/248)) ([64908b8](https://github.com/Strom-Capital/mcp-server-db2i/commit/64908b8097d4ce277939694c5a44b42184cdb20a)), closes [#247](https://github.com/Strom-Capital/mcp-server-db2i/issues/247)
* let companies brand and translate the OAuth sign-in page ([#240](https://github.com/Strom-Capital/mcp-server-db2i/issues/240)) ([7571b7d](https://github.com/Strom-Capital/mcp-server-db2i/commit/7571b7dd1c83afe14d7ac820c3f732e043d678bb))
* suggest entity names when get_business_context matches nothing ([#246](https://github.com/Strom-Capital/mcp-server-db2i/issues/246)) ([ee49618](https://github.com/Strom-Capital/mcp-server-db2i/commit/ee4961899394155ad0441af9ce093d02146628de)), closes [#245](https://github.com/Strom-Capital/mcp-server-db2i/issues/245)


### Bug Fixes

* let a variable sign-in page font render medium weight ([#242](https://github.com/Strom-Capital/mcp-server-db2i/issues/242)) ([6c97ad6](https://github.com/Strom-Capital/mcp-server-db2i/commit/6c97ad6a8119f02e8e329ce47517c40e62a60909))
* name every parser's failure when the schema allowlist cannot parse a query ([#244](https://github.com/Strom-Capital/mcp-server-db2i/issues/244)) ([b9f5662](https://github.com/Strom-Capital/mcp-server-db2i/commit/b9f5662390f42f5b649d49aff55501f11e526be9))

## [3.3.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.2.0...v3.3.0) (2026-09-30)


### Features

* add optional intent, client, error category and sign-in events to the audit log ([#234](https://github.com/Strom-Capital/mcp-server-db2i/issues/234)) ([fa3ba9c](https://github.com/Strom-Capital/mcp-server-db2i/commit/fa3ba9c8d158b5703c124442a2d642a3f27da2d3))
* let annotations declare row filters and warn when a query leaves them out ([#239](https://github.com/Strom-Capital/mcp-server-db2i/issues/239)) ([6fab2a3](https://github.com/Strom-Capital/mcp-server-db2i/commit/6fab2a31b16ada3e14eee7bebaa17cd1e74631f8)), closes [#236](https://github.com/Strom-Capital/mcp-server-db2i/issues/236)
* say when query results stop at the row limit ([#238](https://github.com/Strom-Capital/mcp-server-db2i/issues/238)) ([9756058](https://github.com/Strom-Capital/mcp-server-db2i/commit/9756058499e5ad06e6f614bc990461e5e7668740)), closes [#237](https://github.com/Strom-Capital/mcp-server-db2i/issues/237)

## [3.2.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.1.0...v3.2.0) (2026-09-30)


### Features

* send server instructions built from custom tool files ([#228](https://github.com/Strom-Capital/mcp-server-db2i/issues/228)) ([601f75e](https://github.com/Strom-Capital/mcp-server-db2i/commit/601f75ea88b5b53b13b3b592591efe4b91b17398))

## [3.1.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.0.1...v3.1.0) (2026-09-29)


### Features

* **http:** close session pools that sit idle (MCP_POOL_IDLE_TIMEOUT) ([d69aa94](https://github.com/Strom-Capital/mcp-server-db2i/commit/d69aa9420c18fd0726b11cd25c5749a3d1df86fe))


### Bug Fixes

* **http:** keep one pool per OAuth sign-in across token refreshes ([#217](https://github.com/Strom-Capital/mcp-server-db2i/issues/217)) ([4a9baf9](https://github.com/Strom-Capital/mcp-server-db2i/commit/4a9baf9e4faca1dd3ecba73c0253f59a525ccbee))
* **oauth:** do not undo a revocation that lands during a token refresh ([#218](https://github.com/Strom-Capital/mcp-server-db2i/issues/218)) ([f44a092](https://github.com/Strom-Capital/mcp-server-db2i/commit/f44a0925dd2bb19304265d3a7069e5b9e0e7113e))


### Dependencies

* bump hono from 4.13.8 to 4.13.9 in the production group ([#224](https://github.com/Strom-Capital/mcp-server-db2i/issues/224)) ([15f6f32](https://github.com/Strom-Capital/mcp-server-db2i/commit/15f6f32515e1fa50b65f980b1c325d1f9bba4397))

## [3.0.1](https://github.com/Strom-Capital/mcp-server-db2i/compare/v3.0.0...v3.0.1) (2026-09-29)


### Bug Fixes

* point npx instructions at mcp-server-db2i@latest ([#205](https://github.com/Strom-Capital/mcp-server-db2i/issues/205)) ([fdc00be](https://github.com/Strom-Capital/mcp-server-db2i/commit/fdc00befec591e8162f27c4b99d3db60dd554676))
* return hosted OAuth clients to their callback from a page, not a form redirect ([#209](https://github.com/Strom-Capital/mcp-server-db2i/issues/209)) ([4976dac](https://github.com/Strom-Capital/mcp-server-db2i/commit/4976dac6bcb17254191c6142ec97b3acc5b25d5c))

## [3.0.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.12.0...v3.0.0) (2026-09-27)


### ⚠ BREAKING CHANGES

* the jt400 and mapepire drivers need their packages installed next to the server. With npx: `npx -y -p mcp-server-db2i -p node-jt400 mcp-server-db2i` (jt400) or `-p @ibm/mapepire-js -p ssh2` (mapepire). With npm: `npm install -g mcp-server-db2i node-jt400`.

### Features

* show setup help on first run and add --help and --version ([#201](https://github.com/Strom-Capital/mcp-server-db2i/issues/201)) ([d244c76](https://github.com/Strom-Capital/mcp-server-db2i/commit/d244c769fa620c16d346de7051df4e204e4a63a5))
* stop installing node-jt400 and the mapepire packages by default ([#203](https://github.com/Strom-Capital/mcp-server-db2i/issues/203)) ([17d4497](https://github.com/Strom-Capital/mcp-server-db2i/commit/17d4497e17b559a6d2f0ed0d368900338f5b3018))

## [2.12.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.11.0...v2.12.0) (2026-09-26)


### Features

* add export_query to write query results to a CSV or XLSX file or download link ([#164](https://github.com/Strom-Capital/mcp-server-db2i/issues/164)) ([a907c69](https://github.com/Strom-Capital/mcp-server-db2i/commit/a907c69a166d23a1edf712c47eebc6f304c74c5c)), closes [#160](https://github.com/Strom-Capital/mcp-server-db2i/issues/160)
* keep OAuth refresh grants across restarts ([#181](https://github.com/Strom-Capital/mcp-server-db2i/issues/181)) ([f80a55a](https://github.com/Strom-Capital/mcp-server-db2i/commit/f80a55a631268f2050d7f7ac5649c6243cc831b9))
* new visual identity for the site, sign-in page and docs ([#186](https://github.com/Strom-Capital/mcp-server-db2i/issues/186)) ([3defd62](https://github.com/Strom-Capital/mcp-server-db2i/commit/3defd620fd1d847ee460ac13c0dde1717c01deaa))


### Bug Fixes

* accept aliased special registers in the schema allowlist check ([#184](https://github.com/Strom-Capital/mcp-server-db2i/issues/184)) ([77018fe](https://github.com/Strom-Capital/mcp-server-db2i/commit/77018fe761e4017ee7ae84d60b458c4ed89865c8)), closes [#183](https://github.com/Strom-Capital/mcp-server-db2i/issues/183)
* accept Db2 for i cast syntax in the schema allowlist check ([#177](https://github.com/Strom-Capital/mcp-server-db2i/issues/177)) ([b1bf1e9](https://github.com/Strom-Capital/mcp-server-db2i/commit/b1bf1e91f9359cd29afe75ed9b8db32d80cd6352))
* read ODBC text as UTF-8 so non-ASCII characters are not lost ([#169](https://github.com/Strom-Capital/mcp-server-db2i/issues/169)) ([aa9818f](https://github.com/Strom-Capital/mcp-server-db2i/commit/aa9818fb60abfff97ea5b3d461df75e0134e1763))
* return BLOB columns as hex on the jt400 driver ([#175](https://github.com/Strom-Capital/mcp-server-db2i/issues/175)) ([89cc133](https://github.com/Strom-Capital/mcp-server-db2i/commit/89cc13338b994221bfa3c0bc4f70025711ba82f0)), closes [#166](https://github.com/Strom-Capital/mcp-server-db2i/issues/166)
* return ODBC binary columns as hex and warn about rounded decimals ([#165](https://github.com/Strom-Capital/mcp-server-db2i/issues/165)) ([0511de7](https://github.com/Strom-Capital/mcp-server-db2i/commit/0511de7ef3b6e3641f7bd9ea4f2c98ef42a04179)), closes [#163](https://github.com/Strom-Capital/mcp-server-db2i/issues/163)

## [2.11.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.10.0...v2.11.0) (2026-09-25)


### Features

* add cause and recovery text to SQL errors ([#139](https://github.com/Strom-Capital/mcp-server-db2i/issues/139)) ([763cddc](https://github.com/Strom-Capital/mcp-server-db2i/commit/763cddc87543336ceebdbcaaf8f6870045bce93e)), closes [#116](https://github.com/Strom-Capital/mcp-server-db2i/issues/116)
* add index_advice from the IBM i index advisor ([#142](https://github.com/Strom-Capital/mcp-server-db2i/issues/142)) ([6b31283](https://github.com/Strom-Capital/mcp-server-db2i/commit/6b3128355fc265659665297d8c1f6e0dfdc120ba))
* add list_routines and describe_routine for procedures and functions ([#143](https://github.com/Strom-Capital/mcp-server-db2i/issues/143)) ([d4623c2](https://github.com/Strom-Capital/mcp-server-db2i/commit/d4623c260cd8083b2a7211814cef81bc75e3a5c1))


### Bug Fixes

* check schema-qualified function calls against the schema allowlist ([#145](https://github.com/Strom-Capital/mcp-server-db2i/issues/145)) ([480c8a5](https://github.com/Strom-Capital/mcp-server-db2i/commit/480c8a52624897fff94e436c5d22756003a4a2ea)), closes [#144](https://github.com/Strom-Capital/mcp-server-db2i/issues/144)
* match the sign-in page to the README and docs branding ([#146](https://github.com/Strom-Capital/mcp-server-db2i/issues/146)) ([40c76c9](https://github.com/Strom-Capital/mcp-server-db2i/commit/40c76c9dab135f2d8ac09d3f002f760d2c893109))

## [2.10.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.9.0...v2.10.0) (2026-09-25)


### Features

* add search_ibmi_services from the IBM i service catalog ([#132](https://github.com/Strom-Capital/mcp-server-db2i/issues/132)) ([384bbdc](https://github.com/Strom-Capital/mcp-server-db2i/commit/384bbdc8cfcecbb45e956a5479a03c5135d33822)), closes [#115](https://github.com/Strom-Capital/mcp-server-db2i/issues/115)
* cancel long-running queries on IBM i with QUERY_TIMEOUT ([#130](https://github.com/Strom-Capital/mcp-server-db2i/issues/130)) ([f6fa8d3](https://github.com/Strom-Capital/mcp-server-db2i/commit/f6fa8d394c76c460b57ce33824c832e743c9857b))
* make the login and OAuth rate limits configurable ([#119](https://github.com/Strom-Capital/mcp-server-db2i/issues/119)) ([a6a63bd](https://github.com/Strom-Capital/mcp-server-db2i/commit/a6a63bde126ae5a7405a19f9746ba871e729caf4))


### Bug Fixes

* exit stdio servers when their client goes away ([#126](https://github.com/Strom-Capital/mcp-server-db2i/issues/126)) ([1e6b6ed](https://github.com/Strom-Capital/mcp-server-db2i/commit/1e6b6edd2f1902e6d3bde2cc8c65031a0eafa931)), closes [#123](https://github.com/Strom-Capital/mcp-server-db2i/issues/123)
* return BIGINT values from the ODBC driver ([#128](https://github.com/Strom-Capital/mcp-server-db2i/issues/128)) ([3cc0053](https://github.com/Strom-Capital/mcp-server-db2i/commit/3cc0053d228356cabc4bd6d8d907e6e9b7cce9c9)), closes [#127](https://github.com/Strom-Capital/mcp-server-db2i/issues/127)

## [2.9.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.8.0...v2.9.0) (2026-09-25)


### Features

* add a built-in OAuth 2.1 authorization server with IBM i sign-in ([#122](https://github.com/Strom-Capital/mcp-server-db2i/issues/122)) ([d960444](https://github.com/Strom-Capital/mcp-server-db2i/commit/d960444d0f33f8369fac922049894754dbe943c5))

## [2.8.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.7.0...v2.8.0) (2026-09-24)


### Features

* add a Mapepire-over-SSH driver (DB2I_DRIVER=mapepire) ([#109](https://github.com/Strom-Capital/mcp-server-db2i/issues/109)) ([808c996](https://github.com/Strom-Capital/mcp-server-db2i/commit/808c9965ccdea144b5089e27093c9e2f948b649e))


### Bug Fixes

* shorten server.json description to the registry limit ([#107](https://github.com/Strom-Capital/mcp-server-db2i/issues/107)) ([f3d8676](https://github.com/Strom-Capital/mcp-server-db2i/commit/f3d8676649d5b73f028b11f3f58e62eb8c875163))

## [2.7.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.6.0...v2.7.0) (2026-09-24)


### Features

* make ODBC the default driver and JT400 optional ([#102](https://github.com/Strom-Capital/mcp-server-db2i/issues/102)) ([2447c4a](https://github.com/Strom-Capital/mcp-server-db2i/commit/2447c4a90e544da964a94bdc14bc5cc800f59603))

## [2.6.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.5.1...v2.6.0) (2026-09-24)


### Features

* add a driver interface and an IBM i Access ODBC backend ([#96](https://github.com/Strom-Capital/mcp-server-db2i/issues/96)) ([9c3e88a](https://github.com/Strom-Capital/mcp-server-db2i/commit/9c3e88a0e2c3c14944773614b416a0b68a0b714d)), closes [#57](https://github.com/Strom-Capital/mcp-server-db2i/issues/57)
* connect to multiple IBM i systems through profiles ([#98](https://github.com/Strom-Capital/mcp-server-db2i/issues/98)) ([cd910a4](https://github.com/Strom-Capital/mcp-server-db2i/commit/cd910a4de06a7553402b3ecd1496c9af4ef7a3f0))


### Bug Fixes

* housekeeping pass after connection profiles and the ODBC driver ([#99](https://github.com/Strom-Capital/mcp-server-db2i/issues/99)) ([4182a50](https://github.com/Strom-Capital/mcp-server-db2i/commit/4182a506f3dfdd04ee5ff68315f7f7ecb1a7ea05))


### CI/CD

* run CI in the release workflow only before a publish ([#100](https://github.com/Strom-Capital/mcp-server-db2i/issues/100)) ([57850bb](https://github.com/Strom-Capital/mcp-server-db2i/commit/57850bbdfa23f21e3cde903ed416b029b2cce381))

## [2.5.1](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.5.0...v2.5.1) (2026-09-24)


### Bug Fixes

* count /auth attempts on arrival and drop CORS credentials ([#94](https://github.com/Strom-Capital/mcp-server-db2i/issues/94)) ([046f1e5](https://github.com/Strom-Capital/mcp-server-db2i/commit/046f1e512d7d8c8bd36c9fd3d27c2059f2c80467)), closes [#93](https://github.com/Strom-Capital/mcp-server-db2i/issues/93)

## [2.5.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.4.0...v2.5.0) (2026-09-24)


### Features

* add get_journal_info and profile_table ([#76](https://github.com/Strom-Capital/mcp-server-db2i/issues/76)) ([0a5d694](https://github.com/Strom-Capital/mcp-server-db2i/commit/0a5d6945aa321d8a16ddc06aad966c91250b22cb)), closes [#74](https://github.com/Strom-Capital/mcp-server-db2i/issues/74) [#75](https://github.com/Strom-Capital/mcp-server-db2i/issues/75)
* apply QUERY_ALLOWED_SCHEMAS to the catalog browsing tools ([98383d5](https://github.com/Strom-Capital/mcp-server-db2i/commit/98383d54f4b6a92c6e8c000e56bf0428b7cdf994))
* expose MCP resources and prompts ([#80](https://github.com/Strom-Capital/mcp-server-db2i/issues/80)) ([98383d5](https://github.com/Strom-Capital/mcp-server-db2i/commit/98383d54f4b6a92c6e8c000e56bf0428b7cdf994))


### Bug Fixes

* report a missing library from get_journal_info ([#78](https://github.com/Strom-Capital/mcp-server-db2i/issues/78)) ([27af26f](https://github.com/Strom-Capital/mcp-server-db2i/commit/27af26f4fc338eb46536f6e09dea096baf4f5c91))


### CI/CD

* wait up to 10 minutes for npm before registry publish ([#72](https://github.com/Strom-Capital/mcp-server-db2i/issues/72)) ([17164e7](https://github.com/Strom-Capital/mcp-server-db2i/commit/17164e7e395608b2ce5a7b05ca528d01e9edb369))

## [2.4.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.3.0...v2.4.0) (2026-09-24)


### Features

* add a validate-tools command for YAML tool files ([#67](https://github.com/Strom-Capital/mcp-server-db2i/issues/67)) ([8963230](https://github.com/Strom-Capital/mcp-server-db2i/commit/89632307e2c039fadcbcde9c1f99bf4a420e67d3))
* add search_columns and search_tables ([4a819ca](https://github.com/Strom-Capital/mcp-server-db2i/commit/4a819cab459e621cf4f5a15a0992cc71675c127b))
* mask sensitive columns in query results ([#70](https://github.com/Strom-Capital/mcp-server-db2i/issues/70)) ([db0f800](https://github.com/Strom-Capital/mcp-server-db2i/commit/db0f800a089e7c2f0ebf4036fd1e29145873ff3d))
* record each tool call in an audit log ([#69](https://github.com/Strom-Capital/mcp-server-db2i/issues/69)) ([8b18502](https://github.com/Strom-Capital/mcp-server-db2i/commit/8b1850284ceaf850587e1cfab75e1b9bf818ba68))
* reload YAML tools when their files change ([#68](https://github.com/Strom-Capital/mcp-server-db2i/issues/68)) ([affa527](https://github.com/Strom-Capital/mcp-server-db2i/commit/affa5274ba9c9029d1bfd6978b7de3a068a28031))

## [2.3.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.2.1...v2.3.0) (2026-09-24)


### Features

* require Node 22 and node-jt400 7 ([#53](https://github.com/Strom-Capital/mcp-server-db2i/issues/53)) ([2afc062](https://github.com/Strom-Capital/mcp-server-db2i/commit/2afc0629c3a0062c13ba257f8d377e9d39666150))


### CI/CD

* retry MCP Registry publish until npm shows the version ([#55](https://github.com/Strom-Capital/mcp-server-db2i/issues/55)) ([598b708](https://github.com/Strom-Capital/mcp-server-db2i/commit/598b7080cc1cdbd5533912c370d8f72652bb1f70))

## [2.2.1](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.2.0...v2.2.1) (2026-09-23)


### Features

* publish to the official MCP Registry ([#49](https://github.com/Strom-Capital/mcp-server-db2i/issues/49)) ([856db9d](https://github.com/Strom-Capital/mcp-server-db2i/commit/856db9ddec904fb0c89c86a7665691c928a5d316)), closes [#48](https://github.com/Strom-Capital/mcp-server-db2i/issues/48)


### Miscellaneous

* ship the registry listing as 2.2.1 ([#51](https://github.com/Strom-Capital/mcp-server-db2i/issues/51)) ([7386edb](https://github.com/Strom-Capital/mcp-server-db2i/commit/7386edbfd930afacf9488884dc73a195b0a9833a))

## [2.2.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.1.0...v2.2.0) (2026-09-23)


### Features

* load read-only business SQL tools from YAML ([#47](https://github.com/Strom-Capital/mcp-server-db2i/issues/47)) ([690b985](https://github.com/Strom-Capital/mcp-server-db2i/commit/690b9858ff59d26e6d7dd1af1585e9f7aa064fe8))
* validate SQL and return object DDL and dependents ([#44](https://github.com/Strom-Capital/mcp-server-db2i/issues/44)) ([932a6a8](https://github.com/Strom-Capital/mcp-server-db2i/commit/932a6a839031635068ffa57c9e3a889672e71258))

## [2.1.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v2.0.0...v2.1.0) (2026-09-23)


### Features

* configurable tool selection and compact response format ([#37](https://github.com/Strom-Capital/mcp-server-db2i/issues/37)) ([0597685](https://github.com/Strom-Capital/mcp-server-db2i/commit/05976859f731071fbb21e1c128a5272a7c062f33)), closes [#35](https://github.com/Strom-Capital/mcp-server-db2i/issues/35)
* use DB2I_SCHEMA as the default library and add a schema allowlist ([#39](https://github.com/Strom-Capital/mcp-server-db2i/issues/39)) ([c4e9787](https://github.com/Strom-Capital/mcp-server-db2i/commit/c4e9787fbcf3d40abafcc3e63cbb2329f8627b13)), closes [#36](https://github.com/Strom-Capital/mcp-server-db2i/issues/36)


### Bug Fixes

* close read-only SQL and HTTP exposure gaps ([1c75a21](https://github.com/Strom-Capital/mcp-server-db2i/commit/1c75a218fa4841ace3b5cb60596a7fe5eda3f083)), closes [#40](https://github.com/Strom-Capital/mcp-server-db2i/issues/40)

## [2.0.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v1.3.2...v2.0.0) (2026-09-23)


### ⚠ BREAKING CHANGES

* migrate to MCP SDK v2 and default HTTP sessions to stateless ([#34](https://github.com/Strom-Capital/mcp-server-db2i/issues/34))

### Features

* migrate to MCP SDK v2 and default HTTP sessions to stateless ([#34](https://github.com/Strom-Capital/mcp-server-db2i/issues/34)) ([bf37f26](https://github.com/Strom-Capital/mcp-server-db2i/commit/bf37f268b8c33c965922eefac388b62e906223af)), closes [#27](https://github.com/Strom-Capital/mcp-server-db2i/issues/27)


### CI/CD

* publish npm via OIDC and allow republishing v1.3.2 ([e706589](https://github.com/Strom-Capital/mcp-server-db2i/commit/e706589e3b7932c9367906d7a1bb1a5b601e3e2d))
* publish npm via OIDC trusted publishing and allow tag retries ([1eb2362](https://github.com/Strom-Capital/mcp-server-db2i/commit/1eb2362adddba54119f82c2c96595af969a33f1c))
* run publish tests on Node 20, publish with Node 24 ([4c34d99](https://github.com/Strom-Capital/mcp-server-db2i/commit/4c34d99583f181e7e5b72d28116af3e34fe42cfd))
* run publish-job tests on Node 20 and publish with Node 24 ([b576466](https://github.com/Strom-Capital/mcp-server-db2i/commit/b57646667f125902fe31039abc294705e1f9aaa8))
* stop duplicate changelog rows and dedupe the release pipeline ([#32](https://github.com/Strom-Capital/mcp-server-db2i/issues/32)) ([5361afa](https://github.com/Strom-Capital/mcp-server-db2i/commit/5361afab8a589dd90ff39acf7a9f8b215dfb097c))

## [1.3.2](https://github.com/Strom-Capital/mcp-server-db2i/compare/v1.3.1...v1.3.2) (2026-09-23)


### Bug Fixes

* harden HTTP transport, clamp query limits, and bump MCP SDK to 1.30 ([#28](https://github.com/Strom-Capital/mcp-server-db2i/pull/28)) ([13ca726](https://github.com/Strom-Capital/mcp-server-db2i/commit/13ca726019d66e1d5969ee61565447d3313c9abc)), closes [#26](https://github.com/Strom-Capital/mcp-server-db2i/issues/26)

## [1.3.1](https://github.com/Strom-Capital/mcp-server-db2i/compare/v1.3.0...v1.3.1) (2026-03-05)


### Bug Fixes

* add node_modules/.bin to PATH in Docker builder stage ([994eff5](https://github.com/Strom-Capital/mcp-server-db2i/commit/994eff51ba0258803b66c644357e5c032c2388d7))

## [1.3.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v1.2.1...v1.3.0) (2026-01-18)


### Features

* **http:** add HTTP transport with token authentication ([#19](https://github.com/Strom-Capital/mcp-server-db2i/issues/19)) ([19fb0c8](https://github.com/Strom-Capital/mcp-server-db2i/commit/19fb0c8de7e3482fe7d5ae3b3b8f5b1be9cb55d4))
  * REST API endpoints for MCP protocol (`POST /mcp`, `GET /mcp`, `DELETE /mcp`)
  * OAuth-style token authentication via `POST /auth` endpoint
  * Three auth modes: `required` (per-user DB credentials), `token` (pre-shared), `none` (trusted networks)
  * Stateful and stateless session modes with configurable limits
  * Per-user database connection pools with automatic cleanup on token expiration
  * Built-in TLS/HTTPS support with certificate configuration
  * OpenAPI 3.1 specification at `/openapi.json`
  * CORS configuration with same-origin-only default
  * DNS rebinding protection middleware
* **config:** new environment variables for HTTP transport
  * `MCP_TRANSPORT` (stdio/http/both), `MCP_HTTP_PORT`, `MCP_HTTP_HOST`
  * `MCP_AUTH_MODE`, `MCP_AUTH_TOKEN`, `MCP_SESSION_MODE`
  * `MCP_TOKEN_EXPIRY`, `MCP_MAX_SESSIONS`, `MCP_CORS_ORIGINS`
  * `MCP_TLS_ENABLED`, `MCP_TLS_CERT_PATH`, `MCP_TLS_KEY_PATH`
* **docs:** comprehensive documentation in `/docs` folder
  * HTTP Transport guide, Configuration reference, Security guide
  * Docker deployment guide, Cursor integration examples, Development guide


### Bug Fixes

* **security:** use constant-time comparison for static token auth (timing attack prevention)
* **cors:** only enable CORS headers when `MCP_CORS_ORIGINS` is explicitly configured (default is same-origin only)
* **http:** close mcpServer when session creation fails to prevent resource leaks
* **http:** prevent closing shared 'global' pool on individual session failure in none/token auth modes
* **http:** handle race condition in `/auth` endpoint session limit with proper 503 response
* **http:** use crypto.randomBytes for unique test pool IDs to prevent collisions
* **config:** defer HTTP config validation until HTTP transport is enabled (allows stdio-only with HTTP env vars set)
* **docker:** suppress false-positive BuildKit warnings for ENV placeholders

## [1.2.1](https://github.com/Strom-Capital/mcp-server-db2i/compare/v1.2.0...v1.2.1) (2026-01-17)


### Bug Fixes

* add Docker secrets configuration to docker-compose.yml ([886d2bc](https://github.com/Strom-Capital/mcp-server-db2i/commit/886d2bcd481d58ad0e61f9809f8f102110150cca))

## [1.2.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v1.1.0...v1.2.0) (2026-01-17)


### Features

* add configurable query result size limits ([#15](https://github.com/Strom-Capital/mcp-server-db2i/issues/15)) ([0905b75](https://github.com/Strom-Capital/mcp-server-db2i/commit/0905b75afbc284fd0d0d806bb79478fccc9a16c9)), closes [#14](https://github.com/Strom-Capital/mcp-server-db2i/issues/14)
* add Docker secrets support for secure credential management ([#10](https://github.com/Strom-Capital/mcp-server-db2i/issues/10)) ([8d40b2a](https://github.com/Strom-Capital/mcp-server-db2i/commit/8d40b2ad51efe956e260033fb29690112fd5a2a1)), closes [#9](https://github.com/Strom-Capital/mcp-server-db2i/issues/9)
* add hostname format validation ([#13](https://github.com/Strom-Capital/mcp-server-db2i/issues/13)) ([f6ac711](https://github.com/Strom-Capital/mcp-server-db2i/commit/f6ac711b6e457d3a3f5230aea40231a7aa898bed)), closes [#12](https://github.com/Strom-Capital/mcp-server-db2i/issues/12)

## [1.1.0](https://github.com/Strom-Capital/mcp-server-db2i/compare/v1.0.0...v1.1.0) (2026-01-16)


### Features

* **security:** AST-based SQL security validator using node-sql-parser with regex fallback ([#2](https://github.com/Strom-Capital/mcp-server-db2i/issues/2))
* **logging:** Pino structured logging with JSON/pretty modes, TTY-aware colors, password redaction ([#3](https://github.com/Strom-Capital/mcp-server-db2i/issues/3))
* **rate-limiting:** Configurable request throttling with per-client tracking (default: 100 req/15 min) ([#5](https://github.com/Strom-Capital/mcp-server-db2i/issues/5))
* **testing:** Vitest test suite with 128 tests across 6 test files
* **linting:** ESLint configuration for code quality


### Bug Fixes

* **metadata:** Fix list_indexes query to use LISTAGG for column names (was throwing SQL0206)


### Code Refactoring

* Extract server setup into `src/server.ts`
* Create `src/utils/` modules for logger, rate limiter, and security validator
* Update CI workflows to run tests and lint checks


## 1.0.0 (2026-01-16)


### ⚠ BREAKING CHANGES

* Initial public release of MCP server for IBM DB2 for i

### Features

* initial release ([aa8ef0a](https://github.com/Strom-Capital/mcp-server-db2i/commit/aa8ef0a669343dcc92c688f29658104506b81953))
