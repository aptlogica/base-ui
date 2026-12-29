// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useMemo, useState } from 'react';
import { Activity, ChevronDown, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useBaseTables } from '../../../hooks/useApi';
import { useApiLogs, useApiUsage, useAppRules } from '../../../hooks/useDeveloper';
import type { ApiLogEntry, ApiLogFilter, TableRef } from '../../../types/developer';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  Empty,
  ErrorNote,
  Loading,
  Screen,
  bleedTableClass,
  formatDateTime,
  inputClass,
  linkClass,
  selectClass,
  tableClass,
  type Tone,
} from './ui';

const RANGES = [
  { key: '1h', label: 'Last hour', ms: 3_600_000 },
  { key: '24h', label: 'Last 24 hours', ms: 86_400_000 },
  { key: '7d', label: 'Last 7 days', ms: 7 * 86_400_000 },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

type Outcome = '' | 'errors' | '403' | '5xx';

const statusTone = (s?: number): Tone => (!s ? 'gray' : s >= 500 ? 'red' : s >= 400 ? 'amber' : 'green');

// Developer › Logs & usage: requests to this base's public API, from the log service
const LogsScreen: React.FC<{ baseId: string; basePath?: string; viewOnly?: boolean }> = ({ baseId, basePath, viewOnly = false }) => {
  const [range, setRange] = useState<RangeKey>('24h');
  const [outcome, setOutcome] = useState<Outcome>('');
  const [method, setMethod] = useState('');
  const [table, setTable] = useState('');
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  // The window is fixed when the filters change, so "Load more" pages stay in the same window
  const [now, setNow] = useState(() => Date.now());
  // The access rules are for owners and co-owners; a maintainer's table filter lists the base's tables instead
  const { data: rules } = useAppRules(viewOnly ? '' : baseId);
  const { data: baseTables } = useBaseTables(viewOnly ? baseId : '') as { data?: { data?: TableRef[] } };
  const tables: TableRef[] = (viewOnly ? baseTables?.data : rules?.tables) ?? [];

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
      title="Logs & usage"
      intro={`Requests to ${basePath ?? 'the API'} from your apps and servers. New requests show up after a few seconds.`}
    >
      <UsageCard baseId={baseId} />

      <Card className="p-0! overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-6 py-4">
          <select aria-label="Time range" className={`${selectClass} w-[150px]!`} value={range} onChange={(e) => setRange(e.target.value as RangeKey)}>
            {RANGES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
          <select aria-label="Outcome" className={`${selectClass} w-[150px]!`} value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
            <option value="">All requests</option>
            <option value="403">Denied (403)</option>
            <option value="5xx">Server errors (500)</option>
            <option value="errors">Error level</option>
          </select>
          <select aria-label="Method" className={`${selectClass} w-[125px]!`} value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="">Any method</option>
            {['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <select aria-label="Table" className={`${selectClass} w-[130px]!`} value={table} onChange={(e) => setTable(e.target.value)}>
            <option value="">Any table</option>
            {tables.map((t) => (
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
          <div className="px-6 pb-4">
            <ErrorNote error={logs.error} onRetry={() => void logs.refetch()} />
          </div>
        )}
        {logs.isLoading ? (
          <Loading />
        ) : entries.length === 0 ? (
          <div className="px-6 pb-6">
            <Empty icon={<Activity className="w-5 h-5" />} title="No requests in this window">
              Try a longer time range, or call the API with one of your keys.
            </Empty>
          </div>
        ) : (
          <table className={bleedTableClass}>
            <thead>
              <tr>
                <th className="w-13" />
                <th>Time</th>
                <th>Request</th>
                <th>Status</th>
                <th className="text-right">Duration</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e, i) => {
                const id = e.fields.request_id || `${e.timestamp}-${i}`;
                const isOpen = open === id;
                return (
                  <React.Fragment key={id}>
                    <tr className="cursor-pointer hover:bg-gray-50" onClick={() => setOpen(isOpen ? null : id)}>
                      <td className="text-gray-500">{isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}</td>
                      <td className="text-secondary whitespace-nowrap">{formatDateTime(e.timestamp)}</td>
                      <td className="min-w-0">
                        <span className="font-mono text-xs">
                          <b className="text-gray-700">{e.fields.method}</b> <span className="text-gray-800 break-all">{e.fields.path ?? e.message}</span>
                        </span>
                        {e.fields.error_message && <div className="text-xs text-red-700 truncate max-w-[520px]">{e.fields.error_message}</div>}
                      </td>
                      <td>
                        <Badge tone={statusTone(e.fields.status)}>{e.fields.status ?? e.level}</Badge>
                      </td>
                      <td className="text-right text-secondary whitespace-nowrap">{e.fields.duration_ms != null ? `${e.fields.duration_ms} ms` : '—'}</td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-gray-50">
                        <td className="border-t-0!" />
                        <td colSpan={4} className="border-t-0! pt-1! pb-5!">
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
          <div className="border-t px-6 py-3 text-center">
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
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[7rem_1fr] items-center gap-x-4 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-secondary">{k}</dt>
            <dd className="text-primary">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      {f.refusal && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          <p className="font-medium">Why it was refused</p>
          <p className="mt-1">{f.refusal}</p>
          <p className="mt-1 text-xs">Only you see this. The app got a general message.</p>
        </div>
      )}
      {(f.friendly || f.suggestion) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          {f.friendly && <p>{f.friendly}</p>}
          {f.suggestion && <p className={`font-medium ${f.friendly ? 'mt-1' : ''}`}>{f.suggestion}</p>}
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
        <button type="button" className={linkClass} onClick={() => setAsTable((v) => !v)}>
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
          <div className="grid grid-cols-3 gap-4 mb-7">
            <Stat label="Requests" value={totals.requests} />
            <Stat label="Denied (403)" value={totals.denied} hint={totals.requests ? `${Math.round((totals.denied / totals.requests) * 100)}% of requests` : undefined} />
            <Stat label="Errors" value={totals.failed} />
          </div>
          {asTable ? (
            <table className={tableClass}>
              <thead>
                <tr>
                  <th>Day</th>
                  <th className="text-right">Requests</th>
                  <th className="text-right">Denied (403)</th>
                  <th className="text-right">Errors</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.day.toISOString()}>
                    <td>{day(d.day)}</td>
                    <td className="text-right tabular-nums">{d.requests.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{d.denied.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{d.failed.toLocaleString()}</td>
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
                      className={`w-full max-w-14 rounded-t-md transition-colors ${hover === i ? 'bg-brand-700' : 'bg-brand-600'}`}
                      style={{ height: `${d.requests ? Math.max(2, (d.requests / max) * 100) : 0}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-[2px] mt-1.5">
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
  <div className="rounded-xl border px-5 py-4">
    <div className="text-xs text-secondary">{label}</div>
    <div className="text-2xl font-semibold text-primary tabular-nums">{value.toLocaleString()}</div>
    {hint && <div className="mt-0.5 text-xs text-secondary">{hint}</div>}
  </div>
);

export default LogsScreen;
