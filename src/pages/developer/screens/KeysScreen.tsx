// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { Globe, KeyRound, Plus, Server } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '../../../hooks/useDeveloper';
import type { ApiKey, ApiKeyKind, AppAuthStatus, CreatedApiKey } from '../../../types/developer';
import {
  Badge,
  Button,
  Card,
  ChoiceCard,
  ConfirmModal,
  CopyButton,
  Empty,
  ErrorNote,
  Field,
  Loading,
  Modal,
  Note,
  Screen,
  checkboxClass,
  formatDate,
  inputClass,
  linkClass,
  selectClass,
  tableClass,
  timeAgo,
} from './ui';

const EXPIRY = [
  { days: 0, label: 'Never' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
];

// Developer › API keys: public keys for apps (safe in a browser, limited by the rules), secret keys for servers
const KeysScreen: React.FC<{ baseId: string; status: AppAuthStatus }> = ({ baseId, status }) => {
  const { data: keys, isLoading, error, refetch } = useApiKeys(baseId);
  const revoke = useRevokeApiKey(baseId);
  const toast = useToast();
  const [creating, setCreating] = useState<ApiKeyKind | null>(null);
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [showRevoked, setShowRevoked] = useState(false);

  const confirmRevoke = () => {
    const key = revoking;
    setRevoking(null);
    if (!key) return;
    revoke.mutate(key.id, {
      onSuccess: () => toast.success(`${key.name} is revoked`),
      onError: (e) => toast.error((e as Error).message),
    });
  };

  const visible = (keys ?? []).filter((k) => showRevoked || k.status === 'active');
  const revokedCount = (keys ?? []).filter((k) => k.status !== 'active').length;
  const publicKeys = visible.filter((k) => k.kind === 'public');
  const secretKeys = visible.filter((k) => k.kind === 'secret');

  return (
    <Screen
      title="API keys"
      intro={`Keys let apps and servers call the ${status.base_title} API at ${status.api.base_path ?? ''}.`}
      actions={
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setCreating('secret')}>
          New key
        </Button>
      }
    >
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {isLoading ? (
        <Loading />
      ) : (
        <>
          <KeyGroup
            icon={<Globe className="w-4 h-4 text-blue-600" />}
            title="Public keys"
            intro="For your web or mobile app. Safe to ship: every request is limited by Roles & rules, as Anonymous or as the signed-in user."
            keys={publicKeys}
            onRevoke={setRevoking}
            onNew={() => setCreating('public')}
          />
          <KeyGroup
            icon={<Server className="w-4 h-4 text-amber-600" />}
            title="Secret keys"
            intro="For your server only. A secret key skips access rules and can do anything with this base’s data. Never put it in an app."
            keys={secretKeys}
            onRevoke={setRevoking}
            onNew={() => setCreating('secret')}
          />
          {revokedCount > 0 && (
            <button type="button" onClick={() => setShowRevoked((v) => !v)} className={`self-start ${linkClass}`}>
              {showRevoked ? 'Hide revoked and expired keys' : `Show ${revokedCount} revoked or expired key${revokedCount === 1 ? '' : 's'}`}
            </button>
          )}
        </>
      )}

      {creating && (
        <CreateKeyModal
          baseId={baseId}
          baseTitle={status.base_title}
          kind={creating}
          onClose={() => setCreating(null)}
          onCreated={(k) => {
            setCreating(null);
            setCreated(k);
          }}
        />
      )}
      {created && <ShowOnceModal created={created} onClose={() => setCreated(null)} />}
      <ConfirmModal
        isOpen={!!revoking}
        title={`Revoke ${revoking?.name ?? 'key'}?`}
        message={`Requests with this key fail from now on${revoking?.usage_count ? ` (used ${revoking.usage_count} times)` : ''}. This can’t be undone; make a new key to replace it.`}
        confirmLabel="Revoke key"
        onClose={() => setRevoking(null)}
        onConfirm={confirmRevoke}
      />
    </Screen>
  );
};

const KeyGroup: React.FC<{
  icon: React.ReactNode;
  title: string;
  intro: string;
  keys: ApiKey[];
  onRevoke: (k: ApiKey) => void;
  onNew: () => void;
}> = ({ icon, title, intro, keys, onRevoke, onNew }) => (
  <Card
    title={
      <span className="flex items-center gap-2">
        {icon}
        {title}
      </span>
    }
    intro={intro}
    actions={
      <Button icon={<Plus className="w-4 h-4" />} onClick={onNew}>
        Add
      </Button>
    }
  >
    {keys.length === 0 ? (
      <Empty icon={<KeyRound className="w-5 h-5" />} title={`No ${title.toLowerCase()} yet`} />
    ) : (
      <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Key</th>
              <th>Last used</th>
              <th>Expires</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id} className={k.status !== 'active' ? 'opacity-60' : undefined}>
                <td>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-primary">{k.name}</span>
                    {k.schema_write && <Badge tone="amber">Can change tables</Badge>}
                    {k.users_manage && <Badge tone="amber">Can manage app users</Badge>}
                    {k.status === 'revoked' && <Badge tone="red">Revoked</Badge>}
                    {k.status === 'expired' && <Badge>Expired</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-secondary whitespace-nowrap">
                    Created {formatDate(k.created_at)}
                    {k.created_by ? ` by ${k.created_by}` : ''}
                  </div>
                </td>
                <td>
                  <span className="inline-flex items-center gap-1">
                    <code className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-800 whitespace-nowrap">{`${k.prefix}…`}</code>
                    {k.value && <CopyButton text={k.value} label="Copy key" />}
                  </span>
                </td>
                <td className="text-secondary whitespace-nowrap">
                  {timeAgo(k.last_used_at)}
                  {k.usage_count > 0 && <div className="text-xs">{k.usage_count.toLocaleString()} requests</div>}
                </td>
                <td className="text-secondary whitespace-nowrap">{k.expires_at ? formatDate(k.expires_at) : 'Never'}</td>
                <td className="text-right">
                  {k.status === 'active' && (
                    <button type="button" onClick={() => onRevoke(k)} className="text-sm font-medium text-red-600 hover:text-red-700">
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </Card>
);

const CreateKeyModal: React.FC<{ baseId: string; baseTitle: string; kind: ApiKeyKind; onClose: () => void; onCreated: (k: CreatedApiKey) => void }> = ({
  baseId,
  baseTitle,
  kind: initialKind,
  onClose,
  onCreated,
}) => {
  const create = useCreateApiKey(baseId);
  const toast = useToast();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ApiKeyKind>(initialKind);
  const [expires, setExpires] = useState(0);
  const [schemaWrite, setSchemaWrite] = useState(false);
  const [usersManage, setUsersManage] = useState(false);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    create.mutate(
      {
        name: name.trim(),
        kind,
        expires_in_days: expires,
        schema_write: kind === 'secret' && schemaWrite,
        users_manage: kind === 'secret' && usersManage,
      },
      { onSuccess: onCreated, onError: (err) => toast.error((err as Error).message) },
    );
  };

  return (
    <Modal
      open
      title="New API key"
      subtitle={`For apps and servers that call the ${baseTitle} API.`}
      icon={<KeyRound />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={create.isPending} disabled={!name.trim()} onClick={() => submit()}>
            Create key
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Name *" hint="Where the key is used, e.g. “Web app” or “Billing server”.">
          <input autoFocus className={inputClass} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        <fieldset>
          <legend className="text-sm font-medium text-primary mb-1.5">Kind</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                ['public', 'Public key (pk_)', 'For apps. Limited by Roles & rules.'],
                ['secret', 'Secret key (sk_)', 'For servers. Full access to the data; keep it secret.'],
              ] as const
            ).map(([value, label, hint]) => (
              <ChoiceCard key={value} name="kind" label={label} hint={hint} checked={kind === value} onSelect={() => setKind(value)} />
            ))}
          </div>
        </fieldset>
        <Field label="Expires">
          <select className={selectClass} value={expires} onChange={(e) => setExpires(Number(e.target.value))}>
            {EXPIRY.map((o) => (
              <option key={o.days} value={o.days}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        {kind === 'secret' && (
          <label className="flex items-start gap-3">
            <input type="checkbox" className={`${checkboxClass} mt-0.5`} checked={schemaWrite} onChange={(e) => setSchemaWrite(e.target.checked)} />
            <span>
              <span className="block text-sm font-medium text-primary">Can change tables and fields</span>
              <span className="block mt-0.5 text-xs text-secondary">Lets the key create, rename and delete tables and fields, not only records. Works while the Base management API is on in Overview.</span>
            </span>
          </label>
        )}
        {kind === 'secret' && (
          <label className="flex items-start gap-3">
            <input type="checkbox" className={`${checkboxClass} mt-0.5`} checked={usersManage} onChange={(e) => setUsersManage(e.target.checked)} />
            <span>
              <span className="block text-sm font-medium text-primary">Can manage app users</span>
              <span className="block mt-0.5 text-xs text-secondary">
                Lets the key add and list this base’s app users, change their roles and block them. Works while the User management API is on in Overview.
              </span>
            </span>
          </label>
        )}
        {kind === 'secret' && schemaWrite && <Note>Deleting a table or field with this key also deletes its data.</Note>}
        {kind === 'secret' && usersManage && (
          <Note>Roles change on this base only, but blocking a user blocks them on every base of the workspace.</Note>
        )}
      </form>
    </Modal>
  );
};

// The full key, once: it is stored as a hash and can't be shown again
const ShowOnceModal: React.FC<{ created: CreatedApiKey; onClose: () => void }> = ({ created, onClose }) => {
  const [copied, setCopied] = useState(false);
  const secret = created.key.kind === 'secret';
  return (
    <Modal
      open
      title={`${created.key.name} is ready`}
      subtitle={secret ? 'Secret key for your server.' : 'Public key for your app.'}
      icon={<KeyRound />}
      onClose={() => (!secret || copied ? onClose() : undefined)}
      footer={
        <Button variant="primary" disabled={secret && !copied} onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {secret ? (
          <Note>Copy this key now and store it on your server. You won’t see it again.</Note>
        ) : (
          <p className="text-sm text-secondary">Public keys can be copied again from this screen any time.</p>
        )}
        <div className="flex items-center gap-2 rounded-xl border bg-gray-50 p-3">
          <code className="flex-1 break-all text-sm text-gray-900">{created.secret}</code>
          <span onClickCapture={() => setCopied(true)}>
            <CopyButton text={created.secret} label="Copy" withText />
          </span>
        </div>
        {secret && (
          <label className="flex items-center gap-2.5 text-sm text-primary">
            <input type="checkbox" className={checkboxClass} checked={copied} onChange={(e) => setCopied(e.target.checked)} />
            I’ve stored the key somewhere safe
          </label>
        )}
      </div>
    </Modal>
  );
};

export default KeysScreen;
