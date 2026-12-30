/**
 * Configuration module for IBM Db2i MCP Server
 * Handles environment variables and the JDBC / ODBC connection options
 *
 * Database driver:
 * - DB2I_DRIVER: 'odbc' | 'jt400' | 'mapepire' (default: 'odbc')
 * - DB2I_JDBC_OPTIONS: extra JT400 properties, `key=value;key=value` (jt400 and mapepire)
 * - DB2I_ODBC_OPTIONS: extra IBM i Access ODBC keywords, `KEY=value;KEY=value`
 * - DB2I_MAPEPIRE_OPTIONS: Mapepire transport settings, `key=value;key=value`
 *
 * Supports file-based secrets (e.g., Docker secrets) via *_FILE environment variables.
 * File-based secrets take priority over plain environment variables.
 * 
 * HTTP Transport Configuration:
 * - MCP_TRANSPORT: 'stdio' | 'http' | 'both' (default: 'stdio')
 * - MCP_HTTP_PORT: HTTP server port (default: 3000)
 * - MCP_HTTP_HOST: HTTP bind address (default: '127.0.0.1')
 * - MCP_SESSION_MODE: 'stateful' | 'stateless' (default: 'stateless'; stateful is deprecated)
 * - MCP_AUTH_MODE: 'required' | 'token' | 'none' (default: 'required')
 * - MCP_AUTH_TOKEN: Static token for 'token' auth mode
 * - MCP_TLS_ENABLED: Enable built-in TLS (default: false)
 * - MCP_TLS_CERT_PATH: Path to TLS certificate
 * - MCP_TLS_KEY_PATH: Path to TLS private key
 * - MCP_TOKEN_EXPIRY: Token lifetime in seconds (default: 3600)
 * - MCP_MAX_SESSIONS: Maximum concurrent sessions (default: 100)
 * - MCP_POOL_IDLE_TIMEOUT: Seconds before an unused HTTP session's connections close (default: 600, 0 = never)
 * - MCP_CORS_ORIGINS: CORS allowed origins (comma-separated, '*' for all)
 * - MCP_ALLOWED_HOSTS: Extra Host header names, added to loopback (comma-separated)
 * - MCP_ALLOW_UNAUTHENTICATED_HTTP: Allow MCP_AUTH_MODE=none on a non-loopback bind
 * - MCP_AUTH_ALLOWED_DB_HOSTS: Hosts /auth may open a database connection to
 * - MCP_OAUTH_ENABLED: Built-in OAuth authorization server (requires MCP_AUTH_MODE=required)
 * - MCP_PUBLIC_URL: External origin of the server, the OAuth issuer
 * - MCP_OAUTH_REDIRECT_URIS: Redirect URIs OAuth clients may register
 * - MCP_OAUTH_SECRET: Key that signs OAuth client IDs and login requests
 * - MCP_OAUTH_REFRESH_EXPIRY: OAuth refresh token lifetime in seconds (default: 7 days)
 * - MCP_OAUTH_STATE_FILE: File that keeps OAuth refresh grants across restarts
 * - MCP_OAUTH_BRAND_NAME, MCP_OAUTH_LOGO, MCP_OAUTH_TITLE, MCP_OAUTH_SYSTEM_LABEL, MCP_OAUTH_ACCENT,
 *   MCP_OAUTH_ACCENT_DARK, MCP_OAUTH_FONT_FAMILY, MCP_OAUTH_FONT_FILE: sign-in page branding
 * - MCP_OAUTH_LANGUAGE, MCP_OAUTH_STRINGS: sign-in page language and wording
 * - MCP_TRUST_PROXY: Express 'trust proxy' setting, so rate limits see the client address behind a proxy
 */

import crypto from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { readSignInBranding, type SignInBranding } from './auth/signInBranding.js';
import { readSignInText, type SignInText } from './auth/signInStrings.js';

/**
 * Database drivers. `jt400` is the JDBC bridge (needs a JRE). `odbc` uses the
 * npm `odbc` package with the IBM i Access ODBC driver and needs no Java.
 * `mapepire` runs the Mapepire server on the IBM i inside an SSH session and
 * needs Java on the IBM i only.
 */
export const DB_DRIVERS = ['jt400', 'odbc', 'mapepire'] as const;

/** Name of the one system the DB2I_* variables describe when DB2I_PROFILES is unset. */
export const DEFAULT_SYSTEM_NAME = 'default';
export type DbDriverName = (typeof DB_DRIVERS)[number];

export interface DB2iConfig {
  hostname: string;
  port: number;
  username: string;
  password: string;
  database: string;
  schema: string;
  /** Selected by DB2I_DRIVER. Defaults to odbc. */
  driver: DbDriverName;
  /** Extra JT400 properties from DB2I_JDBC_OPTIONS. Used when driver is jt400. */
  jdbcOptions: Record<string, string>;
  /** Extra ODBC connection keywords from DB2I_ODBC_OPTIONS. Used when driver is odbc. */
  odbcOptions: Record<string, string>;
  /** Transport settings from DB2I_MAPEPIRE_OPTIONS. Used when driver is mapepire. */
  mapepireOptions?: Record<string, string>;
  /** Seconds before a statement is cancelled, from a profile's queryTimeout. Unset means QUERY_TIMEOUT. */
  queryTimeout?: number;
}

/**
 * Get the database driver from DB2I_DRIVER.
 * Defaults to odbc, which needs no Java. jt400 is opt-in.
 */
export function getDbDriver(): DbDriverName {
  const raw = process.env.DB2I_DRIVER?.trim();
  if (!raw) {
    return 'odbc';
  }
  const value = raw.toLowerCase();
  if ((DB_DRIVERS as readonly string[]).includes(value)) {
    return value as DbDriverName;
  }
  throw new Error(
    `Invalid DB2I_DRIVER value: "${raw}". Must be one of: ${DB_DRIVERS.join(', ')}`
  );
}

/**
 * Valid log levels for the application
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

/**
 * Get the configured log level from environment
 * Defaults to 'info' if not set or invalid
 */
export function getLogLevel(): LogLevel {
  const level = process.env.LOG_LEVEL?.toLowerCase();
  const validLevels: LogLevel[] = ['debug', 'info', 'warn', 'error', 'fatal'];

  if (level && validLevels.includes(level as LogLevel)) {
    return level as LogLevel;
  }

  return 'info';
}

/**
 * Read a secret value from a file.
 * Docker secrets are typically mounted at /run/secrets/<secret_name>
 *
 * @param filePath - Path to the file containing the secret
 * @returns The secret value with leading/trailing whitespace trimmed
 * @throws Error if file cannot be read
 */
export function readSecretFromFile(filePath: string): string {
  if (!existsSync(filePath)) {
    throw new Error(`Secret file not found: ${filePath}`);
  }
  return readFileSync(filePath, 'utf8').trim();
}

/**
 * Get a secret value from either a file or environment variable.
 * File-based secrets take priority (more secure).
 *
 * @param envVar - Name of the environment variable containing the value
 * @param fileEnvVar - Name of the environment variable containing the file path
 * @returns The secret value, or undefined if neither is set
 */
export function getSecret(envVar: string, fileEnvVar: string): string | undefined {
  const filePath = process.env[fileEnvVar];
  if (filePath) {
    return readSecretFromFile(filePath);
  }
  return process.env[envVar];
}

/**
 * Validate hostname format.
 * Accepts valid hostnames (RFC 1123) and IPv4 addresses.
 *
 * @param hostname - The hostname or IP address to validate
 * @returns true if the hostname format is valid, false otherwise
 */
export function validateHostname(hostname: string): boolean {
  const trimmed = hostname.trim();
  if (!trimmed) return false;

  // IPv4 pattern: four octets separated by dots
  const ipv4Pattern = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
  const ipv4Match = trimmed.match(ipv4Pattern);
  if (ipv4Match) {
    // Validate each octet is 0-255
    return ipv4Match.slice(1).every((octet) => {
      const num = parseInt(octet, 10);
      return num >= 0 && num <= 255;
    });
  }

  // Hostname pattern (RFC 1123):
  // - Labels separated by dots
  // - Each label: 1-63 chars, alphanumeric or hyphen, cannot start/end with hyphen
  // - Total length up to 253 chars
  if (trimmed.length > 253) return false;

  const hostnamePattern =
    /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  return hostnamePattern.test(trimmed);
}

/**
 * Parse driver options from a semicolon-separated string
 * Format: "key1=value1;key2=value2". Used for both DB2I_JDBC_OPTIONS and
 * DB2I_ODBC_OPTIONS.
 */
export function parseJdbcOptions(optionsString: string | undefined): Record<string, string> {
  if (!optionsString) {
    return {};
  }

  const options: Record<string, string> = {};
  const pairs = optionsString.split(';');

  for (const pair of pairs) {
    const trimmed = pair.trim();
    if (!trimmed) continue;

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex > 0) {
      const key = trimmed.substring(0, eqIndex).trim();
      const value = trimmed.substring(eqIndex + 1).trim();
      options[key] = value;
    }
  }

  return options;
}

/**
 * Look up a JDBC option by name, ignoring key case.
 */
function jdbcOption(options: Record<string, string>, name: string): string | undefined {
  const key = Object.keys(options).find((candidate) => candidate.toLowerCase() === name);
  return key === undefined ? undefined : options[key];
}

/**
 * IBM i Access ODBC keywords have a short form and a long alias
 * (NAM / Naming, CONNTYPE / ConnectionType, ...). Both are case-insensitive.
 */
const ODBC_KEYWORD_ALIASES: Record<string, readonly string[]> = {
  driver: ['driver'],
  dsn: ['dsn'],
  nam: ['nam', 'naming'],
  dft: ['dft', 'dateformat'],
  conntype: ['conntype', 'connectiontype'],
  dbq: ['dbq', 'defaultlibraries'],
  trimchar: ['trimchar', 'trimcharfields'],
  ssl: ['ssl'],
};

/**
 * Look up an ODBC keyword by its canonical short name, accepting the long
 * alias and ignoring case.
 */
function odbcOption(options: Record<string, string>, name: string): string | undefined {
  const names = ODBC_KEYWORD_ALIASES[name] ?? [name];
  const key = Object.keys(options).find((candidate) => names.includes(candidate.toLowerCase()));
  return key === undefined ? undefined : options[key];
}

/**
 * Security-relevant JDBC settings derived from DB2I_JDBC_OPTIONS.
 * `access` is unset when the driver default of read only should apply.
 */
export function jdbcConnectionSecurity(
  options: Record<string, string> = parseJdbcOptions(process.env.DB2I_JDBC_OPTIONS)
): { accessOverride?: string; secure: boolean } {
  const accessOverride = jdbcOption(options, 'access');
  const secureValue = jdbcOption(options, 'secure');
  return {
    accessOverride,
    secure: secureValue?.toLowerCase() === 'true',
  };
}

/**
 * Security-relevant ODBC settings derived from DB2I_ODBC_OPTIONS.
 * `CONNTYPE` is unset when the default of read only (CONNTYPE=2) applies.
 * `SSL=1` encrypts the whole connection; the driver default encrypts only the password.
 */
export function odbcConnectionSecurity(
  options: Record<string, string> = parseJdbcOptions(process.env.DB2I_ODBC_OPTIONS)
): { accessOverride?: string; secure: boolean } {
  return {
    accessOverride: odbcOption(options, 'conntype'),
    secure: odbcOption(options, 'ssl')?.trim() === '1',
  };
}

/**
 * Mapepire transports. `ssh` starts the Mapepire server inside an SSH session.
 * `daemon` (a running Mapepire server on port 8076) is reserved for later.
 */
export const MAPEPIRE_TRANSPORTS = ['ssh', 'daemon'] as const;
export type MapepireTransport = (typeof MAPEPIRE_TRANSPORTS)[number];

/**
 * How the Mapepire server started over SSH connects to Db2. `tcp` (the
 * default) is the Toolbox (jt400) driver to the database host server on the
 * same system. `cli` is the native JDBC driver in the SSH job, which fails
 * when the job CCSID is 65535 on mapepire-server 2.4 and later.
 */
export const MAPEPIRE_TECHNIQUES = ['cli', 'tcp'] as const;
export type MapepireTechnique = (typeof MAPEPIRE_TECHNIQUES)[number];

/** How the SSH host key is checked. */
export type HostKeyCheck = 'pinned' | 'known_hosts' | 'off';

/** Settings shared by every Mapepire transport. */
interface MapepireCommonSettings {
  /** Milliseconds to wait for the Mapepire server to start. */
  startupTimeout: number;
  /** Maximum Mapepire jobs (server processes) per pool. */
  maxJobs: number;
  /** Milliseconds before an idle job beyond the first is closed. */
  idleTimeout: number;
  /** Milliseconds to wait for one request (a query or a fetch) to answer. */
  requestTimeout: number;
}

export interface MapepireSshSettings extends MapepireCommonSettings {
  transport: 'ssh';
  sshPort: number;
  /** Pinned host key fingerprint, `SHA256:<base64>`. */
  hostKey?: string;
  /** known_hosts file to check the host key against. */
  knownHostsFile: string;
  hostKeyCheck: HostKeyCheck;
  /** Private key file for SSH login instead of the password. */
  privateKeyFile?: string;
  /**
   * SSH agent for the login, passed to ssh2 as is: the agent socket path
   * (from SSH_AUTH_SOCK when `agent=true`), a Windows named pipe, or `pageant`.
   */
  agent?: string;
  /** Java binary on the IBM i. Unset means the mapepire-js default. */
  javaPath?: string;
  /** Server JAR already on the IBM i. Unset means the bundled JAR is installed privately. */
  serverPath?: string;
  /** How the server connects to Db2. Defaults to `tcp`. */
  technique: MapepireTechnique;
}

/** Settings of every implemented transport. A daemon member is added with that transport. */
export type MapepireSettings = MapepireSshSettings;

const MAPEPIRE_OPTION_KEYS = [
  'transport',
  'startupTimeout',
  'maxJobs',
  'idleTimeout',
  'requestTimeout',
  'sshPort',
  'hostKey',
  'knownHostsFile',
  'insecureHostKey',
  'privateKeyFile',
  'agent',
  'javaPath',
  'serverPath',
  'technique',
] as const;

/**
 * Look up a Mapepire option by name, ignoring key case.
 */
function mapepireOption(options: Record<string, string>, name: string): string | undefined {
  const value = jdbcOption(options, name.toLowerCase())?.trim();
  return value === '' ? undefined : value;
}

function mapepireInt(
  options: Record<string, string>,
  name: string,
  fallback: number,
  min: number,
  label: string,
  max = Number.MAX_SAFE_INTEGER
): number {
  const raw = mapepireOption(options, name);
  if (raw === undefined) {
    return fallback;
  }
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < min || value > max) {
    const range = max === Number.MAX_SAFE_INTEGER ? `of at least ${min}` : `from ${min} to ${max}`;
    throw new Error(`${label}: ${name} must be a whole number ${range}, got "${raw}"`);
  }
  return value;
}

function mapepireBool(options: Record<string, string>, name: string, label: string): boolean {
  const raw = mapepireOption(options, name);
  if (raw === undefined) {
    return false;
  }
  const value = raw.toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${label}: ${name} must be true or false, got "${raw}"`);
}

/** The default known_hosts file, `~/.ssh/known_hosts`. */
export function defaultKnownHostsFile(): string {
  return join(homedir(), '.ssh', 'known_hosts');
}

/**
 * Parse and check DB2I_MAPEPIRE_OPTIONS (or a profile's mapepireOptions).
 * Throws on an unknown key, a bad value or an unsupported transport, so a
 * mistake stops startup instead of the first query.
 */
export function resolveMapepireSettings(
  options: Record<string, string> = parseJdbcOptions(process.env.DB2I_MAPEPIRE_OPTIONS),
  label = 'DB2I_MAPEPIRE_OPTIONS'
): MapepireSettings {
  const known = new Set<string>(MAPEPIRE_OPTION_KEYS.map((key) => key.toLowerCase()));
  for (const key of Object.keys(options)) {
    if (!known.has(key.toLowerCase())) {
      throw new Error(
        `${label}: unknown option "${key}". Valid options: ${MAPEPIRE_OPTION_KEYS.join(', ')}`
      );
    }
  }

  const rawTransport = mapepireOption(options, 'transport')?.toLowerCase() ?? 'ssh';
  if (!(MAPEPIRE_TRANSPORTS as readonly string[]).includes(rawTransport)) {
    throw new Error(
      `${label}: transport must be one of: ${MAPEPIRE_TRANSPORTS.join(', ')}, got "${rawTransport}"`
    );
  }
  const transport = rawTransport as MapepireTransport;
  if (transport === 'daemon') {
    throw new Error(
      `${label}: transport=daemon is not supported yet. Use transport=ssh, or the odbc or jt400 driver.`
    );
  }

  const hostKey = mapepireOption(options, 'hostKey');
  if (hostKey !== undefined && !/^SHA256:[A-Za-z0-9+/]{43}=?$/.test(hostKey)) {
    throw new Error(
      `${label}: hostKey must be an OpenSSH SHA256 fingerprint such as SHA256:abc...xyz (43 base64 characters), got "${hostKey}"`
    );
  }
  const insecureHostKey = mapepireBool(options, 'insecureHostKey', label);
  if (insecureHostKey && hostKey !== undefined) {
    throw new Error(`${label}: set either hostKey or insecureHostKey=true, not both`);
  }

  const rawTechnique = mapepireOption(options, 'technique')?.toLowerCase();
  if (rawTechnique !== undefined && !(MAPEPIRE_TECHNIQUES as readonly string[]).includes(rawTechnique)) {
    throw new Error(
      `${label}: technique must be one of: ${MAPEPIRE_TECHNIQUES.join(', ')}, got "${rawTechnique}"`
    );
  }

  const privateKeyFile = mapepireOption(options, 'privateKeyFile');
  const agent = mapepireAgent(options, label);
  if (privateKeyFile !== undefined && agent !== undefined) {
    throw new Error(`${label}: set either privateKeyFile or agent, not both`);
  }

  return {
    transport,
    startupTimeout: mapepireInt(options, 'startupTimeout', 60_000, 1_000, label),
    maxJobs: mapepireInt(options, 'maxJobs', 2, 1, label),
    idleTimeout: mapepireInt(options, 'idleTimeout', 600_000, 1_000, label),
    requestTimeout: mapepireInt(options, 'requestTimeout', 120_000, 1_000, label),
    sshPort: mapepireInt(options, 'sshPort', 22, 1, label, 65_535),
    hostKey: hostKey?.replace(/=$/, ''),
    knownHostsFile: mapepireOption(options, 'knownHostsFile') ?? defaultKnownHostsFile(),
    hostKeyCheck: insecureHostKey ? 'off' : hostKey !== undefined ? 'pinned' : 'known_hosts',
    privateKeyFile,
    agent,
    javaPath: mapepireOption(options, 'javaPath'),
    serverPath: mapepireOption(options, 'serverPath'),
    technique: (rawTechnique as MapepireTechnique | undefined) ?? 'tcp',
  };
}

/** Mapepire options that make SSH log in with a key instead of the password. */
const SSH_KEY_LOGIN_OPTIONS = ['privateKeyFile', 'agent'] as const;

/**
 * The SSH agent the `agent` option asks for. `true` reads SSH_AUTH_SOCK,
 * `false` means none, `pageant` is PuTTY's agent on Windows, and anything
 * else must be an absolute socket path or a Windows named pipe, so a typo
 * fails at startup instead of on the first query.
 */
function mapepireAgent(options: Record<string, string>, label: string): string | undefined {
  const raw = mapepireOption(options, 'agent');
  if (raw === undefined) {
    return undefined;
  }
  const value = raw.toLowerCase();
  if (value === 'false') {
    return undefined;
  }
  if (value === 'true') {
    const socket = process.env.SSH_AUTH_SOCK?.trim();
    if (!socket) {
      throw new Error(
        `${label}: agent=true needs SSH_AUTH_SOCK in the environment. Start ssh-agent, or set agent to the socket path`
      );
    }
    return socket;
  }
  if (value === 'pageant') {
    return 'pageant';
  }
  if (/^(\/|[A-Za-z]:[\\/]|\\\\[.?]\\pipe\\)/.test(raw)) {
    return raw;
  }
  throw new Error(`${label}: agent must be true, false, pageant or an absolute socket path, got "${raw}"`);
}

/**
 * True when the mapepire driver logs in over SSH with a private key or an
 * agent, so no password is needed. Does not resolve the agent socket, so a
 * missing SSH_AUTH_SOCK is reported by resolveMapepireSettings with its label.
 */
export function usesSshKeyLogin(
  driver: DbDriverName,
  mapepireOptions: Record<string, string> | undefined
): boolean {
  if (driver !== 'mapepire') {
    return false;
  }
  const options = mapepireOptions ?? {};
  const agent = mapepireOption(options, 'agent')?.toLowerCase();
  return mapepireOption(options, 'privateKeyFile') !== undefined || (agent !== undefined && agent !== 'false');
}

/**
 * Mapepire options without `privateKeyFile` or `agent`, so SSH logs in with the
 * configured password. An HTTP /auth login checks the caller's password by
 * connecting, and the server's own key or agent would let any password through.
 */
export function withoutSshKeyLogin(mapepireOptions: Record<string, string> | undefined): Record<string, string> {
  const dropped = new Set<string>(SSH_KEY_LOGIN_OPTIONS.map((key) => key.toLowerCase()));
  return Object.fromEntries(
    Object.entries(mapepireOptions ?? {}).filter(([key]) => !dropped.has(key.toLowerCase()))
  );
}

/**
 * JT400 properties for the Mapepire server's JDBC connection. Same defaults
 * and read-only rule as the jt400 driver, without host and credentials: the
 * server runs on the IBM i as the SSH user.
 */
export function buildMapepireJdbcOptions(
  config: DB2iConfig,
  options?: BuildConnectionOptions
): Record<string, string> {
  const { host: _host, user: _user, password: _password, ...jdbc } = buildConnectionConfig(
    config,
    options
  );
  // mapepire-js joins these as `key=value;...` with no escaping, so a `;`
  // would add a property, and an `=` in a key would split it.
  for (const [key, value] of Object.entries(jdbc)) {
    if (key.includes(';') || key.includes('=') || value.includes(';')) {
      throw new Error(`JDBC option "${key}" cannot contain ';' (or '=' in the name) with the mapepire driver`);
    }
  }
  return jdbc;
}

export interface ConnectionSecurity {
  driver: DbDriverName;
  /** The variable that carries driver options, for log messages. */
  optionsVariable: string;
  /** The operator's explicit access setting, when it overrides the read-only default. */
  accessOverride?: string;
  /** Whether the database connection is encrypted. */
  secure: boolean;
  /** What to set to turn encryption on, for log messages. */
  secureHint: string;
  /** mapepire only: how the SSH host key is checked. */
  hostKeyCheck?: HostKeyCheck;
}

/**
 * Security-relevant settings of the selected driver, for the startup warnings.
 * `options` are the driver's own options (JDBC options for jt400 and mapepire).
 * `mapepireOptions` are the Mapepire transport settings.
 */
export function connectionSecurity(
  driver: DbDriverName = getDbDriver(),
  options?: Record<string, string>,
  mapepireOptions?: Record<string, string>,
  mapepireLabel?: string
): ConnectionSecurity {
  if (driver === 'odbc') {
    return {
      driver,
      optionsVariable: 'DB2I_ODBC_OPTIONS',
      ...odbcConnectionSecurity(options),
      secureHint: 'SSL=1',
    };
  }
  if (driver === 'mapepire') {
    const settings = resolveMapepireSettings(mapepireOptions, mapepireLabel);
    return {
      driver,
      optionsVariable: 'DB2I_JDBC_OPTIONS',
      accessOverride: jdbcConnectionSecurity(options).accessOverride,
      // SSH encrypts the session. The JDBC connection stays on the IBM i.
      secure: true,
      secureHint: '',
      hostKeyCheck: settings.hostKeyCheck,
    };
  }
  return {
    driver,
    optionsVariable: 'DB2I_JDBC_OPTIONS',
    ...jdbcConnectionSecurity(options),
    secureHint: 'secure=true',
  };
}

/**
 * JT400 `extended metadata=true` replaces column names with LABEL ON text.
 * Masking matches result keys, so that option would let a value through.
 * The ODBC driver reports column names, so the check applies to jt400 and to
 * mapepire, whose server uses JT400 with the same options.
 */
export function assertExtendedMetadataAllowsMasking(
  maskingLoaded: boolean,
  driver: DbDriverName = getDbDriver(),
  options: Record<string, string> = parseJdbcOptions(process.env.DB2I_JDBC_OPTIONS),
  optionsLabel = 'DB2I_JDBC_OPTIONS'
): void {
  if (!maskingLoaded || driver === 'odbc') {
    return;
  }
  const value = jdbcOption(options, 'extended metadata');
  if (value?.toLowerCase() === 'true') {
    throw new Error(
      `${optionsLabel} sets extended metadata=true, which renames result columns, so masking rules cannot be applied. Remove that option or the masking rules.`
    );
  }
}

/**
 * Load configuration from environment variables.
 *
 * Supports file-based secrets for sensitive values (recommended for production):
 * - DB2I_PASSWORD_FILE: Path to file containing password (e.g., Docker secret)
 * - DB2I_USERNAME_FILE: Path to file containing username (optional)
 *
 * File-based secrets take priority over plain environment variables.
 */
export function loadConfig(): DB2iConfig {
  const hostname = process.env.DB2I_HOSTNAME;
  const username = getSecret('DB2I_USERNAME', 'DB2I_USERNAME_FILE');
  const password = getSecret('DB2I_PASSWORD', 'DB2I_PASSWORD_FILE');

  if (!hostname) {
    throw new Error('DB2I_HOSTNAME environment variable is required');
  }
  if (!validateHostname(hostname)) {
    throw new Error(
      `Invalid DB2I_HOSTNAME format: "${hostname}". Must be a valid hostname or IPv4 address.`
    );
  }
  if (!username) {
    throw new Error(
      'DB2I_USERNAME environment variable is required (or DB2I_USERNAME_FILE for file-based secret)'
    );
  }
  const driver = getDbDriver();
  const mapepireOptions = parseJdbcOptions(process.env.DB2I_MAPEPIRE_OPTIONS);
  if (!password && !usesSshKeyLogin(driver, mapepireOptions)) {
    throw new Error(
      'DB2I_PASSWORD environment variable is required (or DB2I_PASSWORD_FILE for file-based secret)'
    );
  }

  return {
    hostname,
    port: readIntEnv('DB2I_PORT', 446),
    username,
    password: password ?? '',
    database: process.env.DB2I_DATABASE || '*LOCAL',
    schema: process.env.DB2I_SCHEMA || '',
    driver,
    jdbcOptions: parseJdbcOptions(process.env.DB2I_JDBC_OPTIONS),
    odbcOptions: parseJdbcOptions(process.env.DB2I_ODBC_OPTIONS),
    mapepireOptions,
  };
}

/**
 * Build JDBC connection configuration for node-jt400
 */
export interface BuildConnectionOptions {
  /**
   * When false, omit JDBC `access` so QSYS2.GENERATE_SQL can return its
   * result set. A read-only connection rejects that procedure. The default
   * connection stays read only.
   */
  readOnly?: boolean;
}

/**
 * True when the read-only pool may run in Mapepire's basic-query-only mode.
 * Mapepire server 2.6.0 and later turn that mode on for a connection whose JDBC
 * properties contain `access=read only`, which the read-only pool sends unless
 * the operator set `access` to something else. In that mode the server refuses
 * schema-qualified and table functions, such as QSYS2.PARSE_STATEMENT.
 * mapepire-js may run an older server, so this says "may".
 *
 * @param config - The system's configuration
 */
export function readOnlyPoolMayBeBasicQueryOnly(config: DB2iConfig): boolean {
  if (config.driver !== 'mapepire') {
    return false;
  }
  const access = jdbcOption(config.jdbcOptions, 'access') ?? 'read only';
  return access.trim().toLowerCase() === 'read only';
}

export function buildConnectionConfig(config: DB2iConfig, options?: BuildConnectionOptions): {
  host: string;
  user: string;
  password: string;
  [key: string]: string;
} {
  const connectionConfig: {
    host: string;
    user: string;
    password: string;
    [key: string]: string;
  } = {
    host: config.hostname,
    user: config.username,
    password: config.password,
  };

  // Add default naming convention (system naming uses / for library separator)
  if (jdbcOption(config.jdbcOptions, 'naming') === undefined) {
    connectionConfig['naming'] = 'system';
  }

  // Add date format if not specified
  if (jdbcOption(config.jdbcOptions, 'date format') === undefined) {
    connectionConfig['date format'] = 'iso';
  }

  const readOnly = options?.readOnly !== false;

  // Read-only at the driver, unless the operator set access explicitly.
  // An explicit value is merged below and overrides this default.
  // The GENERATE_SQL connection passes readOnly: false and drops `access`.
  if (readOnly && jdbcOption(config.jdbcOptions, 'access') === undefined) {
    connectionConfig['access'] = 'read only';
  }

  // Unqualified names resolve to the configured schema unless the operator
  // already set a library list. An explicit `libraries` option wins because
  // JDBC options are merged afterwards.
  const hasLibraries = Object.keys(config.jdbcOptions).some(
    (key) => key.toLowerCase() === 'libraries'
  );
  if (config.schema && !hasLibraries) {
    connectionConfig['libraries'] = config.schema;
  }

  // Merge additional JDBC options
  for (const [key, value] of Object.entries(config.jdbcOptions)) {
    if (!readOnly && key.toLowerCase() === 'access') {
      continue;
    }
    connectionConfig[key] = value;
  }

  return connectionConfig;
}

/**
 * Build the IBM i Access ODBC connection keywords for the `odbc` package.
 * Mirrors buildConnectionConfig: the same defaults, the same override rules.
 *
 * DB2I_PORT and DB2I_DATABASE are not applied, matching the JDBC builder. The
 * ODBC driver talks to the host servers, not the DRDA port.
 */
export function buildOdbcConnectionConfig(
  config: DB2iConfig,
  options?: BuildConnectionOptions
): Record<string, string> {
  const keywords: Record<string, string> = {};
  const extra = config.odbcOptions;

  // The operator may point at a DSN or another driver name instead.
  if (odbcOption(extra, 'driver') === undefined && odbcOption(extra, 'dsn') === undefined) {
    keywords['DRIVER'] = 'IBM i Access ODBC Driver';
  }
  keywords['SYSTEM'] = config.hostname;
  keywords['UID'] = config.username;
  keywords['PWD'] = config.password;

  // System naming: `/` stays the library separator, like naming=system on JDBC.
  if (odbcOption(extra, 'nam') === undefined) {
    keywords['NAM'] = '1';
  }
  // ISO dates, like `date format=iso` on JDBC.
  if (odbcOption(extra, 'dft') === undefined) {
    keywords['DFT'] = '5';
  }
  // JT400 trims CHAR padding by default; the ODBC driver does not.
  if (odbcOption(extra, 'trimchar') === undefined) {
    keywords['TRIMCHAR'] = '1';
  }
  // node-odbc reads character data as UTF-8. Without CCSID=1208 the driver
  // sends it in another code page, and every non-ASCII character (Ä, Ö, €)
  // arrives as U+FFFD. JT400 and Mapepire convert to Unicode themselves.
  if (odbcOption(extra, 'ccsid') === undefined) {
    keywords['CCSID'] = '1208';
  }

  const readOnly = options?.readOnly !== false;

  // Read-only at the driver (CONNTYPE=2, SELECT only) unless the operator set
  // CONNTYPE explicitly. The GENERATE_SQL connection passes readOnly: false
  // and drops CONNTYPE, so the driver default (read/write) applies there.
  if (readOnly && odbcOption(extra, 'conntype') === undefined) {
    keywords['CONNTYPE'] = '2';
  }

  // Unqualified names resolve to the configured schema unless the operator
  // already set a library list.
  if (config.schema && odbcOption(extra, 'dbq') === undefined) {
    keywords['DBQ'] = config.schema;
  }

  // Merge DB2I_ODBC_OPTIONS last so the operator's keywords win.
  for (const [key, value] of Object.entries(extra)) {
    if (!readOnly && ODBC_KEYWORD_ALIASES['conntype'].includes(key.toLowerCase())) {
      continue;
    }
    keywords[key] = value;
  }

  return keywords;
}

/**
 * Serialize ODBC keywords into a connection string.
 * A value containing `;`, `=`, `{` or surrounding spaces is wrapped in braces.
 * unixODBC cannot escape `}` inside a braced value, so such values are rejected.
 */
export function serializeOdbcConnectionString(keywords: Record<string, string>): string {
  return Object.entries(keywords)
    .map(([key, value]) => {
      if (value.includes('}')) {
        throw new Error(
          `ODBC connection keyword ${key} contains "}", which cannot be escaped in a connection string`
        );
      }
      const needsBraces = /[;={]/.test(value) || value !== value.trim();
      return `${key}=${needsBraces ? `{${value}}` : value}`;
    })
    .join(';');
}

/**
 * Get the default schema from config
 */
export function getDefaultSchema(config: DB2iConfig): string | undefined {
  return config.schema || undefined;
}

/**
 * Rate limit configuration interface
 */
export interface RateLimitConfig {
  /** Time window in milliseconds (default: 900000 = 15 minutes) */
  windowMs: number;
  /** Maximum requests allowed per window (default: 100) */
  maxRequests: number;
  /** Whether rate limiting is enabled (default: true) */
  enabled: boolean;
}

/**
 * Default rate limit configuration values
 *
 * Environment variables:
 * - RATE_LIMIT_WINDOW_MS: Time window in milliseconds (default: 900000)
 * - RATE_LIMIT_MAX_REQUESTS: Max requests per window (default: 100)
 * - RATE_LIMIT_ENABLED: Set to 'false' or '0' to disable (default: true)
 */
export const DEFAULT_RATE_LIMIT: RateLimitConfig = {
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 100,
  enabled: true,
};

/**
 * A per-client-IP request limit over a fixed window
 */
export interface IpRateLimitConfig {
  /** Requests allowed per IP address in the window */
  limit: number;
  /** Window length in milliseconds */
  windowMs: number;
}

/**
 * Longest window the in-memory rate limit store accepts. Its cleanup timer uses
 * setInterval, which fires every millisecond for larger delays and would clear
 * the counts almost at once.
 */
export const MAX_RATE_LIMIT_WINDOW_MS = 2 ** 31 - 1;

/**
 * Default login rate limit: POST /auth and the OAuth sign-in form share it.
 *
 * Environment variables:
 * - AUTH_RATE_LIMIT_MAX_ATTEMPTS: Attempts per IP address in the window (default: 5)
 * - AUTH_RATE_LIMIT_WINDOW_MS: Window length in milliseconds (default: 60000)
 */
export const DEFAULT_AUTH_RATE_LIMIT: IpRateLimitConfig = {
  limit: 5,
  windowMs: 60_000, // 1 minute
};

/**
 * Default request limit across all /oauth/* endpoints. Generous, because
 * hosted clients such as claude.ai share egress addresses.
 *
 * Environment variables:
 * - OAUTH_RATE_LIMIT_MAX_REQUESTS: Requests per IP address in the window (default: 120)
 * - OAUTH_RATE_LIMIT_WINDOW_MS: Window length in milliseconds (default: 60000)
 */
export const DEFAULT_OAUTH_RATE_LIMIT: IpRateLimitConfig = {
  limit: 120,
  windowMs: 60_000, // 1 minute
};

/**
 * Read a per-IP rate limit from a count variable and a window variable.
 *
 * @throws Error if either value is not a whole number from 1 up to its maximum
 */
function readIpRateLimit(limitVar: string, windowVar: string, defaults: IpRateLimitConfig): IpRateLimitConfig {
  return {
    limit: readIntEnvInRange(limitVar, defaults.limit, 1, Number.MAX_SAFE_INTEGER),
    windowMs: readIntEnvInRange(windowVar, defaults.windowMs, 1, MAX_RATE_LIMIT_WINDOW_MS),
  };
}

/**
 * Get the login rate limit (POST /auth and the OAuth sign-in form) from
 * environment variables. There is deliberately no switch to turn this limit
 * off, and RATE_LIMIT_ENABLED does not affect it, because it guards against
 * password guessing.
 *
 * @throws Error if either value is out of range
 */
export function getAuthRateLimitConfig(): IpRateLimitConfig {
  return readIpRateLimit('AUTH_RATE_LIMIT_MAX_ATTEMPTS', 'AUTH_RATE_LIMIT_WINDOW_MS', DEFAULT_AUTH_RATE_LIMIT);
}

/**
 * Get the OAuth endpoint rate limit from environment variables. Like the login
 * limit, it has no off switch and RATE_LIMIT_ENABLED does not affect it.
 *
 * @throws Error if either value is out of range
 */
export function getOAuthRateLimitConfig(): IpRateLimitConfig {
  return readIpRateLimit('OAUTH_RATE_LIMIT_MAX_REQUESTS', 'OAUTH_RATE_LIMIT_WINDOW_MS', DEFAULT_OAUTH_RATE_LIMIT);
}

/**
 * Query limit configuration interface
 */
export interface QueryLimitConfig {
  /** Default number of rows to return (default: 1000) */
  defaultLimit: number;
  /** Maximum number of rows allowed (default: 10000) */
  maxLimit: number;
}

/**
 * Read an integer environment variable. Unset or blank gives the fallback;
 * anything that is not a whole number is a configuration error.
 */
export function readIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }
  if (!/^-?\d+$/.test(raw)) {
    throw new Error(`${name} must be a whole number, got "${raw}"`);
  }
  return Number.parseInt(raw, 10);
}

/**
 * Read an integer environment variable that must fall within [min, max].
 *
 * @throws Error if the value is not a whole number or is out of range
 */
export function readIntEnvInRange(name: string, fallback: number, min: number, max: number): number {
  const value = readIntEnv(name, fallback);
  // The messages leave out the value, so config values never reach an error log
  if (value < min) {
    throw new Error(`${name} must be at least ${min}`);
  }
  if (value > max) {
    throw new Error(`${name} must be at most ${max}`);
  }
  return value;
}

/** Longest QUERY_TIMEOUT or profile queryTimeout, in seconds: one day. */
export const MAX_QUERY_TIMEOUT_SECONDS = 86_400;

/**
 * Seconds a statement may run before it is cancelled on the IBM i, from
 * QUERY_TIMEOUT. The default is 120, and 0 turns the limit off.
 *
 * @throws Error if the value is not a whole number from 0 to one day
 */
export function getQueryTimeoutSeconds(): number {
  return readIntEnvInRange('QUERY_TIMEOUT', 120, 0, MAX_QUERY_TIMEOUT_SECONDS);
}

/**
 * The statement time limit for a system in milliseconds: the profile's
 * queryTimeout, else QUERY_TIMEOUT. 0 means no limit.
 */
export function queryTimeoutMs(config: DB2iConfig): number {
  return (config.queryTimeout ?? getQueryTimeoutSeconds()) * 1000;
}

/**
 * Get query limit configuration from environment variables
 *
 * - QUERY_DEFAULT_LIMIT: Default rows to return (default: 1000)
 * - QUERY_MAX_LIMIT: Maximum rows allowed, caps user-provided limits (default: 10000)
 */
export function getQueryLimitConfig(): QueryLimitConfig {
  const defaultLimit = readIntEnv('QUERY_DEFAULT_LIMIT', 1000);
  const maxLimit = readIntEnv('QUERY_MAX_LIMIT', 10000);

  return {
    defaultLimit: Math.max(1, defaultLimit),
    maxLimit: Math.max(1, maxLimit),
  };
}

/**
 * Apply query limit constraints.
 * Returns the effective limit, capped to maxLimit.
 *
 * @param requestedLimit - The limit requested by the user (or undefined for default)
 * @param config - Query limit configuration
 * @returns The effective limit to use
 */
export function applyQueryLimit(
  requestedLimit: number | undefined,
  config: QueryLimitConfig = getQueryLimitConfig()
): number {
  const limit = requestedLimit ?? config.defaultLimit;
  return Math.min(Math.max(1, limit), config.maxLimit);
}

// ============================================================================
// Tool Selection and Response Format
// ============================================================================

/**
 * Names of all tools the server can register
 */
export const TOOL_NAMES = [
  'execute_query',
  // Registered only when EXPORT_ENABLED is set as well
  'export_query',
  'list_schemas',
  'list_tables',
  'search_tables',
  'search_columns',
  'describe_table',
  'list_views',
  'list_indexes',
  'get_table_constraints',
  'list_routines',
  'describe_routine',
  'validate_query',
  'get_object_ddl',
  'get_related_objects',
  'get_journal_info',
  'index_advice',
  'profile_table',
  'get_business_context',
  'search_ibmi_services',
] as const;

/**
 * A YAML-defined tool that tool selection can name directly or by toolset.
 */
export interface CustomToolSelector {
  name: string;
  toolset?: string;
}

/**
 * Parse a comma-separated list of tool names and toolset:<name> selectors.
 * Throws if any entry is not a known tool or toolset, so typos fail loudly at startup.
 */
function parseToolList(
  value: string | undefined,
  envVar: string,
  names: ReadonlySet<string>,
  toolsets: ReadonlySet<string>,
): string[] | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }

  const entries = value
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name.length > 0);

  const unknown = entries.filter((entry) => {
    if (entry.startsWith('toolset:')) {
      return !toolsets.has(entry.slice('toolset:'.length));
    }
    return !names.has(entry);
  });
  if (unknown.length > 0) {
    const valid = [...names].join(', ');
    const toolsetHint = toolsets.size > 0
      ? `. Toolsets: ${[...toolsets].sort().map((toolset) => `toolset:${toolset}`).join(', ')}`
      : '';
    throw new Error(
      `Unknown tool name(s) in ${envVar}: ${unknown.join(', ')}. Valid tools: ${valid}${toolsetHint}`
    );
  }

  return entries;
}

function selectorMatches(selector: string, name: string, toolset: string | undefined): boolean {
  if (selector.startsWith('toolset:')) {
    return toolset?.toLowerCase() === selector.slice('toolset:'.length);
  }
  return selector === name.toLowerCase();
}

/**
 * Get the list of tools to register.
 *
 * Environment variables:
 * - MCP_TOOLS_ENABLED: Comma-separated allowlist. If set, only these tools are registered.
 * - MCP_TOOLS_DISABLED: Comma-separated denylist, applied after the allowlist.
 *
 * Entries may be a built-in name, a custom tool name, or toolset:<name>.
 * A toolset selector matches custom tools only.
 *
 * @param customTools - YAML tools loaded for this process. Omit when none are loaded.
 * @returns Enabled tool names. Built-ins stay in registration order, then custom tools in load order.
 * @throws Error if either variable contains an unknown tool name or toolset
 */
export function getEnabledTools(customTools: readonly CustomToolSelector[] = []): string[] {
  const names = new Set<string>(TOOL_NAMES);
  const toolsets = new Set<string>();
  for (const tool of customTools) {
    names.add(tool.name.toLowerCase());
    if (tool.toolset) {
      toolsets.add(tool.toolset.toLowerCase());
    }
  }

  const allowlist = parseToolList(process.env.MCP_TOOLS_ENABLED, 'MCP_TOOLS_ENABLED', names, toolsets);
  const denylist = parseToolList(process.env.MCP_TOOLS_DISABLED, 'MCP_TOOLS_DISABLED', names, toolsets) ?? [];

  const enabled = (name: string, toolset: string | undefined): boolean => {
    const allowed = !allowlist || allowlist.some((entry) => selectorMatches(entry, name, toolset));
    const denied = denylist.some((entry) => selectorMatches(entry, name, toolset));
    return allowed && !denied;
  };

  const builtins = TOOL_NAMES.filter((name) => enabled(name, undefined));
  const custom = customTools
    .filter((tool) => enabled(tool.name, tool.toolset))
    .map((tool) => tool.name);

  return [...builtins, ...custom];
}

/**
 * Text content format for tool responses
 * - 'json': Compact JSON (default)
 * - 'pretty': Indented JSON
 * - 'markdown': Row results as a markdown table, other results as compact JSON
 */
export type ResponseFormat = 'json' | 'pretty' | 'markdown';

/**
 * Get the configured response format from MCP_RESPONSE_FORMAT.
 * Defaults to 'json' if not set or invalid.
 */
export function getResponseFormat(): ResponseFormat {
  const format = process.env.MCP_RESPONSE_FORMAT?.trim().toLowerCase();
  if (format === 'pretty' || format === 'markdown') {
    return format;
  }
  return 'json';
}

/**
 * Libraries execute_query may reference.
 *
 * Environment variable:
 * - QUERY_ALLOWED_SCHEMAS: Comma-separated allowlist. Empty or unset disables the check.
 *
 * Read from the environment only, so an HTTP client cannot widen it by
 * choosing a different schema at /auth. Names are uppercased; IBM i folds
 * unquoted identifiers to uppercase.
 *
 * @returns Allowed schema names, or undefined when the check is off
 */
export function getAllowedSchemas(): string[] | undefined {
  const value = process.env.QUERY_ALLOWED_SCHEMAS;
  if (value === undefined || value.trim() === '') {
    return undefined;
  }

  return normalizeSchemaList(value.split(','));
}

/**
 * Trim, uppercase, and deduplicate library names. Undefined when none remain.
 */
export function normalizeSchemaList(values: readonly string[]): string[] | undefined {
  const names = [
    ...new Set(values.map((name) => name.trim().toUpperCase()).filter((name) => name.length > 0)),
  ];
  return names.length > 0 ? names : undefined;
}

/**
 * Whether execute_query asks IBM i to parse the statement before running it.
 *
 * Environment variable:
 * - QUERY_PARSE_CHECK: `false` or `0` turns the check off. Anything else, including unset, leaves it on.
 */
export function isQueryParseCheckEnabled(): boolean {
  const value = process.env.QUERY_PARSE_CHECK?.trim().toLowerCase();
  return value !== 'false' && value !== '0';
}

const BUILD_ID = /^[A-Za-z0-9._+-]{1,64}$/;

/**
 * Build identifier written to every audit line, such as the git commit the image
 * was built from. Undefined when unset.
 *
 * Environment variable:
 * - MCP_BUILD_ID: 1 to 64 letters, digits and `._+-`
 */
export function getBuildId(): string | undefined {
  const value = process.env.MCP_BUILD_ID?.trim();
  if (!value) {
    return undefined;
  }
  if (!BUILD_ID.test(value)) {
    // The message leaves out the value, so config values never reach an error log
    throw new Error('MCP_BUILD_ID must be 1 to 64 letters, digits and . _ + -');
  }
  return value;
}

/** Default for QUERY_MAX_LENGTH, in characters. */
export const DEFAULT_QUERY_MAX_LENGTH = 32_768;

/**
 * Longest SQL statement the security validator accepts.
 *
 * Environment variable:
 * - QUERY_MAX_LENGTH: characters, default 32768, from 1 to 2097152 (the CLOB(2M) that PARSE_STATEMENT takes)
 */
export function getQueryMaxLength(): number {
  return readIntEnvInRange('QUERY_MAX_LENGTH', DEFAULT_QUERY_MAX_LENGTH, 1, 2_097_152);
}

/**
 * Whether YAML tool files are re-read when they change.
 *
 * Environment variable:
 * - MCP_CUSTOM_TOOLS_WATCH: `true` or `1` turns watching on. Anything else, including unset, leaves it off.
 */
export function isCustomToolsWatchEnabled(): boolean {
  const value = process.env.MCP_CUSTOM_TOOLS_WATCH?.trim().toLowerCase();
  return value === 'true' || value === '1';
}

/**
 * Whether every tool takes an optional `context` argument: the model's one-sentence
 * reason for the call. The server strips it before the tool runs and writes it to the
 * audit log as `intent`. Off by default, because the text comes from the user's prompt.
 *
 * Environment variable:
 * - MCP_TOOL_INTENT: `true` or `1` turns it on. Anything else, including unset, leaves it off.
 */
export function isToolIntentEnabled(): boolean {
  const value = process.env.MCP_TOOL_INTENT?.trim().toLowerCase();
  return value === 'true' || value === '1';
}

/**
 * MCP_UI_ENABLED: offer the result view (ui://db2i/result), a grid and chart
 * that hosts with MCP Apps support show next to row results, and the
 * execute_query `chart` argument. On unless set to false or 0.
 */
export function isUiEnabled(): boolean {
  const value = process.env.MCP_UI_ENABLED?.trim().toLowerCase();
  return value !== 'false' && value !== '0';
}

/**
 * Watching with no files is a startup error. A blank MCP_CUSTOM_TOOLS would
 * otherwise look like a successful watch of nothing.
 */
export function assertCustomToolsWatch(): void {
  if (!isCustomToolsWatchEnabled()) {
    return;
  }
  const raw = process.env.MCP_CUSTOM_TOOLS;
  if (raw === undefined || raw.trim() === '') {
    throw new Error(
      'MCP_CUSTOM_TOOLS_WATCH is set but MCP_CUSTOM_TOOLS is empty. There is nothing to watch.'
    );
  }
}

export type AuditSqlMode = 'hash' | 'full';

export interface AuditConfig {
  /** `stderr` writes the line directly. A path is opened for append at startup. */
  target: 'stderr' | { path: string };
  sql: AuditSqlMode;
  /** When true, bound parameter values are written. Otherwise only the count is. */
  params: boolean;
}

/**
 * Query audit log. Unset MCP_AUDIT_LOG means no audit log.
 *
 * - MCP_AUDIT_LOG: `stderr`, or a file path to append.
 * - MCP_AUDIT_SQL: `hash` (default) or `full`. Anything else stops startup.
 * - MCP_AUDIT_PARAMS: `true` includes bound values. Anything else records only the count.
 */
export function getAuditConfig(): AuditConfig | undefined {
  const sql = auditSqlMode();

  const target = process.env.MCP_AUDIT_LOG?.trim();
  if (!target) {
    return undefined;
  }

  return {
    target: target === 'stderr' ? 'stderr' : { path: target },
    sql,
    params: process.env.MCP_AUDIT_PARAMS?.trim().toLowerCase() === 'true',
  };
}

export interface ExportConfig {
  /** Directory export files are written to. */
  dir: string;
  maxRows: number;
  /** Largest export file in bytes. */
  maxBytes: number;
  /** Seconds an export may take, the open and every fetch together. 0 means no limit. */
  timeoutSeconds: number;
  /** Minutes a finished export can be downloaded. */
  ttlMinutes: number;
  /** Downloads a link allows before it stops working. HEAD requests do not count. */
  maxDownloads: number;
  /** Exports running at the same time. Each holds a connection or job. */
  maxConcurrent: number;
  /** Bytes all export files in the directory may take together. */
  dirMaxBytes: number;
  /** MCP_PUBLIC_URL, the origin download links use in HTTP mode. */
  publicUrl?: string;
}

/** 100 MB. */
const DEFAULT_EXPORT_MAX_BYTES = 100 * 1024 * 1024;
/** 1 GB. */
const DEFAULT_EXPORT_DIR_MAX_BYTES = 1024 * 1024 * 1024;

/**
 * Query exports (export_query). Off unless EXPORT_ENABLED is true and
 * EXPORT_DIR is set.
 *
 * - EXPORT_ENABLED: `true` or `1` turns exports on.
 * - EXPORT_DIR: directory for export files, created with mode 0700.
 * - EXPORT_MAX_ROWS: rows per export (default 100000).
 * - EXPORT_MAX_BYTES: bytes per export file (default 100 MB).
 * - EXPORT_TIMEOUT: seconds per export (default QUERY_TIMEOUT, 0 for none).
 * - EXPORT_TTL_MINUTES: minutes a file can be downloaded (default 15).
 * - EXPORT_MAX_DOWNLOADS: downloads per link before it stops working (default 3).
 * - EXPORT_MAX_CONCURRENT: exports at the same time (default 2).
 * - EXPORT_DIR_MAX_BYTES: bytes all export files may take (default 1 GB).
 *
 * @returns The settings, or undefined when exports are off
 * @throws Error when exports are on and a setting is invalid
 */
export function getExportConfig(): ExportConfig | undefined {
  const enabled = process.env.EXPORT_ENABLED?.trim().toLowerCase();
  if (enabled !== 'true' && enabled !== '1') {
    return undefined;
  }
  const dir = process.env.EXPORT_DIR?.trim();
  if (!dir) {
    throw new Error('EXPORT_DIR is required when EXPORT_ENABLED is set');
  }
  return {
    dir,
    maxRows: readIntEnvInRange('EXPORT_MAX_ROWS', 100_000, 1, 10_000_000),
    maxBytes: readIntEnvInRange('EXPORT_MAX_BYTES', DEFAULT_EXPORT_MAX_BYTES, 1024, Number.MAX_SAFE_INTEGER),
    timeoutSeconds: readIntEnvInRange(
      'EXPORT_TIMEOUT',
      getQueryTimeoutSeconds(),
      0,
      MAX_QUERY_TIMEOUT_SECONDS
    ),
    ttlMinutes: readIntEnvInRange('EXPORT_TTL_MINUTES', 15, 1, 1440),
    maxDownloads: readIntEnvInRange('EXPORT_MAX_DOWNLOADS', 3, 1, 100),
    maxConcurrent: readIntEnvInRange('EXPORT_MAX_CONCURRENT', 2, 1, 100),
    dirMaxBytes: readIntEnvInRange('EXPORT_DIR_MAX_BYTES', DEFAULT_EXPORT_DIR_MAX_BYTES, 1024, Number.MAX_SAFE_INTEGER),
    publicUrl: readPublicUrl(),
  };
}

export interface TaskConfig {
  /** Seconds a tool call may take before it becomes a task. */
  afterSeconds: number;
  /** Minutes a result can be fetched after the call's own time limit. */
  ttlMinutes: number;
  /** Tasks one user may have running. */
  maxPerUser: number;
  /** Tasks running at the same time, all users together. */
  maxConcurrent: number;
  /** Bytes the results kept for polling may take together. */
  maxResultBytes: number;
}

/** 64 MB. */
const DEFAULT_TASK_MAX_RESULT_BYTES = 64 * 1024 * 1024;

/**
 * MCP Tasks for long tool calls. Experimental, and off unless MCP_TASKS_ENABLED is true.
 *
 * - MCP_TASKS_ENABLED: `true` or `1` turns tasks on.
 * - TASK_AFTER_SECONDS: seconds before a call becomes a task (default 20).
 * - TASK_TTL_MINUTES: minutes a result is kept after the call's time limit (default 15).
 * - TASK_MAX_PER_USER: running tasks per user (default 3).
 * - TASK_MAX_CONCURRENT: running tasks in all (default 10).
 * - TASK_MAX_RESULT_BYTES: bytes all kept results may take (default 64 MB).
 *
 * @returns The settings, or undefined when tasks are off
 * @throws Error when tasks are on and a setting is invalid
 */
export function getTaskConfig(): TaskConfig | undefined {
  const enabled = process.env.MCP_TASKS_ENABLED?.trim().toLowerCase();
  if (enabled !== 'true' && enabled !== '1') {
    return undefined;
  }
  return {
    afterSeconds: readIntEnvInRange('TASK_AFTER_SECONDS', 20, 1, 3600),
    ttlMinutes: readIntEnvInRange('TASK_TTL_MINUTES', 15, 1, 1440),
    maxPerUser: readIntEnvInRange('TASK_MAX_PER_USER', 3, 1, 1000),
    maxConcurrent: readIntEnvInRange('TASK_MAX_CONCURRENT', 10, 1, 1000),
    maxResultBytes: readIntEnvInRange('TASK_MAX_RESULT_BYTES', DEFAULT_TASK_MAX_RESULT_BYTES, 1024, Number.MAX_SAFE_INTEGER),
  };
}

function auditSqlMode(): AuditSqlMode {
  const sqlRaw = process.env.MCP_AUDIT_SQL?.trim().toLowerCase() || 'hash';
  if (sqlRaw === 'hash' || sqlRaw === 'full') {
    return sqlRaw;
  }
  throw new Error(`MCP_AUDIT_SQL must be "hash" or "full", got "${process.env.MCP_AUDIT_SQL}".`);
}

// ============================================================================
// HTTP Transport Configuration
// ============================================================================

/**
 * Transport mode options
 */
export type TransportMode = 'stdio' | 'http' | 'both';

/**
 * Session mode options for HTTP transport
 */
export type SessionMode = 'stateful' | 'stateless';

/**
 * Authentication mode options for HTTP transport
 * - 'required': Full /auth flow with per-user DB credentials (most secure, default)
 * - 'token': Pre-shared static token via MCP_AUTH_TOKEN, uses env DB credentials
 * - 'none': No authentication required, uses env DB credentials (trusted networks only)
 */
export type AuthMode = 'required' | 'token' | 'none';

/**
 * TLS configuration for HTTP transport
 */
export interface TlsConfig {
  /** Whether TLS is enabled */
  enabled: boolean;
  /** Path to TLS certificate file */
  certPath?: string;
  /** Path to TLS private key file */
  keyPath?: string;
}

/**
 * HTTP transport configuration
 */
export interface HttpConfig {
  /** Transport mode: stdio, http, or both (default: stdio) */
  transport: TransportMode;
  /** HTTP server port (default: 3000) */
  port: number;
  /** HTTP server bind address (default: 127.0.0.1) */
  host: string;
  /** Session mode: stateful (deprecated) or stateless (default) */
  sessionMode: SessionMode;
  /** Authentication mode: required, token, or none (default: required) */
  authMode: AuthMode;
  /** Static token for 'token' auth mode */
  staticToken?: string;
  /** TLS configuration */
  tls: TlsConfig;
  /** Token expiry time in seconds (default: 3600) */
  tokenExpiry: number;
  /** Maximum concurrent sessions (default: 100) */
  maxSessions: number;
  /** Seconds an HTTP session's pools may sit unused before their connections close. 0 = never. */
  poolIdleTimeout: number;
  /** CORS allowed origins (comma-separated, '*' for all, empty for none) */
  corsOrigins: string[];
  /** Host header names that may reach this server. Always includes loopback. */
  allowedHosts: string[];
  /** Permit MCP_AUTH_MODE=none when the bind address is not loopback. */
  allowUnauthenticatedHttp: boolean;
  /**
   * Hosts /auth may connect to. Null means neither MCP_AUTH_ALLOWED_DB_HOSTS
   * nor DB2I_HOSTNAME is set, so any host is accepted.
   */
  authAllowedDbHosts: string[] | null;
  /** Login attempt limit for POST /auth and the OAuth sign-in form */
  authRateLimit: IpRateLimitConfig;
  /** Request limit across the /oauth/* endpoints. The defaults, unread, when MCP_OAUTH_ENABLED is off. */
  oauthRateLimit: IpRateLimitConfig;
  /** Built-in OAuth authorization server. Null when MCP_OAUTH_ENABLED is off. */
  oauth: OAuthConfig | null;
  /**
   * Express 'trust proxy' setting from MCP_TRUST_PROXY: false (default), true,
   * a hop count, or a comma-separated list of proxy addresses or subnets.
   */
  trustProxy: boolean | number | string;
}

/**
 * Built-in OAuth 2.1 authorization server for remote MCP clients.
 */
export interface OAuthConfig {
  /** External base URL (origin only). Issuer of the authorization server. */
  publicUrl: string;
  /** Protected resource identifier: `${publicUrl}/mcp`. */
  resource: string;
  /** Redirect URIs clients may register: exact URLs, or prefixes ending in `*`. */
  redirectUris: string[];
  /** Key that signs client IDs and login requests. */
  secret: Buffer;
  /** True when MCP_OAUTH_SECRET is unset and the key is random for this process. */
  ephemeralSecret: boolean;
  /** Refresh token lifetime in seconds. 0 turns refresh tokens off. */
  refreshExpiry: number;
  /** Encrypted file that keeps refresh grants across restarts. Unset keeps them in memory only. */
  stateFile?: string;
  /** Company branding of the sign-in page. Empty keeps the default look. */
  branding: SignInBranding;
  /** Sign-in page text in each available language. */
  text: SignInText;
}

/**
 * Callbacks of the Claude web and desktop connectors, and of Cursor. Cursor
 * returns through its own URL scheme, so the code only reaches the Cursor app
 * on the user's machine, like a loopback redirect.
 */
export const DEFAULT_OAUTH_REDIRECT_URIS = [
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
  'cursor://anysphere.cursor-mcp/oauth/callback',
];

/** Variables of the sign-in page. Its files are read again only when one of these changes. */
const SIGN_IN_PAGE_VARIABLES = [
  'MCP_OAUTH_BRAND_NAME',
  'MCP_OAUTH_LOGO',
  'MCP_OAUTH_TITLE',
  'MCP_OAUTH_SYSTEM_LABEL',
  'MCP_OAUTH_ACCENT',
  'MCP_OAUTH_ACCENT_DARK',
  'MCP_OAUTH_FONT_FAMILY',
  'MCP_OAUTH_FONT_FILE',
  'MCP_OAUTH_LANGUAGE',
  'MCP_OAUTH_STRINGS',
];

/** Random signing key used when MCP_OAUTH_SECRET is unset. Stable for the process. */
let ephemeralOAuthSecret: Buffer | undefined;

/** Last parsed OAuth settings, reused while the variables they come from are unchanged. */
let oauthConfigCache: { key: string; config: OAuthConfig | null } | undefined;

/**
 * Read the OAuth authorization server settings.
 *
 * - MCP_OAUTH_ENABLED: true or 1 turns it on. Requires MCP_AUTH_MODE=required.
 * - MCP_PUBLIC_URL: external origin, https unless loopback. Required.
 * - MCP_OAUTH_REDIRECT_URIS: comma-separated redirect URIs or `prefix*` entries.
 * - MCP_OAUTH_SECRET: signing key, at least 32 characters.
 * - MCP_OAUTH_REFRESH_EXPIRY: refresh token lifetime in seconds (default: 7 days).
 * - MCP_OAUTH_STATE_FILE: encrypted file for refresh grants. Requires MCP_OAUTH_SECRET.
 * - Sign-in page branding and language: see signInBranding.ts and signInStrings.ts.
 *
 * @param authMode - The configured MCP_AUTH_MODE
 * @returns The settings, or null when OAuth is off
 * @throws Error when OAuth is on and a setting is missing or invalid
 */
export function getOAuthConfig(authMode: AuthMode): OAuthConfig | null {
  // getHttpConfig() runs on every authenticated request, so skip the parsing when nothing changed
  const key = JSON.stringify([
    authMode,
    process.env.MCP_OAUTH_ENABLED,
    process.env.MCP_PUBLIC_URL,
    process.env.MCP_OAUTH_REDIRECT_URIS,
    process.env.MCP_OAUTH_SECRET,
    process.env.MCP_OAUTH_REFRESH_EXPIRY,
    process.env.MCP_OAUTH_STATE_FILE,
    ...SIGN_IN_PAGE_VARIABLES.map((name) => process.env[name]),
  ]);
  if (oauthConfigCache?.key !== key) {
    oauthConfigCache = { key, config: parseOAuthConfig(authMode) };
  }
  return oauthConfigCache.config;
}

/**
 * MCP_PUBLIC_URL, the server's external origin: https unless loopback, with no
 * path, query or credentials. Read only by the features that need it (OAuth
 * and export download links), so an unused value never stops startup.
 *
 * @returns The origin, or undefined when the variable is unset
 * @throws Error when the value is set but not a valid origin
 */
export function readPublicUrl(): string | undefined {
  const rawUrl = process.env.MCP_PUBLIC_URL?.trim();
  if (!rawUrl) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('MCP_PUBLIC_URL is not a valid URL');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopbackHost(url.hostname))) {
    throw new Error('MCP_PUBLIC_URL must use https, except for a loopback address');
  }
  if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash || url.username || url.password) {
    throw new Error('MCP_PUBLIC_URL must be an origin only, without a path, query or credentials');
  }
  return url.origin;
}

function parseOAuthConfig(authMode: AuthMode): OAuthConfig | null {
  const enabled = process.env.MCP_OAUTH_ENABLED?.trim().toLowerCase();
  if (enabled !== 'true' && enabled !== '1') {
    return null;
  }

  if (authMode !== 'required') {
    throw new Error('MCP_OAUTH_ENABLED requires MCP_AUTH_MODE=required');
  }

  const publicUrl = readPublicUrl();
  if (!publicUrl) {
    throw new Error('MCP_PUBLIC_URL is required when MCP_OAUTH_ENABLED is set, for example https://mcp.example.com');
  }

  const redirectUris = (process.env.MCP_OAUTH_REDIRECT_URIS ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  // Errors name the entry by position, so the configured value never reaches a log line
  redirectUris.forEach((entry, index) => {
    try {
      new URL(entry.endsWith('*') ? entry.slice(0, -1) : entry);
    } catch {
      throw new Error(`MCP_OAUTH_REDIRECT_URIS entry ${index + 1} is not a valid URL`);
    }
    // Without a slash, https://app.example.com* would also match https://app.example.com.evil.net
    if (entry.endsWith('*') && !entry.endsWith('/*')) {
      throw new Error(`MCP_OAUTH_REDIRECT_URIS entry ${index + 1}: a prefix must end with "/*"`);
    }
  });

  const rawSecret = process.env.MCP_OAUTH_SECRET?.trim();
  if (rawSecret && rawSecret.length < 32) {
    throw new Error('MCP_OAUTH_SECRET must be at least 32 characters. Generate with: openssl rand -hex 32');
  }
  if (!rawSecret) {
    ephemeralOAuthSecret ??= crypto.randomBytes(32);
  }

  const refreshExpiry = readIntEnv('MCP_OAUTH_REFRESH_EXPIRY', 7 * 24 * 3600);
  if (refreshExpiry < 0) {
    throw new Error('MCP_OAUTH_REFRESH_EXPIRY must be 0 or more seconds');
  }

  const stateFile = process.env.MCP_OAUTH_STATE_FILE?.trim() || undefined;
  if (stateFile && !rawSecret) {
    // A random key could never read the file again after a restart
    throw new Error('MCP_OAUTH_STATE_FILE requires MCP_OAUTH_SECRET. Generate with: openssl rand -hex 32');
  }

  const branding = readSignInBranding();
  const text = readSignInText({
    ...(branding.title ? { heading: branding.title } : {}),
    ...(branding.systemLabel ? { systemLabel: branding.systemLabel } : {}),
  });

  return {
    publicUrl,
    resource: `${publicUrl}/mcp`,
    redirectUris: redirectUris.length > 0 ? redirectUris : DEFAULT_OAUTH_REDIRECT_URIS,
    secret: rawSecret ? Buffer.from(rawSecret, 'utf8') : (ephemeralOAuthSecret as Buffer),
    ephemeralSecret: !rawSecret,
    refreshExpiry,
    ...(stateFile ? { stateFile: resolve(stateFile) } : {}),
    branding,
    text,
  };
}

/**
 * Parse CORS origins from environment variable
 * Returns array of allowed origins, or ['*'] for all
 */
function getCorsOrigins(): string[] {
  const origins = process.env.MCP_CORS_ORIGINS;
  if (!origins || origins.trim() === '') {
    return [];
  }
  return origins.split(',').map(o => o.trim()).filter(o => o.length > 0);
}

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '::1'];

/**
 * Hostname from a Host header or an allowlist entry.
 * Strips a port, IPv6 brackets, and a trailing root dot, and lowercases the result.
 * Rejects userinfo, paths, and queries.
 */
export function hostnameOf(hostHeader: string): string | undefined {
  const raw = hostHeader.trim();
  if (
    !raw ||
    raw.includes('@') ||
    raw.includes('/') ||
    raw.includes('?') ||
    raw.includes('\\') ||
    raw.includes('#') ||
    /\s/.test(raw)
  ) {
    return undefined;
  }

  let host = raw;
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    if (end <= 1) return undefined;
    const rest = host.slice(end + 1);
    if (rest !== '' && !/^:\d+$/.test(rest)) return undefined;
    host = host.slice(1, end);
  } else {
    const colonCount = host.split(':').length - 1;
    if (colonCount === 1) {
      if (!/:\d+$/.test(host)) return undefined;
      host = host.replace(/:\d+$/, '');
    } else if (colonCount > 1) {
      return undefined;
    }
  }

  host = host.replace(/\.$/, '').toLowerCase();
  return host.length > 0 ? host : undefined;
}

/**
 * True for localhost, 127.0.0.1, and ::1. 0.0.0.0 is not loopback.
 */
export function isLoopbackHost(host: string): boolean {
  const normalized = hostnameOf(host);
  return normalized !== undefined && LOOPBACK_HOSTS.includes(normalized);
}

/**
 * Host names accepted on incoming requests.
 * Loopback is always included. The bind address is included unless it is
 * 0.0.0.0 or ::. MCP_ALLOWED_HOSTS adds more names.
 */
function getAllowedHosts(bindHost: string, publicUrl?: string): string[] {
  const configured = (process.env.MCP_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((entry) => hostnameOf(entry))
    .filter((entry): entry is string => Boolean(entry));

  const allowed = new Set<string>(LOOPBACK_HOSTS);
  const bind = hostnameOf(bindHost);
  if (bind && bind !== '0.0.0.0' && bind !== '::') {
    allowed.add(bind);
  }
  for (const host of configured) {
    allowed.add(host);
  }
  if (publicUrl) {
    allowed.add(new URL(publicUrl).hostname.replace(/^\[|\]$/g, '').toLowerCase());
  }
  return [...allowed];
}

/**
 * Hosts the /auth endpoint may open a database connection to.
 * An explicit MCP_AUTH_ALLOWED_DB_HOSTS list wins. Otherwise DB2I_HOSTNAME
 * is the only allowed host. Null when neither is set.
 */
export function getAuthAllowedDbHosts(): string[] | null {
  const explicit = process.env.MCP_AUTH_ALLOWED_DB_HOSTS;
  if (explicit !== undefined && explicit.trim() !== '') {
    const hosts = [
      ...new Set(
        explicit
          .split(',')
          .map(normalizeDbHost)
          .filter((host) => host.length > 0)
      ),
    ];
    return hosts.length > 0 ? hosts : null;
  }

  const dbHost = normalizeDbHost(process.env.DB2I_HOSTNAME ?? '');
  return dbHost ? [dbHost] : null;
}

/** Lowercase a host name and drop a trailing dot, for comparing hosts. */
export function normalizeDbHost(host: string): string {
  return host.trim().replace(/\.$/, '').toLowerCase();
}

/**
 * Parse MCP_TRUST_PROXY into Express's 'trust proxy' value.
 * Unset, false or 0 trusts no proxy. A number is a hop count. Any other value
 * is passed through as a comma-separated list of addresses or subnets.
 */
function getTrustProxy(): boolean | number | string {
  const raw = process.env.MCP_TRUST_PROXY?.trim();
  if (!raw || raw.toLowerCase() === 'false') {
    return false;
  }
  if (raw.toLowerCase() === 'true') {
    return true;
  }
  if (/^\d+$/.test(raw)) {
    const hops = Number(raw);
    return hops === 0 ? false : hops;
  }
  return raw;
}

function allowUnauthenticatedHttp(): boolean {
  const value = process.env.MCP_ALLOW_UNAUTHENTICATED_HTTP?.toLowerCase();
  return value === 'true' || value === '1';
}

/**
 * Get the configured transport mode
 * Defaults to 'stdio' for backwards compatibility
 */
export function getTransportMode(): TransportMode {
  const mode = process.env.MCP_TRANSPORT?.toLowerCase();
  if (mode === 'http' || mode === 'both') {
    return mode;
  }
  return 'stdio';
}

/**
 * Get the configured session mode.
 * Defaults to 'stateless'. `stateful` is deprecated: protocol sessions were
 * removed in MCP 2026-07-28, and database pools are already keyed by auth token.
 */
export function getSessionMode(): SessionMode {
  const mode = process.env.MCP_SESSION_MODE?.toLowerCase();
  if (mode === 'stateful') {
    return 'stateful';
  }
  return 'stateless';
}

/**
 * Get the configured authentication mode for HTTP transport
 * Defaults to 'required' for security
 * 
 * Environment variables:
 * - MCP_AUTH_MODE: 'required' | 'token' | 'none' (default: 'required')
 * - MCP_AUTH_TOKEN: Static token for 'token' mode (required if mode='token')
 */
function getAuthMode(): AuthMode {
  const mode = process.env.MCP_AUTH_MODE?.toLowerCase();
  if (mode === 'none' || mode === 'token') {
    return mode;
  }
  return 'required';
}

/**
 * Get the static auth token for 'token' mode
 */
function getStaticToken(): string | undefined {
  return process.env.MCP_AUTH_TOKEN;
}

/**
 * Get TLS configuration from environment variables
 */
function getTlsConfig(): TlsConfig {
  const enabled = process.env.MCP_TLS_ENABLED?.toLowerCase();
  const isEnabled = enabled === 'true' || enabled === '1';

  if (!isEnabled) {
    return { enabled: false };
  }

  const certPath = process.env.MCP_TLS_CERT_PATH;
  const keyPath = process.env.MCP_TLS_KEY_PATH;

  if (!certPath || !keyPath) {
    throw new Error(
      'MCP_TLS_CERT_PATH and MCP_TLS_KEY_PATH are required when MCP_TLS_ENABLED=true'
    );
  }

  if (!existsSync(certPath)) {
    throw new Error(`TLS certificate file not found: ${certPath}`);
  }

  if (!existsSync(keyPath)) {
    throw new Error(`TLS key file not found: ${keyPath}`);
  }

  return {
    enabled: true,
    certPath,
    keyPath,
  };
}

/**
 * Load HTTP transport configuration from environment variables
 */
export function getHttpConfig(): HttpConfig {
  const authMode = getAuthMode();
  const staticToken = getStaticToken();

  // Validate token mode has a token configured
  if (authMode === 'token' && !staticToken) {
    throw new Error(
      'MCP_AUTH_TOKEN is required when MCP_AUTH_MODE=token. Generate with: openssl rand -hex 32'
    );
  }

  const host = process.env.MCP_HTTP_HOST || '127.0.0.1';
  const oauth = getOAuthConfig(authMode);

  return {
    transport: getTransportMode(),
    port: readIntEnv('MCP_HTTP_PORT', 3000),
    host,
    sessionMode: getSessionMode(),
    authMode,
    staticToken,
    tls: getTlsConfig(),
    tokenExpiry: readIntEnv('MCP_TOKEN_EXPIRY', 3600),
    maxSessions: readIntEnv('MCP_MAX_SESSIONS', 100),
    poolIdleTimeout: readIntEnvInRange('MCP_POOL_IDLE_TIMEOUT', 600, 0, 86_400),
    corsOrigins: getCorsOrigins(),
    // Export download links point at MCP_PUBLIC_URL too, so its host must pass the Host check
    allowedHosts: getAllowedHosts(host, oauth?.publicUrl ?? getExportConfig()?.publicUrl),
    allowUnauthenticatedHttp: allowUnauthenticatedHttp(),
    authAllowedDbHosts: getAuthAllowedDbHosts(),
    authRateLimit: getAuthRateLimitConfig(),
    // Read only with OAuth on, so an unused variable cannot stop startup
    oauthRateLimit: oauth ? getOAuthRateLimitConfig() : DEFAULT_OAUTH_RATE_LIMIT,
    oauth,
    trustProxy: getTrustProxy(),
  };
}

/**
 * Check if HTTP transport is enabled
 */
export function isHttpEnabled(): boolean {
  const mode = getTransportMode();
  return mode === 'http' || mode === 'both';
}

/**
 * Check if stdio transport is enabled
 */
export function isStdioEnabled(): boolean {
  const mode = getTransportMode();
  return mode === 'stdio' || mode === 'both';
}

/**
 * Load partial Db2i config from optional parameters with env fallbacks.
 * Used by HTTP auth to build session-specific configs.
 * 
 * @param overrides - Optional overrides for config values
 * @returns Partial config with env fallbacks applied
 */
export function loadPartialConfig(overrides: {
  hostname?: string;
  port?: number;
  username?: string;
  password?: string;
  database?: string;
  schema?: string;
}): DB2iConfig {
  const hostname = overrides.hostname ?? process.env.DB2I_HOSTNAME;
  const port = overrides.port ?? readIntEnv('DB2I_PORT', 446);
  const username = overrides.username ?? getSecret('DB2I_USERNAME', 'DB2I_USERNAME_FILE');
  const password = overrides.password ?? getSecret('DB2I_PASSWORD', 'DB2I_PASSWORD_FILE');
  const database = overrides.database ?? process.env.DB2I_DATABASE ?? '*LOCAL';
  const schema = overrides.schema ?? process.env.DB2I_SCHEMA ?? '';

  if (!hostname) {
    throw new Error(
      'Host is required: provide in request or set DB2I_HOSTNAME environment variable'
    );
  }

  if (!validateHostname(hostname)) {
    throw new Error(
      `Invalid hostname format: "${hostname}". Must be a valid hostname or IPv4 address.`
    );
  }

  if (!username) {
    throw new Error('Username is required');
  }

  if (!password) {
    throw new Error('Password is required');
  }

  return {
    hostname,
    port,
    username,
    password,
    database,
    schema,
    driver: getDbDriver(),
    jdbcOptions: parseJdbcOptions(process.env.DB2I_JDBC_OPTIONS),
    odbcOptions: parseJdbcOptions(process.env.DB2I_ODBC_OPTIONS),
    mapepireOptions: parseJdbcOptions(process.env.DB2I_MAPEPIRE_OPTIONS),
  };
}
