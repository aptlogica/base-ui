// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { lazy, Suspense, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, Boxes, Download, ExternalLink, FileCode2, FileJson, Send } from 'lucide-react';
import type { AppAuthStatus } from '../../../types/developer';
import { Button, Card, CopyButton, Loading, Screen, SettingRow, Tabs, Toggle, buttonClass, focusClass, formatDate, selectClass } from './ui';
import { BaseUrlBar } from '../../../components/platform/docs/ApiDocsView';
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
const TABS: { key: Tab; label: string }[] = [
  { key: 'user', label: 'User guide' },
  { key: 'sdk', label: 'SDK' },
  { key: 'guide', label: 'Developer guide' },
  { key: 'swagger', label: 'Swagger UI' },
  { key: 'redoc', label: 'ReDoc' },
];

// Developer › Documentation: a plain-language user guide, the SDK documentation, a short guide for developers and the
// API reference of this base (Swagger UI and ReDoc). ?tab= opens it on one of them
const DocumentationScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(TABS.find((t) => t.key === params.get('tab'))?.key ?? 'user');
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
        <div className="flex flex-wrap gap-3">
          <LinkTile icon={<Boxes className="w-4 h-4 text-green-600" />} title="SDK docs" hint="Public page, to share" href={SDK_DOCS_PATH} />
          <LinkTile icon={<BookOpen className="w-4 h-4 text-green-600" />} title="Swagger UI" hint="Try requests from the browser" href={urls.swagger} />
          <LinkTile icon={<BookOpen className="w-4 h-4 text-[#2563EB]" />} title="ReDoc" hint="Read the reference, three-panel" href={urls.redoc} />
          <LinkTile icon={<FileJson className="w-4 h-4 text-warning-700" />} title="openapi.json" hint="OpenAPI 3, for code generators" href={urls.spec} />
          <LinkTile icon={<Send className="w-4 h-4 text-[#C4320A]" />} title="postman.json" hint="Import in Postman; set apiKey" href={urls.postman} />
        </div>
        <BaseUrlBar url={base} />
      </Card>
      {tab === 'user' && <DocsAccessCard baseId={baseId} isPrivate={isPrivate} />}

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'user' && (
        <p className="text-sm text-secondary">
          Everyone may read this guide, also without an account, on the public page{' '}
          <a href={PUBLIC_GUIDE_PATH} target="_blank" rel="noreferrer" className="font-bold hover:underline">
            {PUBLIC_GUIDE_PATH}
          </a>
          .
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
      {tab === 'guide' && <DeveloperGuide base={base} publicKey={status.public_key} />}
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
    <Card title="Who can open the API docs" intro="Swagger UI, ReDoc and the two files show the names of your tables and fields, never your records." rows>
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
        <>
          <SettingRow label="A link for someone without an account" hint="For example an outside developer. You can’t take a link back; it ends by itself.">
            <select aria-label="How long the link works" className={`${selectClass} mr-1 w-[101px]!`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={1}>1 day</option>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
            </select>
            <Button busy={create.isPending} onClick={makeLink}>
              Create link
            </Button>
          </SettingRow>
          {create.data && (
            <div className="flex flex-col gap-2">
              {(
                [
                  ['Swagger UI', create.data.swagger],
                  ['ReDoc', create.data.redoc],
                ] as const
              ).map(([name, url]) => (
                <div key={name} className="flex items-center gap-2 rounded-xl border bg-gray-50 pl-4 pr-2 py-2 text-sm">
                  <span className="w-20 shrink-0 font-semibold text-gray-600">{name}</span>
                  <code className="flex-1 min-w-0 truncate font-mono text-xs text-primary">{url}</code>
                  <CopyButton text={url} label={`Copy ${name} link`} />
                </div>
              ))}
              <p className="text-xs text-secondary">Works until {formatDate(create.data.expiresAt)}. You can also send the OpenAPI file from the top of this screen.</p>
            </div>
          )}
        </>
      )}
    </Card>
  );
};

const LinkTile: React.FC<{ icon: React.ReactNode; title: string; hint: string; href: string }> = ({ icon, title, hint, href }) => (
  <a href={href} target="_blank" rel="noreferrer" className={`flex-[1_1_135px] flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm hover:bg-gray-50 transition-colors ${focusClass}`}>
    <span className="shrink-0 pt-px">{icon}</span>
    <span className="min-w-0">
      <span className="block font-medium text-primary">{title}</span>
      <span className="block text-gray-600">{hint}</span>
    </span>
  </a>
);

// The docs pages, framed from the API's origin; "Open in new tab" when the frame is too small
const Embedded: React.FC<{ title: string; src: string }> = ({ title, src }) => (
  <Card className="p-0! gap-0! overflow-hidden">
    <div className="flex items-center gap-3 border-b px-6 py-3">
      <span className="flex-1 text-sm font-medium text-primary">{title}</span>
      <a href={src} target="_blank" rel="noreferrer" className={buttonClass('ghost')}>
        <ExternalLink className="w-4 h-4" /> Open in new tab
      </a>
    </div>
    <iframe title={title} src={src} className="w-full h-[75vh] border-0 bg-white" />
  </Card>
);

export default DocumentationScreen;
