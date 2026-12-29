// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FolderOpen, Globe, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useStorageMutations, useStorageSettings } from '../../../hooks/useDeveloper';
import type { AppAuthStatus, StorageSettings, UpdateStorageRequest } from '../../../types/developer';
import {
  Badge,
  Button,
  Card,
  Columns,
  ConfirmModal,
  CopyButton,
  ErrorNote,
  Loading,
  SaveBar,
  Screen,
  SettingPair,
  SettingRow,
  Toggle,
  formatDate,
  iconButtonClass,
  inputClass,
  tableClass,
} from './ui';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || window.location.origin;
/** What the server accepts (the virus scan takes no larger files) */
const MAX_FILE_MB = 32;
const FOLDER_NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/;

// Developer › Storage API: let apps upload and download files in folders, each folder with its own rules
const StorageScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const { data, isLoading, error, refetch } = useStorageSettings(baseId);
  const m = useStorageMutations(baseId);
  const toast = useToast();
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const [draft, setDraft] = useState<StorageSettings | null>(null);
  const [newFolder, setNewFolder] = useState('');
  const [newType, setNewType] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  // A folder to make public: asked first, because anyone can then open its files
  const [publishing, setPublishing] = useState<string | null>(null);
  // A folder the server refused to delete because it has files: asked again before they are deleted
  const [notEmpty, setNotEmpty] = useState<string | null>(null);

  // A folder change refreshes the data: keep unsaved settings, take the new folder list
  useEffect(() => {
    if (data) setDraft((d) => (d ? { ...d, folders: data.folders } : structuredClone(data)));
  }, [data]);

  const patch = ((): UpdateStorageRequest | undefined => {
    if (!data || !draft) return undefined;
    const p: UpdateStorageRequest = {};
    (['enabled', 'allow_upload', 'allow_download', 'allow_delete', 'max_file_mb'] as const).forEach((k) => {
      if (draft[k] !== data[k]) (p as Record<string, unknown>)[k] = draft[k];
    });
    if (JSON.stringify(draft.allowed_types) !== JSON.stringify(data.allowed_types)) p.allowed_types = draft.allowed_types;
    return Object.keys(p).length ? p : undefined;
  })();

  const set = <K extends keyof StorageSettings>(k: K, v: StorageSettings[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const folderError = newFolder && !FOLDER_NAME.test(newFolder) ? 'Lower-case letters, digits, - and _, up to 40.' : undefined;

  const deleteFolder = (name: string, force = false) =>
    m.removeFolder.mutate(
      { name, force },
      {
        onSuccess: () => toast.success(`Folder ${name}/ deleted`),
        onError: (e) => {
          if (!force && (e as { code?: string }).code === 'folder_not_empty') {
            void refetch(); // for the number of files
            setNotEmpty(name);
          } else toast.error((e as Error).message);
        },
      },
    );

  const filesOf = (name: string | null) => {
    const n = data?.folders.find((f) => f.name === name)?.file_count ?? 0;
    if (n === 0) return 'files';
    return n === 1 ? '1 file' : `${n} files`;
  };

  const addFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolder || folderError) return;
    m.addFolder.mutate(newFolder, {
      onSuccess: () => {
        toast.success(`Folder ${newFolder}/ added. Set who may use it on Roles & rules.`);
        setNewFolder('');
      },
      onError: (err) => toast.error((err as Error).message),
    });
  };

  const setPublic = (name: string, isPublic: boolean) =>
    m.setFolderPublic.mutate(
      { name, isPublic },
      {
        onSuccess: () => toast.success(isPublic ? `${name}/ is public` : `${name}/ is private`),
        onError: (err) => toast.error((err as Error).message),
      }
    );

  const addType = () => {
    const t = newType.trim().toLowerCase();
    if (!t || !draft || draft.allowed_types.includes(t)) return;
    set('allowed_types', [...draft.allowed_types, t]);
    setNewType('');
  };

  const basePath = `${API_BASE_URL}${status.api.base_path ?? ''}`;

  return (
    <Screen title="Storage API" intro={`Let your apps upload and download files in ${status.base_title}, folder by folder.`}>
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {isLoading || !draft ? (
        !error && <Loading />
      ) : (
        <>
          <Card>
            <SettingRow bare label="Storage API" hint="Off: every file request answers 404. Files already stored are kept.">
              <Toggle label="Storage API" checked={draft.enabled} onChange={(v) => set('enabled', v)} />
            </SettingRow>
          </Card>

          <Columns>
            <Card rows title="What apps may do" intro="Applies on top of each folder’s rules. Secret keys may always do all of it.">
              <SettingRow label="Upload files">
                <Toggle label="Upload files" disabled={!draft.enabled} checked={draft.allow_upload} onChange={(v) => set('allow_upload', v)} />
              </SettingRow>
              <SettingRow label="Download files">
                <Toggle label="Download files" disabled={!draft.enabled} checked={draft.allow_download} onChange={(v) => set('allow_download', v)} />
              </SettingRow>
              <SettingRow label="Delete files">
                <Toggle label="Delete files" disabled={!draft.enabled} checked={draft.allow_delete} onChange={(v) => set('allow_delete', v)} />
              </SettingRow>
              <SettingRow label="Largest file">
                <span className="flex items-center gap-2">
                  <input
                    type="number"
                    aria-label="Largest file in MB"
                    min={1}
                    max={MAX_FILE_MB}
                    disabled={!draft.enabled}
                    className={`${inputClass} w-20!`}
                    value={draft.max_file_mb}
                    onChange={(e) => set('max_file_mb', Math.max(1, Math.min(MAX_FILE_MB, Number(e.target.value) || 1)))}
                  />
                  <span className="w-[68px] text-sm text-secondary">MB</span>
                </span>
              </SettingRow>
            </Card>
            <Card
              title="Folders"
              intro="Each folder has its own rules: who may download and who may upload. Files outside a folder can’t be reached by apps."
              actions={
                <Button
                  icon={<ShieldCheck className="w-4 h-4" />}
                  onClick={() => navigate(`/workspace/${workspaceId}/base/${baseId}/developer/rules?tab=folder`)}
                >
                  Folder rules
                </Button>
              }
            >
              {draft.folders.length === 0 ? (
                <p className="text-sm text-secondary mb-3">No folders yet.</p>
              ) : (
                <ul className="divide-y border-t mb-3">
                  {draft.folders.map((f) => (
                    <li key={f.name} className="flex items-center gap-3 py-2.5">
                      <FolderOpen className="w-4 h-4 text-gray-400" />
                      <span className="flex-1 font-mono text-sm text-primary">{f.name}/</span>
                      {f.pending && <Badge tone="amber">Rules pending</Badge>}
                      {f.public && <Badge tone="amber">Public</Badge>}
                      <span className="text-xs text-secondary">
                        {f.file_count > 0 && `${filesOf(f.name)} · `}Added {formatDate(f.created_at)}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-secondary">
                        <Globe className="w-3.5 h-3.5" aria-hidden />
                        Public
                        <Toggle
                          label={`Public folder ${f.name}`}
                          checked={!!f.public}
                          disabled={m.setFolderPublic.isPending}
                          onChange={(v) => (v ? setPublishing(f.name) : setPublic(f.name, false))}
                        />
                      </span>
                      <button type="button" aria-label={`Delete ${f.name}`} className={`${iconButtonClass} -mr-2 hover:bg-red-50 hover:text-red-600`} onClick={() => setDeleting(f.name)}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={addFolder} className="flex flex-col gap-1.5">
                <label htmlFor="new-folder" className="text-sm font-medium text-primary">
                  New folder
                </label>
                <div className="flex items-center gap-2">
                  <input id="new-folder" className={inputClass} placeholder="e.g. avatars" value={newFolder} maxLength={40} onChange={(e) => setNewFolder(e.target.value.trim())} />
                  <Button type="submit" icon={<Plus className="w-4 h-4" />} busy={m.addFolder.isPending} disabled={!newFolder || !!folderError}>
                    Add folder
                  </Button>
                </div>
                {folderError && <span className="text-xs text-red-600">{folderError}</span>}
              </form>
            </Card>
          </Columns>

          <Card>
            <SettingPair>
              <div>
                <div className="text-sm font-medium text-primary">Allowed file types</div>
                <div className="mt-0.5 text-xs leading-snug text-secondary">MIME types such as image/png, or image/* for every image. Empty allows any type.</div>
              </div>
              <div className="flex flex-col gap-2.5">
                <div className="flex gap-2">
                  <input
                    aria-label="Add a file type"
                    className={inputClass}
                    placeholder="e.g. application/pdf"
                    value={newType}
                    disabled={!draft.enabled}
                    onChange={(e) => setNewType(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addType();
                      }
                    }}
                  />
                  <Button disabled={!/^[a-z]+\/[a-z0-9.+*-]+$/i.test(newType.trim())} onClick={addType}>
                    Add
                  </Button>
                </div>
                {draft.allowed_types.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {draft.allowed_types.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1 rounded-full bg-gray-100 pl-2.5 pr-1.5 py-1 text-xs font-mono text-gray-800">
                        {t}
                        <button type="button" aria-label={`Remove ${t}`} className="p-0.5 rounded-full hover:bg-gray-200" onClick={() => set('allowed_types', draft.allowed_types.filter((x) => x !== t))}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </SettingPair>
          </Card>

          <Card title="Endpoints" intro="Send the public key and, for a signed-in user, their access token.">
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th>Method</th>
                    <th>Address</th>
                    <th>What it does</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['GET', '/storage/{folder}', 'List files'],
                    ['GET', '/storage/{folder}/{path}', 'Download a file'],
                    ['PUT', '/storage/{folder}/{path}', 'Upload or replace a file'],
                    ['DELETE', '/storage/{folder}/{path}', 'Delete a file'],
                    ['GET', '/storage/{folder}/{path}?link=true', 'Get a link for <img>, for 1 hour'],
                    ['GET', '/files/{folder}/{path}', 'Open a file of a public folder'],
                  ].map(([method, path, what]) => (
                    <tr key={`${method}${path}`}>
                      <td>
                        <code className="text-xs font-semibold text-primary">{method}</code>
                      </td>
                      <td>
                        <code className="text-xs text-primary break-all">
                          {basePath}
                          {path}
                        </code>
                      </td>
                      <td className="text-xs text-secondary whitespace-nowrap">{what}</td>
                      <td className="py-2! text-right">
                        <CopyButton text={`${basePath}${path}`} label="Copy URL" className="-mr-2" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {patch && (
            <SaveBar
              text="Unsaved storage settings"
              busy={m.update.isPending}
              onDiscard={() => data && setDraft(structuredClone(data))}
              onSave={() =>
                m.update.mutate(patch, {
                  onSuccess: (saved) => {
                    setDraft(structuredClone(saved));
                    toast.success('Storage settings saved');
                  },
                  onError: (e) => toast.error((e as Error).message),
                })
              }
            />
          )}
        </>
      )}

      <ConfirmModal
        isOpen={!!publishing}
        title={`Make ${publishing ?? ''}/ public?`}
        message="Anyone on the internet can open the files in this folder, without a key or login, if they have or guess the address. Folder rules no longer protect downloads. Only use it for files everyone may see, such as logos."
        confirmLabel="Make public"
        onClose={() => setPublishing(null)}
        onConfirm={() => {
          const name = publishing;
          setPublishing(null);
          if (name) setPublic(name, true);
        }}
      />
      <ConfirmModal
        isOpen={!!deleting}
        title={`Delete folder ${deleting ?? ''}/?`}
        message="Its rules are deleted, and apps can no longer use it."
        confirmLabel="Delete folder"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          const name = deleting;
          setDeleting(null);
          if (name) deleteFolder(name);
        }}
      />
      <ConfirmModal
        isOpen={!!notEmpty}
        title={`${notEmpty ?? ''}/ is not empty`}
        message={`This folder has ${filesOf(notEmpty)}. Deleting it also deletes them for good.`}
        confirmLabel="Delete folder and files"
        onClose={() => setNotEmpty(null)}
        onConfirm={() => {
          const name = notEmpty;
          setNotEmpty(null);
          if (name) deleteFolder(name, true);
        }}
      />
    </Screen>
  );
};

export default StorageScreen;
