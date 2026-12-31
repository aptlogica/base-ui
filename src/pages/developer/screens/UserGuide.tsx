// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { DocCode, DocHeading, DocList, DocNote, DocTable, DocText, DocsLayout, type DocsNavGroup } from '../../../components/platform/docs/DocsLayout';
import type { DeveloperScreen } from '../../../types/developer';
import { Button } from './ui';
import { GUIDE_CODE, fillCode } from './userGuideCode';
import { GUIDE_TOPICS, type GuideTable, type GuideTopic } from './userGuideContent';

interface Props {
  appLoginOn: boolean;
  /** Address and public key of the base, for the code samples; left out in the workspace's guide */
  base?: string;
  publicKey?: string;
  /** Left out on the public page: a visitor has no screens to open */
  onOpen?: (screen: DeveloperScreen) => void;
  /** Both columns scroll when they are taller than this */
  height?: number;
}

// The first topic, then a group for each run of topics of one kind
const GROUPS: DocsNavGroup[] = [];
GUIDE_TOPICS.forEach((t, i) => {
  if (i === 0) GROUPS.push({ items: [] });
  else if (!!t.stepByStep !== !!GUIDE_TOPICS[i - 1].stepByStep) GROUPS.push({ title: t.stepByStep ? 'Step by step' : 'Each screen', items: [] });
  GROUPS[GROUPS.length - 1].items.push({ id: t.key, label: t.title });
});

// Developer › Documentation › User guide: each Developer feature in plain language (userGuideContent.ts), and how
// to use it from code (userGuideCode.ts)
const UserGuide: React.FC<Props> = ({ appLoginOn, base, publicKey, onOpen, height = 675 }) => {
  const [index, setIndex] = useState(0);
  const topic = GUIDE_TOPICS[index];
  const next = GUIDE_TOPICS[index + 1];
  const { screen } = topic;
  const locked = !!topic.needsAppLogin && !appLoginOn;

  return (
    <DocsLayout
      label="User guide topics"
      groups={GROUPS}
      current={topic.key}
      onOpen={(key) => setIndex(GUIDE_TOPICS.findIndex((t) => t.key === key))}
      title={topic.title}
      footer={
        screen &&
        onOpen && (
          <Button disabled={locked} onClick={() => onOpen(screen)}>
            Open this screen
          </Button>
        )
      }
      next={next && { id: next.key, label: next.title }}
      height={height}
    >
      {locked && <DocNote>This screen is locked until app login is on. Turn it on from Overview.</DocNote>}
      <Topic topic={topic} base={base} publicKey={publicKey} />
    </DocsLayout>
  );
};

const Topic: React.FC<{ topic: GuideTopic; base?: string; publicKey?: string }> = ({ topic, base, publicKey }) => (
  <>
    <DocText>
      <Rich text={topic.what} />
    </DocText>
    {topic.when && (
      <>
        <DocHeading>When you need it</DocHeading>
        <DocList items={topic.when.map(rich)} />
      </>
    )}
    {topic.table && <PlainTable table={topic.table} />}
    {topic.settings?.map((s) => (
      <React.Fragment key={s.title}>
        <DocHeading>{s.title}</DocHeading>
        <PlainTable table={s.table} />
      </React.Fragment>
    ))}
    {topic.steps?.map((s) => (
      <React.Fragment key={s.title}>
        <DocHeading>{s.title}</DocHeading>
        <DocList ordered items={s.items.map(rich)} />
      </React.Fragment>
    ))}
    {topic.example && (
      <>
        <DocHeading>Example</DocHeading>
        <DocText>
          <Rich text={topic.example} />
        </DocText>
      </>
    )}
    {GUIDE_CODE[topic.key]?.map((c) => (
      <React.Fragment key={c.title}>
        <DocHeading>{c.title}</DocHeading>
        {c.intro && (
          <DocText>
            <Rich text={c.intro} />
          </DocText>
        )}
        {c.samples.map((s) => (
          <React.Fragment key={s.label}>
            <DocText>
              <b>{s.label}</b>
            </DocText>
            <DocCode>{fillCode(s.text, base, publicKey)}</DocCode>
          </React.Fragment>
        ))}
      </React.Fragment>
    ))}
    {topic.careful && (
      <>
        <DocHeading>Good to know</DocHeading>
        <DocList items={topic.careful.map(rich)} />
      </>
    )}
    {topic.faq && (
      <>
        <DocHeading>Common questions</DocHeading>
        {topic.faq.map(({ q, a }) => (
          <React.Fragment key={q}>
            <DocText>
              <b>{q}</b>
            </DocText>
            <DocText>
              <Rich text={a} />
            </DocText>
          </React.Fragment>
        ))}
      </>
    )}
  </>
);

const PlainTable: React.FC<{ table: GuideTable }> = ({ table }) => <DocTable head={table.head} rows={table.rows} />;

// Text with **bold** parts
const Rich: React.FC<{ text: string }> = ({ text }) => <>{text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
const rich = (text: string) => <Rich text={text} />;

export default UserGuide;
