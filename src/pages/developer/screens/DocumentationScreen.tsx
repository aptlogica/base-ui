// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookOpen, Download, ExternalLink, FileCode2, FileJson, Send } from 'lucide-react';
import type { AppAuthStatus } from '../../../types/developer';
import { Button, Card, CopyButton, Screen, Tabs, buttonClass, linkClass } from './ui';
import { docsUrls } from '../docsUrls';
import DownloadDocsButton from '../DownloadDocsButton';
import DeveloperGuide from './DeveloperGuide';
import UserGuide from './UserGuide';

type Tab = 'user' | 'guide' | 'swagger' | 'redoc';

// Developer › Documentation: a plain-language user guide, a short guide for developers and the API reference of
// this base (Swagger UI and ReDoc)
const DocumentationScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const [tab, setTab] = useState<Tab>('user');
  const urls = docsUrls(status);
  const navigate = useNavigate();
  const { workspaceId } = useParams();

  return (
    <Screen
      title="Documentation"
      intro={`How to use the Developer section, and the API reference of ${status.base_title}. The reference changes as soon as a table or field changes.`}
      actions={
        <>
          <Button icon={<FileCode2 className="w-4 h-4" />} onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/reference`)}>
            API reference
          </Button>
          <a href={urls.spec} target="_blank" rel="noreferrer" download={`${status.api.public_id ?? 'base'}-openapi.json`} className={buttonClass()}>
            <Download className="w-4 h-4" /> OpenAPI spec
          </a>
          <a href={urls.postman} rel="noreferrer" download={`${status.api.public_id ?? 'base'}.postman_collection.json`} className={buttonClass()}>
            <Download className="w-4 h-4" /> Postman collection
          </a>
          <DownloadDocsButton status={status} />
        </>
      }
    >
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <LinkTile icon={<BookOpen className="w-4 h-4 text-green-600" />} title="Swagger UI" hint="Try requests from the browser" href={urls.swagger} />
          <LinkTile icon={<BookOpen className="w-4 h-4 text-blue-600" />} title="ReDoc" hint="Read the reference, three-panel" href={urls.redoc} />
          <LinkTile icon={<FileJson className="w-4 h-4 text-amber-600" />} title="openapi.json" hint="OpenAPI 3, for code generators" href={urls.spec} />
          <LinkTile icon={<Send className="w-4 h-4 text-orange-600" />} title="postman.json" hint="Import in Postman; set apiKey" href={urls.postman} />
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl border bg-gray-50 pl-4 pr-2 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Base URL</span>
          <code className="flex-1 break-all text-sm text-gray-900">{urls.base}</code>
          <CopyButton text={urls.base} label="Copy base URL" />
        </div>
      </Card>

      <Tabs<Tab>
        tabs={[
          { key: 'user', label: 'User guide' },
          { key: 'guide', label: 'Developer guide' },
          { key: 'swagger', label: 'Swagger UI' },
          { key: 'redoc', label: 'ReDoc' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'user' && (
        <UserGuide
          appLoginOn={status.state === 'on'}
          base={urls.base}
          publicKey={status.public_key}
          onOpen={(s) => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/${s}`)}
        />
      )}
      {tab === 'guide' && <DeveloperGuide base={urls.base} publicKey={status.public_key} onKeys={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/keys`)} />}
      {(tab === 'swagger' || tab === 'redoc') && <Embedded title={tab === 'swagger' ? 'Swagger UI' : 'ReDoc'} src={tab === 'swagger' ? urls.swagger : urls.redoc} />}
    </Screen>
  );
};

const LinkTile: React.FC<{ icon: React.ReactNode; title: string; hint: string; href: string }> = ({ icon, title, hint, href }) => (
  <a href={href} target="_blank" rel="noreferrer" className="group flex items-start gap-3 rounded-xl border px-4 py-3.5 hover:border-brand-600 hover:bg-brand-600/8 transition-colors">
    <span className="mt-0.5">{icon}</span>
    <span className="flex-1 min-w-0">
      <span className="flex items-center gap-1 text-sm font-medium text-primary">
        {title} <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-green-700" />
      </span>
      <span className="block text-xs text-secondary">{hint}</span>
    </span>
  </a>
);

// The docs pages, framed from the API's origin; "Open in new tab" when the frame is too small
const Embedded: React.FC<{ title: string; src: string }> = ({ title, src }) => (
  <Card className="p-0! overflow-hidden">
    <div className="flex items-center gap-2 border-b px-6 py-3">
      <span className="flex-1 text-sm font-medium text-primary">{title}</span>
      <a href={src} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${linkClass}`}>
        Open in new tab <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
    <iframe title={title} src={src} className="w-full h-[75vh] border-0 bg-white" />
  </Card>
);

export default DocumentationScreen;
