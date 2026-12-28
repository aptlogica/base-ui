import ts from 'typescript';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUIDE_CODE, fillCode } from '../screens/userGuideCode';
import { GUIDE_TOPICS } from '../screens/userGuideContent';

const BASE = 'https://api.test/api/v1/bs_1';
const samples = Object.entries(GUIDE_CODE).flatMap(([topic, codes]) =>
  codes.flatMap((c) => c.samples.map((s) => ({ ...s, name: `${topic}: ${c.title} (${s.label})` }))),
);
const helper = (topic: string, label: string) => fillCode(GUIDE_CODE[topic][0].samples.find((s) => s.label === label)!.text, BASE, 'pk_live_test');

// Runs a helper file and returns what it exports
const load = (code: string, globals: Record<string, unknown>) => {
  const names = [...code.matchAll(/^export (?:const|async function\*?|function) (\w+)/gm)].map((m) => m[1]);
  const body = `${code.replace(/^export /gm, '')}\nreturn { ${names.join(', ')} }`;
  return new Function(...Object.keys(globals), body)(...Object.values(globals));
};
const json = (status: number, body: unknown, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const refused = (status: number, code: string) => json(status, { data: null, error: { code, message: code }, meta: { request_id: 'req_1' } });
const auth = (call: unknown[]) => (call[1] as { headers: Record<string, string> }).headers.Authorization;

describe('user guide code', () => {
  it('belongs to a topic', () => {
    const keys = GUIDE_TOPICS.map((t) => t.key);
    for (const key of Object.keys(GUIDE_CODE)) expect(keys).toContain(key);
  });

  it.each(samples.filter((s) => s.language === 'js'))('is valid JavaScript: $name', ({ text }) => {
    const { diagnostics } = ts.transpileModule(fillCode(text), {
      fileName: 'sample.jsx',
      reportDiagnostics: true,
      compilerOptions: { allowJs: true, jsx: ts.JsxEmit.React, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
    });
    expect(diagnostics?.map((d) => d.messageText)).toEqual([]);
  });

  it('fills in the address and never holds a real secret key', () => {
    for (const s of samples) {
      expect(fillCode(s.text, BASE, 'pk_live_test')).not.toContain('__');
      expect(s.text).not.toMatch(/sk_live_\w/);
    }
  });
});

describe('serenibase.js', () => {
  beforeEach(() => localStorage.clear());
  const tokens = (n: number) => ({ access_token: `access${n}`, refresh_token: `refresh${n}` });

  it('renews the login once for requests that fail together', async () => {
    localStorage.setItem('session', JSON.stringify(tokens(1)));
    const fetch = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      if (url.endsWith('/auth/refresh')) return json(200, { data: tokens(2) });
      return init.headers.Authorization === 'Bearer access2' ? json(200, { data: [1], meta: {} }) : refused(401, 'invalid_token');
    });
    const { api } = load(helper('frontend', 'serenibase.js'), { fetch });
    const answers = await Promise.all([api('/tables'), api('/tables')]);
    expect(answers.map((a) => a.data)).toEqual([[1], [1]]);
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('session')!)).toEqual(tokens(2));
  });

  it('logs out when the login has ended, but not when the server is down', async () => {
    for (const [status, stays] of [[401, false], [503, true]] as const) {
      localStorage.setItem('session', JSON.stringify(tokens(1)));
      const fetch = vi.fn(async (url: string) => (url.endsWith('/auth/refresh') ? refused(status, 'x') : refused(401, 'invalid_token')));
      const { api, isLoggedIn } = load(helper('frontend', 'serenibase.js'), { fetch });
      await expect(api('/tables')).rejects.toMatchObject({ status: 401, code: 'invalid_token', requestId: 'req_1' });
      expect(isLoggedIn()).toBe(stays);
    }
  });

  it('logs in without an old token, and sends files as they are', async () => {
    const fetch = vi.fn(async (..._: unknown[]) => json(200, { data: tokens(1) }));
    const { api, login, logout, isLoggedIn } = load(helper('frontend', 'serenibase.js'), { fetch });
    await login('a@example.com', 'secret');
    expect(auth(fetch.mock.calls[0])).toBeUndefined();
    const file = new Blob(['x'], { type: 'image/png' });
    await api('/storage/avatars/me.png', { method: 'PUT', body: file });
    expect(fetch.mock.calls[1][1]).toMatchObject({ body: file });
    expect((fetch.mock.calls[1][1] as { headers: object }).headers).toEqual({ 'X-Api-Key': 'pk_live_test', Authorization: 'Bearer access1' });
    await logout();
    expect(isLoggedIn()).toBe(false);
  });
});

describe('serenibase-server.js', () => {
  it('waits after a 429 and reads every page', async () => {
    const answers = [
      refused(429, 'rate_limited'),
      json(200, { data: [1, 2], meta: { next_cursor: 'c1' } }),
      json(200, { data: [3], meta: { next_cursor: null } }),
    ];
    const fetch = vi.fn(async (_url: string, _init: unknown) => answers.shift()!);
    const waits: number[] = [];
    const setTimeout = (done: () => void, ms: number) => { waits.push(ms); done(); };
    const { allRecords } = load(helper('backend', 'Node.js'), { fetch, setTimeout, process: { env: { SERENIBASE_SECRET_KEY: 'sk' } } });
    const seen: number[] = [];
    for await (const r of allRecords('Sales Team')) seen.push(r);
    expect(seen).toEqual([1, 2, 3]);
    expect(waits).toEqual([1000]);
    expect(fetch.mock.calls[2][0]).toBe(`${BASE}/tables/Sales%20Team/records?limit=200&cursor=c1`);
  });
});
