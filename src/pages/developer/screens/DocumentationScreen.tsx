// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { lazy, Suspense, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, Boxes, Download, ExternalLink, FileCode2, FileJson, Send } from 'lucide-react';
import type { AppAuthStatus } from '../../../types/developer';
import { Button, Card, CopyButton, Loading, Screen, SettingRow, Tabs, Toggle, buttonClass, formatDate, linkClass, selectClass } from './ui';
import { useBaseApi, useCreateDocsLink, useDocsUrls, useSetDocsPrivate } from '../../../components/platform/useBaseApi';
import { useToast } from '../../../components/common/Toast';
import { apiErrorMessage } from '../../../utils/apiErrors';
import { apiBaseUrl } from '../docsUrls';
import { PUBLIC_GUIDE_PATH } from '../../PublicGuidePage';
import DownloadDocsButton from '../DownloadDocsButton';
import DeveloperGuide from './DeveloperGuide';
import UserGuide from './UserGuide';
import type { SdkLocation } from '../sdkDocs/SdkDocs';
import { SDK_DOCS_PATH } from '../sdkDocs/paths';

const SdkDocs = lazy(() => import('../sdkDocs/SdkDocs'));

type Tab = 'user' | 'sdk' | 'guide' | 'swagger' | 'redoc';

// Developer › Documentation: a plain-language user guide, the SDK documentation, a short guide for developers and the
// API reference of this base (Swagger UI and ReDoc). ?tab=sdk opens it on the SDK
const DocumentationScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'sdk' ? 'sdk' : 'user');
  const [sdkLocation, setSdkLocation] = useState<SdkLocation>({});
  const base = apiBaseUrl(status);
  const { urls, isPrivate, ready } = useDocsUrls(baseId, base);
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          <LinkTile icon={<Boxes className="w-4 h-4 text-green-600" />} title="SDK docs" hint="Public page, to share" href={SDK_DOCS_PATH} />
          <LinkTile icon={<BookOpen className="w-4 h-4 text-green-600" />} title="Swagger UI" hint="Try requests from the browser" href={urls.swagger} />
          <LinkTile icon={<BookOpen className="w-4 h-4 text-blue-600" />} title="ReDoc" hint="Read the reference, three-panel" href={urls.redoc} />
          <LinkTile icon={<FileJson className="w-4 h-4 text-amber-600" />} title="openapi.json" hint="OpenAPI 3, for code generators" href={urls.spec} />
          <LinkTile icon={<Send className="w-4 h-4 text-orange-600" />} title="postman.json" hint="Import in Postman; set apiKey" href={urls.postman} />
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl border bg-gray-50 pl-4 pr-2 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Base URL</span>
          <code className="flex-1 break-all text-sm text-gray-900">{base}</code>
          <CopyButton text={base} label="Copy base URL" />
        </div>
      </Card>
      <DocsAccessCard baseId={baseId} isPrivate={isPrivate} />

      <Tabs<Tab>
        tabs={[
          { key: 'user', label: 'User guide' },
          { key: 'sdk', label: 'SDK' },
          { key: 'guide', label: 'Developer guide' },
          { key: 'swagger', label: 'Swagger UI' },
          { key: 'redoc', label: 'ReDoc' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'user' && (
        <p className="text-sm text-secondary">
          Everyone may read this guide, also without an account:{' '}
          <a href={PUBLIC_GUIDE_PATH} target="_blank" rel="noreferrer" className={linkClass}>
            open the public page
          </a>{' '}
          to send its address to whoever builds your app.
        </p>
      )}
      {tab === 'user' && (
        <UserGuide
          appLoginOn={status.state === 'on'}
          base={base}
          publicKey={status.public_key}
          onOpen={(s) => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/${s}`)}
        />
      )}
      {tab === 'sdk' && (
        <Suspense fallback={<Loading />}>
          <SdkDocs location={sdkLocation} onLocation={setSdkLocation} base={base} publicKey={status.public_key} />
        </Suspense>
      )}
      {tab === 'guide' && <DeveloperGuide base={base} publicKey={status.public_key} onKeys={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/keys`)} />}
      {(tab === 'swagger' || tab === 'redoc') && !ready && <Loading />}
      {(tab === 'swagger' || tab === 'redoc') && ready && <Embedded title={tab === 'swagger' ? 'Swagger UI' : 'ReDoc'} src={tab === 'swagger' ? urls.swagger : urls.redoc} />}
    </Screen>
  );
};

// Who can open the docs: everyone with the address, or only people with a link. An outside developer gets a link that
// ends by itself; it can't be taken back.
const DocsAccessCard: React.FC<{ baseId: string; isPrivate: boolean }> = ({ baseId, isPrivate }) => {
  const { data: api } = useBaseApi(baseId);
  const setPrivate = useSetDocsPrivate(baseId);
  const create = useCreateDocsLink(baseId);
  const toast = useToast();
  const [days, setDays] = useState(7);
  // A server without the setting keeps the docs open to everyone
  if (!api?.settings?.docs) return null;

  const change = (value: boolean) =>
    setPrivate.mutate(value, {
      onSuccess: () => toast.success(value ? 'The API docs are private' : 'Everyone with the address can open the API docs'),
      onError: (e) => toast.error(apiErrorMessage(e, 'Could not change who can open the docs. Please try again.')),
    });
  const makeLink = () => create.mutate(days, { onError: (e) => toast.error(apiErrorMessage(e, 'Could not make the link. Please try again.')) });

  return (
    <Card title="Who can open the API docs" intro="Swagger UI, ReDoc and the two files show the names of your tables and fields, never your records.">
      <SettingRow
        label="Private docs"
        hint={
          isPrivate
            ? 'They open from this screen for owners, co-owners and maintainers. Everyone else needs a link, or a secret key.'
            : 'Off: everyone who has the address can open them.'
        }
      >
        <Toggle checked={isPrivate} onChange={change} label="Private docs" disabled={setPrivate.isPending} />
      </SettingRow>
      {isPrivate && (
        <div className="mt-4 flex flex-col gap-3 border-t pt-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-primary">
            <span className="flex-1 min-w-[14rem]">
              A link for someone without an account
              <span className="block text-xs text-secondary">For example an outside developer. You can’t take a link back; it ends by itself.</span>
            </span>
            <select aria-label="How long the link works" className={`${selectClass} w-auto!`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={1}>1 day</option>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
            </select>
            <Button busy={create.isPending} onClick={makeLink}>
              Create link
            </Button>
          </div>
          {create.data && (
            <div className="flex flex-col gap-2">
              {(
                [
                  ['Swagger UI', create.data.swagger],
                  ['ReDoc', create.data.redoc],
                ] as const
              ).map(([name, url]) => (
                <div key={name} className="flex items-center gap-2 rounded-xl border bg-gray-50 pl-4 pr-2 py-2">
                  <span className="w-20 shrink-0 text-xs font-semibold text-gray-500">{name}</span>
                  <code className="flex-1 min-w-0 truncate text-xs text-gray-900">{url}</code>
                  <CopyButton text={url} label={`Copy ${name} link`} />
                </div>
              ))}
              <p className="text-xs text-secondary">Works until {formatDate(create.data.expiresAt)}. You can also send the OpenAPI file from the top of this screen.</p>
            </div>
          )}
        </div>
      )}
    </Card>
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
