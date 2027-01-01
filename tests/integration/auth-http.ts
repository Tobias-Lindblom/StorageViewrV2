import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { request as upstreamRequest } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

const local = '127.0.0.1';
export const authAppName = 'storageviewr-auth-fixture';
export type AppConfig = { project: string; uri: string; database: string; secret: string };

async function localPort() {
  const listener = createServer().listen(0, local);
  await once(listener, 'listening');
  const address = listener.address();
  await new Promise<void>((resolve) => listener.close(() => resolve()));
  if (!address || typeof address === 'string') throw new Error('Testservern fick ingen lokal port.');
  return address.port;
}

export async function startApp(config: AppConfig, settings: { port?: number; origin?: string; expiredJwt?: boolean } = {}) {
  const port = settings.port ?? await localPort();
  const internalOrigin = `http://${local}:${port}`;
  const origin = settings.origin ?? internalOrigin;
  const child = spawn(process.execPath, [join('node_modules', 'next', 'dist', 'bin', 'next'), 'start', config.project,
    '--hostname', local, '--port', String(port)], {
    env: {
      ...process.env,
      MONGODB_URI: `${config.uri}&appName=${authAppName}`,
      MONGODB_DB: config.database,
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: config.secret,
      STORAGEVIEWR_DEMO: '1',
      STORAGEVIEWR_AUTH_TEST_EXPIRED_JWT: settings.expiredJwt ? '1' : '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let logs = '';
  const capture = (chunk: Buffer) => { logs = (logs + chunk.toString()).slice(-32000); };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  const closed = once(child, 'close');
  void closed.catch(() => undefined);
  async function stop() {
    if (child.pid && child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
  try {
    await once(child, 'spawn');
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
      const response = await fetch(`${internalOrigin}/api/auth/csrf`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
      if (response?.ok) return { origin, port, stop, logs: () => logs };
      await pause(100);
    }
    throw new Error('Den isolerade Next.js-appen blev inte redo.');
  } catch (error) {
    await stop();
    throw error;
  }
}

export async function startHttpsApp(config: AppConfig, keyPath: string, certPath: string) {
  const upstreamPort = await localPort();
  const server = createHttpsServer({ key: await readFile(keyPath), cert: await readFile(certPath) }, (incoming, outgoing) => {
    const upstream = upstreamRequest({ hostname: local, port: upstreamPort, path: incoming.url,
      method: incoming.method, headers: incoming.headers }, (response) => {
      outgoing.writeHead(response.statusCode ?? 503, response.headers);
      response.pipe(outgoing);
    });
    upstream.on('error', () => { outgoing.writeHead(503).end(); });
    incoming.pipe(upstream);
  }).listen(0, local);
  await once(server, 'listening');
  const address = server.address();
  const closeProxy = async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  };
  try {
    if (!address || typeof address === 'string') throw new Error('TLS-testservern fick ingen lokal port.');
    const app = await startApp(config, { origin: `https://${local}:${address.port}`, port: upstreamPort });
    return { ...app, async stop() { try { await closeProxy(); } finally { await app.stop(); } } };
  } catch (error) {
    await closeProxy();
    throw error;
  }
}

export class AuthClient {
  readonly cookies: Map<string, string>;
  readonly origin: string;

  constructor(origin: string, initialCookies: Iterable<[string, string]> = []) {
    this.origin = origin;
    this.cookies = new Map(initialCookies);
  }

  async send(path: string, options: RequestInit = {}) {
    const headers = new Headers(options.headers);
    headers.set('cookie', Array.from(this.cookies, ([name, value]) => `${name}=${value}`).join('; '));
    const response = await fetch(`${this.origin}${path}`, { ...options, headers, redirect: 'manual', signal: AbortSignal.timeout(12000) });
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(';');
      const separator = pair.indexOf('=');
      const name = pair.slice(0, separator);
      const value = pair.slice(separator + 1);
      if (!value || /;\s*Max-Age=0(?:;|$)/iu.test(header)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }

  async csrf(): Promise<string> {
    const response = await this.send('/api/auth/csrf');
    const { csrfToken } = await response.json();
    if (!response.ok || typeof csrfToken !== 'string') throw new Error('Auth.js gav ingen CSRF-token.');
    return csrfToken;
  }

  async login(credentials: { login: string; password: string }, includeCsrf = true) {
    const body = new URLSearchParams({ login: credentials.login, password: credentials.password, json: 'true', callbackUrl: this.origin });
    if (includeCsrf) body.set('csrfToken', await this.csrf());
    return this.send('/api/auth/callback/local-fixture', { method: 'POST', body });
  }

  async loginWithPassword(fields: Record<string, unknown>, csrf: 'valid' | 'invalid' | 'missing' = 'valid') {
    const csrfToken = csrf === 'valid' ? await this.csrf() : csrf === 'invalid' ? 'invalid' : undefined;
    return this.send('/api/auth/callback/existing-account', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, json: 'true', callbackUrl: this.origin, csrfToken }),
    });
  }

  async logout(includeCsrf = true) {
    const body = new URLSearchParams({ json: 'true', callbackUrl: this.origin });
    if (includeCsrf) body.set('csrfToken', await this.csrf());
    return this.send('/api/auth/signout', { method: 'POST', body });
  }

  async updateSession(data: object) {
    return this.send('/api/auth/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csrfToken: await this.csrf(), data }),
    });
  }

  company(organizationId: string, action = 'member:read', extra = {}) {
    const search = new URLSearchParams({ organizationId, action, ...extra });
    return this.send(`/api/company?${search}`);
  }

  get hasSession() {
    return Array.from(this.cookies).some(([key]) => /^(?:__Secure-)?next-auth\.session-token(?:\.\d+)?$/u.test(key));
  }
}
