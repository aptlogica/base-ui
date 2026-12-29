import ts from 'typescript';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUIDE_CODE, fillCode } from '../screens/userGuideCode';
import { GUIDE_TOPICS } from '../screens/userGuideContent';
import { ERROR_CODES } from '../../../components/platform/docs/apiDocsContent';
import { guideMarkdown } from '../guideMarkdown';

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

  it('names only error codes that exist', () => {
    // Codes of the reference, plus the names the sample code and settings use
    const known = new Set(ERROR_CODES.map((e) => e.code));
    for (const t of GUIDE_TOPICS.filter((x) => x.stepByStep)) {
      const failures = t.settings?.find((s) => s.title === 'When it fails')?.table.rows ?? [];
      for (const [problem] of failures) for (const code of problem.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? []) expect(known, `${t.key}: ${code}`).toContain(code);
    }
  });

  it('makes a file without a real address or key', () => {
    const file = guideMarkdown();
    for (const t of GUIDE_TOPICS) expect(file).toContain(`\n## ${t.title}\n`);
    expect(file).toContain('https://your-serenibase-server/api/v1/bs_…');
    expect(file).not.toMatch(/__|undefined/);
    expect((file.match(/^```/gm) ?? []).length % 2).toBe(0);
  });

  it('fills in the address and never holds a real secret key', () => {
    for (const s of samples) {
      expect(fillCode(s.text, BASE, 'pk_live_test')).not.toContain('__');
      expect(s.text).not.toMatch(/sk_live_\w/);
    }
  });
});

describe('serenibase.js', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  const tokens = (n: number) => ({ access_token: `access${n}`, refresh_token: `refresh${n}` });
  const loggedIn = () => sessionStorage.setItem('refresh_token', 'refresh1');
  const stored = () => [localStorage, sessionStorage].flatMap((s) => Array.from({ length: s.length }, (_, i) => s.getItem(s.key(i)!))).join();

  it('gets a new access token after a reload, once for requests that start together', async () => {
    loggedIn();
    const fetch = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      if (url.endsWith('/auth/refresh')) return json(200, { data: tokens(2) });
      return init.headers.Authorization === 'Bearer access2' ? json(200, { data: [1], meta: {} }) : refused(401, 'invalid_token');
    });
    const { api } = load(helper('frontend', 'serenibase.js'), { fetch });
    const answers = await Promise.all([api('/tables'), api('/tables')]);
    expect(answers.map((a) => a.data)).toEqual([[1], [1]]);
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(sessionStorage.getItem('refresh_token')).toBe('refresh2');
    expect(stored()).toBe('refresh2');
  });

  it('renews an expired access token and repeats the request', async () => {
    let expired = false;
    const fetch = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      if (url.endsWith('/auth/login')) return json(200, { data: tokens(1) });
      if (url.endsWith('/auth/refresh')) return json(200, { data: tokens(2) });
      return expired && init.headers.Authorization === 'Bearer access1' ? refused(401, 'invalid_token') : json(200, { data: init.headers.Authorization });
    });
    const { api, login } = load(helper('frontend', 'serenibase.js'), { fetch });
    await login('a@example.com', 'secret');
    expired = true;
    const answers = await Promise.all([api('/tables'), api('/tables')]);
    expect(answers.map((a) => a.data)).toEqual(['Bearer access2', 'Bearer access2']);
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it('continues as a visitor when the login has ended', async () => {
    loggedIn();
    const fetch = vi.fn(async (url: string, _init: unknown) => (url.endsWith('/auth/refresh') ? refused(401, 'session_revoked') : json(200, { data: 'public' })));
    const { api, isLoggedIn } = load(helper('frontend', 'serenibase.js'), { fetch });
    expect((await api('/tables')).data).toBe('public');
    expect(isLoggedIn()).toBe(false);
    expect(auth(fetch.mock.calls[1])).toBeUndefined();
  });

  it('keeps the login, and never acts as a visitor, while the server is busy', async () => {
    loggedIn();
    const fetch = vi.fn(async (_url: string) => refused(503, 'unavailable'));
    const { api, isLoggedIn } = load(helper('frontend', 'serenibase.js'), { fetch });
    await expect(api('/tables')).rejects.toMatchObject({ status: 503, code: 'unavailable', requestId: 'req_1' });
    expect(isLoggedIn()).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('waits after a 429, but not for long', async () => {
    const limited = (after: string) => json(429, { error: { code: 'rate_limited', message: 'Slow down' } }, { 'Retry-After': after });
    const answers = [limited('2'), json(200, { data: 1 }), limited('60')];
    const fetch = vi.fn(async () => answers.shift()!);
    const waits: number[] = [];
    const setTimeout = (done: () => void, ms: number) => { waits.push(ms); done(); };
    const { api } = load(helper('frontend', 'serenibase.js'), { fetch, setTimeout });
    expect((await api('/tables')).data).toBe(1);
    await expect(api('/tables')).rejects.toMatchObject({ code: 'rate_limited' });
    expect(waits).toEqual([2000]);
  });

  it('gives a clear error when the answer is a web page', async () => {
    const answers = [new Response('<h1>Bad gateway</h1>', { status: 502 }), new Response('<h1>Hello</h1>', { status: 200 })];
    const { api } = load(helper('frontend', 'serenibase.js'), { fetch: vi.fn(async () => answers.shift()!) });
    await expect(api('/tables')).rejects.toMatchObject({ status: 502, code: 'unknown' });
    await expect(api('/tables')).rejects.toThrow('not JSON');
  });

  it('logs in without an old token, changes the password, and sends files as they are', async () => {
    let n = 0;
    const fetch = vi.fn(async (..._: unknown[]) => json(200, { data: tokens(++n) }));
    const { api, login, logout, changePassword, isLoggedIn } = load(helper('frontend', 'serenibase.js'), { fetch });
    await login('a@example.com', 'secret');
    expect(auth(fetch.mock.calls[0])).toBeUndefined();
    const file = new Blob(['x'], { type: 'image/png' });
    await api('/storage/avatars/me.png', { method: 'PUT', body: file });
    expect(fetch.mock.calls[1][1]).toMatchObject({ body: file });
    expect((fetch.mock.calls[1][1] as { headers: object }).headers).toEqual({ 'X-Api-Key': 'pk_live_test', Authorization: 'Bearer access1' });
    await changePassword('secret', 'better');
    expect(sessionStorage.getItem('refresh_token')).toBe('refresh3');
    await logout();
    expect((fetch.mock.calls[3][1] as { body: string }).body).toContain('refresh3');
    expect(isLoggedIn()).toBe(false);
    expect(stored()).toBe('');
  });
});

describe('watch, the sample that checks for changes', () => {
  it('reports each change once', async () => {
    vi.useFakeTimers();
    const row = (id: string, at: string) => ({ id, updated_at: at });
    let rows = [row('a', '2026-01-01T00:00:01Z')];
    const api = vi.fn(async (path: string) => {
      const query = new URLSearchParams(path.split('?')[1]);
      if (query.get('sort') === '-updated_at') return { data: rows.slice(-1), meta: {} };
      return { data: rows.filter((r) => r.updated_at >= query.get('filter[updated_at][gte]')!), meta: { has_more: false } };
    });
    const code = GUIDE_CODE.lists.find((c) => c.title === 'Check for changes')!.samples[0].text.replace(/^import .*$/m, '');
    const { watch } = load(code, { api });
    const seen: string[] = [];
    const stop = watch('Orders', (changed: { id: string }[]) => seen.push(...changed.map((r) => r.id)));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(seen).toEqual([]);
    rows = [...rows, row('b', '2026-01-01T00:00:01Z'), row('c', '2026-01-01T00:00:05Z')];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(seen).toEqual(['b', 'c']);
    stop();
    rows = [...rows, row('d', '2026-01-01T00:00:09Z')];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(seen).toEqual(['b', 'c']);
    vi.useRealTimers();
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
