// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Info, Loader2, RefreshCw } from 'lucide-react';
import { apiErrorMessage } from '../../utils/apiErrors';
import { useBaseApi } from './useBaseApi';
import { useBaseApiLogCount, useBaseApiLogs } from './useBaseApiLogs';
import {
  DEFAULT_LOG_FILTERS,
  LEVEL_OPTIONS,
  LOG_RETENTION_DAYS,
  METHOD_OPTIONS,
  STATUS_OPTIONS,
  TIME_OPTIONS,
  describeEntry,
  displayPath,
  entryKey,
  formatLogTime,
  levelInfo,
  responseJson,
  statusTone,
  toLogFilters,
  type LogFilterState,
} from './apiLogs/apiLogsModel';
import type { BaseApiLogEntry } from '../../service/clientService';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  Columns,
  CopyButton,
  Details,
  ErrorNote,
  Field,
  Note,
  Screen,
  bleedTableClass,
  inputClass,
  selectClass,
  tableCardClass,
} from '../../pages/developer/screens/ui';

interface DeveloperLogsProps {
  baseId: string | null;
}

const SEARCH_DELAY_MS = 400;

// Every detail of the opened request, and the response the API sent
const OpenedEntry: React.FC<Readonly<{ entry: BaseApiLogEntry; scrollTo: boolean }>> = ({ entry, scrollTo }) => {
  const f = entry.fields ?? {};
  const json = responseJson(entry);
  const code = (text: string | undefined) => (text ? <code className="font-mono">{text}</code> : '—');
  // Under a long table the card can be out of view
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollTo) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [scrollTo]);

  const rows: [string, React.ReactNode][] = [
    ['Request ID', f.request_id ? (
      <>
        {code(f.request_id)}
        <CopyButton text={f.request_id} label="Copy request ID" className="align-middle" />
      </>
    ) : '—'],
    ['Path', code(displayPath(f.path))],
    ['Table', f.table || '—'],
    ['Duration', f.duration_ms === undefined ? '—' : `${f.duration_ms} ms`],
    ['Error code', code(f.error_code)],
  ];
  if (f.error_message && f.error_message !== describeEntry(entry)) rows.push(['Message', f.error_message]);
  return (
    <div ref={ref}>
      <Card title="Opened entry">
        {f.suggestion && <Note>{f.suggestion}</Note>}
        <Columns>
          <Details rows={rows} />
          <div className="min-w-0 flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <b className="flex-1 text-sm font-medium text-primary">Response sent</b>
              {json && <CopyButton text={json} label="Copy" withText />}
            </div>
            {json ? (
              <CodeBlock>{json}</CodeBlock>
            ) : (
              <p className="text-xs text-gray-600">The response of this request was not stored. Bodies are kept for failed requests.</p>
            )}
            {f.response_truncated && <p className="text-xs text-gray-600">The response was cut at the size limit of a log entry.</p>}
          </div>
        </Columns>
      </Card>
    </div>
  );
};

const EntryRow: React.FC<Readonly<{ entry: BaseApiLogEntry; open: boolean; onToggle: () => void }>> = ({ entry, open, onToggle }) => {
  const f = entry.fields ?? {};
  const level = levelInfo(entry.level);
  const { time, date } = formatLogTime(entry.timestamp);
  const method = (f.method ?? '').toUpperCase();
  return (
    <tr // NOSONAR: the button in the first cell is the keyboard control; the row is a bigger click target
      onClick={onToggle}
      className="cursor-pointer hover:bg-gray-50"
    >
      <td className="whitespace-nowrap">
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} details of ${method} ${displayPath(f.path)}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          className="block text-left"
        >
          {time}
          <span className="block text-xs text-gray-600">{date}</span>
        </button>
      </td>
      <td>
        <Badge tone={level.tone}>{level.label}</Badge>
      </td>
      <td>
        <code className="font-mono font-semibold">{method}</code> <code className="font-mono text-primary wrap-anywhere">{displayPath(f.path)}</code>
      </td>
      <td>
        <Badge tone={statusTone(f.status)}>{f.status ?? '—'}</Badge>
      </td>
      <td className="text-right whitespace-nowrap">{f.duration_ms === undefined ? '—' : `${f.duration_ms} ms`}</td>
      <td>{describeEntry(entry)}</td>
    </tr>
  );
};

const FilterSelect = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) => (
  <div className="flex-[0_1_120px]">
    <Field label={label}>
      <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  </div>
);

// Developer > Request log: every call to the base's API, newest first, read from the log service
const DeveloperLogs: React.FC<DeveloperLogsProps> = ({ baseId }) => {
  const [filters, setFilters] = useState<LogFilterState>(DEFAULT_LOG_FILTERS);
  const [searchText, setSearchText] = useState('');
  // The windows of the time filter end here, so every page and the count of the list are of the same period.
  // It moves when a filter changes or Refresh is pressed.
  const [anchor, setAnchor] = useState(() => Date.now());
  // undefined: the first entry is open, as the screen first shows it; a key or null: the reader's choice
  const [openKey, setOpenKey] = useState<string | null | undefined>(undefined);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  const status = useBaseApi(baseId);
  const listFilters = useMemo(() => toLogFilters(filters, anchor), [filters, anchor]);
  const logs = useBaseApiLogs(baseId, listFilters);
  const count = useBaseApiLogCount(baseId, listFilters);

  const change = (patch: Partial<LogFilterState>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setAnchor(Date.now());
    setOpenKey(undefined);
  };

  const handleSearch = (value: string) => {
    setSearchText(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => change({ search: value }), SEARCH_DELAY_MS);
  };

  const refresh = () => {
    setAnchor(Date.now());
    setOpenKey(undefined);
  };

  const entries = useMemo(() => logs.data?.pages.flatMap((page) => page?.data?.entries ?? []) ?? [], [logs.data]);
  const nothingCanMatch = listFilters === null;
  const total = nothingCanMatch ? 0 : count.data;
  const effectiveOpen = openKey === undefined && entries[0] ? entryKey(entries[0], 0) : openKey;
  const opened = entries.find((entry, index) => entryKey(entry, index) === effectiveOpen);

  const emptyText = (() => {
    if (nothingCanMatch) return 'No API calls match: the level and the status you chose exclude each other.';
    if (status.data && !status.data.enabled) return 'No API calls yet. Turn on the API in Overview and every call to it will show up here.';
    return 'No API calls match these filters.';
  })();

  return (
    <Screen title="Request log" intro="Every API call to this base, with its status, timing and error.">
      <Note tone="blue" icon={<Info className="w-4 h-4 shrink-0" />}>
        Logs are kept for <b>{LOG_RETENTION_DAYS} days</b>, then deleted automatically.
      </Note>

      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect label="Level" value={filters.level} options={LEVEL_OPTIONS} onChange={(level) => change({ level })} />
        <FilterSelect label="Method" value={filters.method} options={METHOD_OPTIONS} onChange={(method) => change({ method })} />
        <FilterSelect label="Status" value={filters.status} options={STATUS_OPTIONS} onChange={(s) => change({ status: s })} />
        <FilterSelect label="Time" value={filters.time} options={TIME_OPTIONS} onChange={(time) => change({ time })} />
        <div className="flex-[1_1_165px]">
          <Field label="Search">
            <input type="search" className={inputClass} value={searchText} onChange={(e) => handleSearch(e.target.value)} placeholder="Path, table or request ID" />
          </Field>
        </div>
      </div>

      {logs.isError && <ErrorNote error={new Error(apiErrorMessage(logs.error, 'Could not load the API logs. Please try again.'))} onRetry={() => void logs.refetch()} />}

      <section aria-label="Log entries" className={tableCardClass}>
        <div className="overflow-x-auto">
          <table className={`${bleedTableClass} min-w-[675px]`}>
            <thead>
              <tr>
                <th className="w-[13%]">Time (UTC)</th>
                <th className="w-[10%]">Level</th>
                <th className="w-[37%]">Request</th>
                <th className="w-[8%]">Status</th>
                <th className="w-[10%] text-right">Duration</th>
                <th className="w-[22%]">Message</th>
              </tr>
            </thead>
            <tbody>
              {logs.isLoading && !nothingCanMatch && (
                <tr>
                  <td colSpan={6} className="py-16! text-center">
                    <Loader2 className="w-5 h-5 mx-auto animate-spin text-gray-400" aria-label="Loading" />
                  </td>
                </tr>
              )}
              {!logs.isLoading && !logs.isError && entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10! text-center text-secondary!">
                    {emptyText}
                  </td>
                </tr>
              )}
              {entries.map((entry, index) => {
                const key = entryKey(entry, index);
                return <EntryRow key={key} entry={entry} open={effectiveOpen === key} onToggle={() => setOpenKey(effectiveOpen === key ? null : key)} />;
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t px-4 py-3 text-sm text-primary">
          <span className="flex-1">
            {`Showing ${entries.length}${total === undefined ? '' : ` of ${Math.max(total, entries.length)}`} ${(total ?? entries.length) === 1 ? 'entry' : 'entries'}`}
          </span>
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={refresh}>
            Refresh
          </Button>
          <Button busy={logs.isFetchingNextPage} disabled={!logs.hasNextPage} onClick={() => void logs.fetchNextPage()}>
            Load older
          </Button>
        </div>
      </section>

      {opened && <OpenedEntry key={effectiveOpen} entry={opened} scrollTo={openKey !== undefined} />}

      <Card title="Usage by key, last 7 days" intro="Calls per API key are not shown here yet. API keys shows when each key was last used." />
    </Screen>
  );
};

export default DeveloperLogs;
