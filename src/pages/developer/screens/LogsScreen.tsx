// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Activity, RefreshCw } from 'lucide-react';
import { displayPath } from '../../../components/platform/apiLogs/apiLogsModel';
import { useBaseTables } from '../../../hooks/useApi';
import { useApiLogs, useApiUsage, useAppRules } from '../../../hooks/useDeveloper';
import type { ApiLogEntry, ApiLogFilter, TableRef } from '../../../types/developer';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  CopyButton,
  Details,
  Empty,
  ErrorNote,
  Loading,
  Note,
  Screen,
  bleedTableClass,
  capsClass,
  formatDateTime,
  inputClass,
  selectClass,
  tableCardClass,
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
  // With its place: one request can write more than one entry
  const entryId = (e: ApiLogEntry, i: number) => `${e.timestamp}-${e.fields.request_id ?? ''}-${i}`;
  const opened = entries.find((e, i) => entryId(e, i) === open);

  return (
    <Screen
      title="Logs & usage"
      intro={`Requests to ${basePath ?? 'the API'} from your apps and servers. New requests show up after a few seconds.`}
    >
      <UsageCard baseId={baseId} />

      <section className={tableCardClass}>
        <div className="flex flex-wrap gap-3 px-6 py-4">
          <select aria-label="Time range" className={`${selectClass} w-[138px]!`} value={range} onChange={(e) => setRange(e.target.value as RangeKey)}>
            {RANGES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
          <select aria-label="Outcome" className={`${selectClass} w-[156.5px]!`} value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
            <option value="">All requests</option>
            <option value="403">Denied (403)</option>
            <option value="5xx">Server errors (500)</option>
            <option value="errors">Error level</option>
          </select>
          <select aria-label="Method" className={`${selectClass} w-[119.5px]!`} value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="">Any method</option>
            {['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <select aria-label="Table" className={`${selectClass} w-[119.5px]!`} value={table} onChange={(e) => setTable(e.target.value)}>
            <option value="">Any table</option>
            {tables.map((t) => (
              <option key={t.id} value={t.title}>
                {t.title}
              </option>
            ))}
          </select>
          <form
            className="flex-[1_1_150px]"
            onSubmit={(e) => {
              e.preventDefault();
              setApplied(search.trim());
              setNow(Date.now());
            }}
          >
            <input aria-label="Search logs" className={inputClass} placeholder="Search, e.g. a request ID — press Enter" value={search} onChange={(e) => setSearch(e.target.value)} />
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
          <div className="overflow-x-auto">
            <table className={`${bleedTableClass} min-w-[480px]`}>
              <thead>
                <tr>
                  <th className="w-[18%]">Time</th>
                  <th className="w-[56%]">Request</th>
                  <th className="w-[12%]">Status</th>
                  <th className="w-[14%] text-right">Duration</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e, i) => {
                  const id = entryId(e, i);
                  const isOpen = open === id;
                  const toggle = () => setOpen(isOpen ? null : id);
                  return (
                    <tr key={id} className="cursor-pointer hover:bg-gray-50" onClick={toggle}>
                      <td className="whitespace-nowrap">
                        {/* The row is a bigger click target; this is its keyboard control */}
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-label={`${formatDateTime(e.timestamp)}, details of ${e.fields.method ?? ''} ${displayPath(e.fields.path)}`}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            toggle();
                          }}
                        >
                          {formatDateTime(e.timestamp)}
                        </button>
                      </td>
                      <td>
                        <code className="font-mono font-semibold">{e.fields.method}</code>{' '}
                        <code className="font-mono text-primary wrap-anywhere">{e.fields.path ? displayPath(e.fields.path) : e.message}</code>
                      </td>
                      <td>
                        <Badge tone={statusTone(e.fields.status)}>{e.fields.status ?? e.level}</Badge>
                      </td>
                      <td className="text-right whitespace-nowrap">{e.fields.duration_ms != null ? `${e.fields.duration_ms} ms` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {logs.hasNextPage && (
          <div className="border-t p-3 text-center">
            <Button busy={logs.isFetchingNextPage} onClick={() => void logs.fetchNextPage()}>
              Load more
            </Button>
          </div>
        )}
      </section>
      {opened && <OpenedRequest key={open} baseId={baseId} entry={opened} viewOnly={viewOnly} />}
    </Screen>
  );
};

/** The request opened in the table, in a card under it */
const OpenedRequest: React.FC<{ baseId: string; entry: ApiLogEntry; viewOnly: boolean }> = ({ baseId, entry, viewOnly }) => {
  const f = entry.fields;
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  // Under a long table the card can be out of view
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, []);
  const rows: [string, React.ReactNode][] = [
    ['Request ID', f.request_id ? (
      <>
        <code className="font-mono">{f.request_id}</code> <CopyButton text={f.request_id} label="Copy request ID" className="align-middle" />
      </>
    ) : '—'],
    ['Route', <code className="font-mono">{f.api ? `${f.method ?? ''} ${displayPath(f.api)}` : '—'}</code>],
    ['Table', f.table ?? '—'],
    ['Error code', f.error_code ? <code className="font-mono">{f.error_code}</code> : '—'],
  ];
  if (f.record_count != null) rows.push(['Records returned', f.record_count]);
  if (f.error_message && !f.refusal) rows.push(['Message', f.error_message]);
  return (
    <div ref={ref}>
      <Card
        title={
          <>
            Opened request: {f.method} {f.path ? displayPath(f.path) : entry.message} <Badge tone={statusTone(f.status)}>{f.status ?? entry.level}</Badge>
          </>
        }
      >
        <Details rows={rows} />
        {f.refusal && (
          <Note
            tone="red"
            action={
              !viewOnly &&
              f.table && <Button onClick={() => navigate(`/workspace/${workspaceId}/developer/rules?tab=rules&base=${baseId}`)}>Open the rule</Button>
            }
          >
            <b>Why it was refused.</b> {f.refusal} Only you see this. The app got a general message.
          </Note>
        )}
        {!f.refusal && (f.friendly || f.suggestion) && <Note>{[f.friendly, f.suggestion].filter(Boolean).join(' ')}</Note>}
        {!!f.request && <JsonBlock title="Request body" value={f.request} />}
        {!!f.response && <JsonBlock title="Response body" value={f.response} />}
      </Card>
    </div>
  );
};

const JsonBlock: React.FC<{ title: string; value: unknown }> = ({ title, value }) => (
  <>
    <h3 className={capsClass}>{title}</h3>
    <CodeBlock>{JSON.stringify(value, null, 2)}</CodeBlock>
  </>
);

const BAR_MAX_PX = 120;

// Last 7 days: totals as stat tiles, requests per day as bars with their number; the 403s and errors of a day are in
// its tooltip and in the text for screen readers
const UsageCard: React.FC<{ baseId: string }> = ({ baseId }) => {
  const { data, isLoading, error } = useApiUsage(baseId, 7);
  const totals = (data ?? []).reduce((a, d) => ({ requests: a.requests + d.requests, denied: a.denied + d.denied, failed: a.failed + d.failed }), {
    requests: 0,
    denied: 0,
    failed: 0,
  });
  const max = Math.max(1, ...(data ?? []).map((d) => d.requests));
  const day = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });

  return (
    <Card title="Requests per day, last 7 days">
      {error ? (
        <ErrorNote error={error} />
      ) : isLoading || !data ? (
        <Loading />
      ) : (
        <>
          <div className="flex flex-wrap gap-4">
            <Stat label="Requests" value={totals.requests} />
            <Stat label="Denied (403)" value={totals.denied} hint={totals.requests ? `${Math.round((totals.denied / totals.requests) * 100)}% of requests` : undefined} />
            <Stat label="Errors" value={totals.failed} />
          </div>
          <ul aria-label="Requests per day" className="flex items-end gap-2 h-[151px] border-b">
            {data.map((d) => (
              <li
                key={d.day.toISOString()}
                className="flex-1 flex flex-col items-center gap-1.5"
                title={`${d.requests.toLocaleString()} requests, ${d.denied.toLocaleString()} denied, ${d.failed.toLocaleString()} errors`}
                aria-label={`${day(d.day)}: ${d.requests} requests, ${d.denied} denied, ${d.failed} errors`}
              >
                <span className="text-sm text-secondary">{d.requests.toLocaleString()}</span>
                <div
                  className="w-full max-w-[42px] rounded-t-md bg-brand-700"
                  style={{ height: d.requests ? Math.max(2, Math.round((d.requests / max) * BAR_MAX_PX)) : 0 }}
                />
              </li>
            ))}
          </ul>
          <div aria-hidden className="flex gap-2">
            {data.map((d) => (
              <span key={d.day.toISOString()} className="flex-1 text-center text-xs text-secondary">
                {day(d.day)}
              </span>
            ))}
          </div>
        </>
      )}
    </Card>
  );
};

const Stat: React.FC<{ label: string; value: number; hint?: string }> = ({ label, value, hint }) => (
  <div className="flex-[1_1_120px] rounded-xl border px-5 py-4">
    <p className="text-xs text-gray-600">{label}</p>
    <div className="text-2xl font-semibold text-primary">{value.toLocaleString()}</div>
    {hint && <p className="text-xs text-gray-600">{hint}</p>}
  </div>
);

export default LogsScreen;
