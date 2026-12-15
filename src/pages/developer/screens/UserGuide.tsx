// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, Lightbulb } from 'lucide-react';
import type { DeveloperScreen } from '../../../types/developer';
import { Button, Card } from './ui';
import { GUIDE_TOPICS, type GuideTable, type GuideTopic } from './userGuideContent';

// Developer › Documentation › User guide: each Developer feature in plain language (userGuideContent.ts)
const UserGuide: React.FC<{ appLoginOn: boolean; onOpen: (screen: DeveloperScreen) => void }> = ({ appLoginOn, onOpen }) => {
  const [index, setIndex] = useState(0);
  const topic = GUIDE_TOPICS[index];
  const next = GUIDE_TOPICS[index + 1];

  return (
    <div className="flex flex-col md:flex-row items-start gap-6">
      <nav aria-label="User guide topics" className="w-full md:w-48 shrink-0 md:sticky md:top-4 flex flex-wrap md:flex-col md:flex-nowrap gap-0.5">
        {GUIDE_TOPICS.map((t, i) => (
          <button
            key={t.key}
            type="button"
            aria-current={i === index ? 'true' : undefined}
            onClick={() => setIndex(i)}
            className={`px-3 py-2 rounded-xl text-sm text-left transition-colors ${
              i === index ? 'bg-green-50 font-medium text-green-700' : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            {t.title}
          </button>
        ))}
      </nav>
      <div className="flex-1 min-w-0 w-full flex flex-col gap-4">
        <Topic topic={topic} locked={!!topic.needsAppLogin && !appLoginOn} onOpen={onOpen} />
        {next && (
          <Button variant="ghost" className="self-end" onClick={() => setIndex(index + 1)}>
            Next: {next.title} <ArrowRight className="w-4 h-4" />
          </Button>
        )}
      </div>
    </div>
  );
};

const Topic: React.FC<{ topic: GuideTopic; locked: boolean; onOpen: (screen: DeveloperScreen) => void }> = ({ topic, locked, onOpen }) => {
  const { screen } = topic;
  return (
    <Card
      title={topic.title}
      actions={
        screen && (
          <Button disabled={locked} onClick={() => onOpen(screen)}>
            Open this screen
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-6 text-sm leading-relaxed text-gray-800">
        <p>
          <Rich text={topic.what} />
        </p>
        {locked && <p className="rounded-xl bg-gray-50 px-4 py-3 text-secondary">This screen is locked until app login is on. Turn it on from Overview.</p>}
        {topic.when && (
          <Part title="When you need it">
            <Bullets items={topic.when} />
          </Part>
        )}
        {topic.table && <PlainTable table={topic.table} />}
        {topic.steps?.map((s) => (
          <Part key={s.title} title={s.title}>
            <ol className="list-decimal pl-5 flex flex-col gap-1.5">
              {s.items.map((item) => (
                <li key={item}>
                  <Rich text={item} />
                </li>
              ))}
            </ol>
          </Part>
        ))}
        {topic.example && (
          <div className="flex gap-3 rounded-xl bg-blue-50 px-4 py-3">
            <Lightbulb className="w-4 h-4 mt-1 shrink-0 text-blue-600" />
            <Part title="Example">
              <p>
                <Rich text={topic.example} />
              </p>
            </Part>
          </div>
        )}
        {topic.careful && (
          <div className="flex gap-3 rounded-xl bg-amber-50 px-4 py-3">
            <AlertTriangle className="w-4 h-4 mt-1 shrink-0 text-amber-600" />
            <Part title="Good to know">
              <Bullets items={topic.careful} />
            </Part>
          </div>
        )}
        {topic.faq && (
          <Part title="Common questions">
            <dl className="flex flex-col gap-3">
              {topic.faq.map(({ q, a }) => (
                <div key={q}>
                  <dt className="font-medium text-primary">{q}</dt>
                  <dd className="text-secondary">
                    <Rich text={a} />
                  </dd>
                </div>
              ))}
            </dl>
          </Part>
        )}
      </div>
    </Card>
  );
};

const Part: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="flex flex-col gap-2">
    <h3 className="font-semibold text-primary">{title}</h3>
    {children}
  </div>
);

const Bullets: React.FC<{ items: string[] }> = ({ items }) => (
  <ul className="list-disc pl-5 flex flex-col gap-1.5">
    {items.map((item) => (
      <li key={item}>
        <Rich text={item} />
      </li>
    ))}
  </ul>
);

const PlainTable: React.FC<{ table: GuideTable }> = ({ table }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-gray-500">
          {table.head.map((h) => (
            <th key={h} className="py-2 pr-4 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map(([first, ...rest]) => (
          <tr key={first} className="border-t align-top">
            <th scope="row" className="py-2 pr-4 text-left font-medium text-primary">
              {first}
            </th>
            {rest.map((cell, i) => (
              <td key={table.head[i + 1]} className="py-2 pr-4">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// Text with **bold** parts
const Rich: React.FC<{ text: string }> = ({ text }) => <>{text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;

export default UserGuide;
