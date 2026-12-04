/**
 * config/config.ts
 * ----------------
 * The ONE place that reads environment variables.
 *
 * Every other file imports `config` from here instead of reading
 * process.env directly. If a variable is missing, we fail fast with a
 * clear message instead of sending requests to "undefined".
 */
import path from 'path';
import dotenv from 'dotenv';

// Load <project-root>/.env into process.env (quiet = no console banner).
dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

/** Read a required environment variable or stop with a helpful error. */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(
      `Missing environment variable "${name}". ` +
        'Copy .env.example to .env and fill in your ServiceNow details.'
    );
  }
  return value.trim();
}

export const config = {
  /** e.g. https://dev12345.service-now.com (trailing slash removed) */
  baseUrl: requireEnv('SN_BASE_URL').replace(/\/+$/, ''),
  username: requireEnv('SN_USERNAME'),
  password: requireEnv('SN_PASSWORD'),
};

/** Value for the HTTP "Authorization" header (Basic Authentication). */
export function basicAuthHeader(): string {
  const token = Buffer.from(`${config.username}:${config.password}`).toString('base64');
  return `Basic ${token}`;
}
