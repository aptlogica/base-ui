// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo, useState } from 'react';
import { Activity, ChevronDown, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useApiLogs, useApiUsage, useAppRules } from '../../../hooks/useDeveloper';
import type { ApiLogEntry, ApiLogFilter, AppAuthStatus } from '../../../types/developer';
import { Badge, Button, Card, CopyButton, Empty, ErrorNote, Loading, Screen, formatDateTime, inputClass, selectClass, type Tone } from './ui';

const RANGES = [
  { key: '1h', label: 'Last hour', ms: 3_600_000 },
  { key: '24h', label: 'Last 24 hours', ms: 86_400_000 },
  { key: '7d', label: 'Last 7 days', ms: 7 * 86_400_000 },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

type Outcome = '' | 'errors' | '403' | '5xx';

const statusTone = (s?: number): Tone => (!s ? 'gray' : s >= 500 ? 'red' : s >= 400 ? 'amber' : 'green');

// Developer › Logs & usage: requests to this base's public API, from the log service
const LogsScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const [range, setRange] = useState<RangeKey>('24h');
  const [outcome, setOutcome] = useState<Outcome>('');
  const [method, setMethod] = useState('');
  const [table, setTable] = useState('');
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  // The window is fixed when the filters change, so "Load more" pages stay in the same window
  const [now, setNow] = useState(() => Date.now());
  const { data: rules } = useAppRules(baseId);

  const filter = useMemo((): ApiLogFilter => {
    const ms = RANGES.find((r) => r.key === range)!.ms;
    return {
      start: new Date(now - ms).toISOString(),
      end: new Date(now).toISOString(),
      level: outcome === 'errors' ? 'error' : undefined,
      status: outcome === '403' ? '403' : outcome === '5xx' ? '500' : undefined,
      method: method || undefined,
      table: table || undefined,
      search: applied || undefined,
      limit: 50,
    };
  }, [range, outcome, method, table, applied, now]);

  const logs = useApiLogs(baseId, filter);
  const entries = logs.data?.pages.flatMap((p) => p.entries) ?? [];

  return (
    <Screen
      wide
      title="Logs & usage"
      intro={`Requests to ${status.api.base_path ?? 'the API'} from your apps and servers. New requests show up after a few seconds.`}
    >
      <UsageCard baseId={baseId} />

      <Card className="p-0! overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <select aria-label="Time range" className={`${selectClass} w-40!`} value={range} onChange={(e) => setRange(e.target.value as RangeKey)}>
            {RANGES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
          <select aria-label="Outcome" className={`${selectClass} w-40!`} value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
            <option value="">All requests</option>
            <option value="403">Denied (403)</option>
            <option value="5xx">Server errors (500)</option>
            <option value="errors">Error level</option>
          </select>
          <select aria-label="Method" className={`${selectClass} w-28!`} value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="">Any method</option>
            {['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <select aria-label="Table" className={`${selectClass} w-44!`} value={table} onChange={(e) => setTable(e.target.value)}>
            <option value="">Any table</option>
            {(rules?.tables ?? []).map((t) => (
              <option key={t.id} value={t.title}>
                {t.title}
              </option>
            ))}
          </select>
          <form
            className="relative flex-1 min-w-[180px]"
            onSubmit={(e) => {
              e.preventDefault();
              setApplied(search.trim());
              setNow(Date.now());
            }}
          >
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input aria-label="Search logs" className={`${inputClass} pl-9`} placeholder="Search, e.g. a request ID — press Enter" value={search} onChange={(e) => setSearch(e.target.value)} />
          </form>
          <Button icon={<RefreshCw className={`w-4 h-4 ${logs.isFetching ? 'animate-spin' : ''}`} />} onClick={() => setNow(Date.now())}>
            Refresh
          </Button>
        </div>

        {logs.error && (
          <div className="p-3">
            <ErrorNote error={logs.error} onRetry={() => void logs.refetch()} />
          </div>
        )}
        {logs.isLoading ? (
          <Loading />
        ) : entries.length === 0 ? (
          <div className="p-6">
            <Empty icon={<Activity className="w-5 h-5" />} title="No requests in this window">
              Try a longer time range, or call the API with one of your keys.
            </Empty>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="w-6" />
                <th className="px-3 py-2 font-semibold">Time</th>
                <th className="px-3 py-2 font-semibold">Request</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 font-semibold text-right">Duration</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e, i) => {
                const id = e.fields.request_id || `${e.timestamp}-${i}`;
                const isOpen = open === id;
                return (
                  <React.Fragment key={id}>
                    <tr className="border-t cursor-pointer hover:bg-gray-50" onClick={() => setOpen(isOpen ? null : id)}>
                      <td className="pl-3 text-gray-400">{isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}</td>
                      <td className="px-3 py-2 text-secondary whitespace-nowrap">{formatDateTime(e.timestamp)}</td>
                      <td className="px-3 py-2 min-w-0">
                        <span className="font-mono text-xs">
                          <b className="text-gray-700">{e.fields.method}</b> <span className="text-gray-800 break-all">{e.fields.path ?? e.message}</span>
                        </span>
                        {e.fields.error_message && <div className="text-xs text-red-700 truncate max-w-[520px]">{e.fields.error_message}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={statusTone(e.fields.status)}>{e.fields.status ?? e.level}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right text-secondary whitespace-nowrap">{e.fields.duration_ms != null ? `${e.fields.duration_ms} ms` : '—'}</td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-gray-50/60">
                        <td />
                        <td colSpan={4} className="px-3 pb-4">
                          <LogDetail entry={e} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
        {logs.hasNextPage && (
          <div className="border-t p-3 text-center">
            <Button busy={logs.isFetchingNextPage} onClick={() => void logs.fetchNextPage()}>
              Load more
            </Button>
          </div>
        )}
      </Card>
    </Screen>
  );
};

const LogDetail: React.FC<{ entry: ApiLogEntry }> = ({ entry }) => {
  const f = entry.fields;
  const rows: [string, React.ReactNode][] = [
    ['Request ID', f.request_id ? (
      <span className="inline-flex items-center gap-1 font-mono text-xs">
        {f.request_id} <CopyButton text={f.request_id} label="Copy request ID" />
      </span>
    ) : '—'],
    ['Route', <span className="font-mono text-xs">{f.api ?? '—'}</span>],
    ['Table', f.table ?? '—'],
    ['Error code', f.error_code ? <span className="font-mono text-xs">{f.error_code}</span> : '—'],
  ];
  if (f.record_count != null) rows.push(['Records returned', f.record_count]);
  return (
    <div className="flex flex-col gap-3 pt-2">
      <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-secondary">{k}</dt>
            <dd className="text-primary">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      {(f.friendly || f.suggestion) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-sm text-amber-900">
          {f.friendly && <p>{f.friendly}</p>}
          {f.suggestion && <p className="mt-1 font-medium">{f.suggestion}</p>}
        </div>
      )}
      {f.request && <JsonBlock title="Request body" value={f.request} />}
      {f.response && <JsonBlock title="Response body" value={f.response} />}
    </div>
  );
};

const JsonBlock: React.FC<{ title: string; value: unknown }> = ({ title, value }) => (
  <div>
    <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">{title}</div>
    <pre className="max-h-64 overflow-auto rounded-xl bg-gray-900 p-3 text-xs text-gray-100">{JSON.stringify(value, null, 2)}</pre>
  </div>
);

// Last 7 days: totals as stat tiles, requests per day as bars (one series: no legend); the tooltip and the
// table view carry the 403s and errors of each day
const UsageCard: React.FC<{ baseId: string }> = ({ baseId }) => {
  const { data, isLoading, error } = useApiUsage(baseId, 7);
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const totals = (data ?? []).reduce((a, d) => ({ requests: a.requests + d.requests, denied: a.denied + d.denied, failed: a.failed + d.failed }), {
    requests: 0,
    denied: 0,
    failed: 0,
  });
  const max = Math.max(1, ...(data ?? []).map((d) => d.requests));
  const day = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });

  return (
    <Card
      title="Requests per day, last 7 days"
      actions={
        <button type="button" className="text-sm font-medium text-green-700 hover:underline" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
      }
    >
      {error ? (
        <ErrorNote error={error} />
      ) : isLoading || !data ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3 mb-5">
            <Stat label="Requests" value={totals.requests} />
            <Stat label="Denied (403)" value={totals.denied} hint={totals.requests ? `${Math.round((totals.denied / totals.requests) * 100)}% of requests` : undefined} />
            <Stat label="Errors" value={totals.failed} />
          </div>
          {asTable ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="py-1.5 font-semibold">Day</th>
                  <th className="py-1.5 font-semibold text-right">Requests</th>
                  <th className="py-1.5 font-semibold text-right">Denied (403)</th>
                  <th className="py-1.5 font-semibold text-right">Errors</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.day.toISOString()} className="border-t">
                    <td className="py-1.5">{day(d.day)}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.requests.toLocaleString()}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.denied.toLocaleString()}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.failed.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="relative">
              <div className="flex items-end gap-[2px] h-36 border-b border-gray-200" onMouseLeave={() => setHover(null)}>
                {data.map((d, i) => (
                  <div
                    key={d.day.toISOString()}
                    className="flex-1 h-full flex items-end justify-center cursor-default"
                    onMouseEnter={() => setHover(i)}
                    aria-label={`${day(d.day)}: ${d.requests} requests, ${d.denied} denied, ${d.failed} errors`}
                  >
                    <div
                      className={`w-full max-w-[36px] rounded-t-[4px] transition-colors ${hover === i ? 'bg-green-700' : 'bg-green-600'}`}
                      style={{ height: `${d.requests ? Math.max(2, (d.requests / max) * 100) : 0}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-[2px] mt-1">
                {data.map((d) => (
                  <div key={d.day.toISOString()} className="flex-1 text-center text-xs text-secondary">
                    {day(d.day)}
                  </div>
                ))}
              </div>
              {hover !== null && (
                <div
                  className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-lg border bg-card px-3 py-2 text-xs shadow-lg whitespace-nowrap"
                  style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
                >
                  <div className="font-semibold text-primary mb-0.5">{day(data[hover].day)}</div>
                  <div className="text-primary tabular-nums">{data[hover].requests.toLocaleString()} requests</div>
                  <div className="text-secondary tabular-nums">{data[hover].denied.toLocaleString()} denied (403)</div>
                  <div className="text-secondary tabular-nums">{data[hover].failed.toLocaleString()} errors</div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
};

const Stat: React.FC<{ label: string; value: number; hint?: string }> = ({ label, value, hint }) => (
  <div className="rounded-xl border px-4 py-3">
    <div className="text-xs text-secondary">{label}</div>
    <div className="text-2xl font-semibold text-primary tabular-nums">{value.toLocaleString()}</div>
    {hint && <div className="text-xs text-secondary">{hint}</div>}
  </div>
);

export default LogsScreen;
