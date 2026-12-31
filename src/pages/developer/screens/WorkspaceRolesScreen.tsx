// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useWorkspaceRoleMutations, useWorkspaceRoles } from '../../../hooks/useDeveloper';
import type { WorkspaceAppAuth, WorkspaceRole } from '../../../types/developer';
import { BaseScoped } from './BaseScoped';
import RulesScreen from './RulesScreen';
import { Badge, Button, ConfirmModal, Empty, ErrorNote, Field, Loading, Modal, Note, Screen, Tabs, bleedTableClass, iconButtonClass, inputClass, tableCardClass } from './ui';

type Tab = 'roles' | 'rules';

// Workspace Developer › Roles & rules: the workspace's one list of roles, and the rules of each base
const WorkspaceRolesScreen: React.FC<{ workspaceId: string; status: WorkspaceAppAuth }> = ({ workspaceId, status }) => {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'rules' ? 'rules' : 'roles';
  const setTab = (t: Tab) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.set('tab', t);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="flex flex-col">
      <div className="px-[clamp(12px,2vw,18px)] pt-6">
        <Tabs<Tab>
          tabs={[
            { key: 'roles', label: 'Roles' },
            { key: 'rules', label: 'Rules of each base' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {tab === 'roles' ? (
        <RolesList workspaceId={workspaceId} />
      ) : (
        <BaseScoped workspaceId={workspaceId} bases={status.bases} className="pt-5">
          {(baseId, base) => <RulesScreen baseId={baseId} workspaceId={workspaceId} status={base} />}
        </BaseScoped>
      )}
    </div>
  );
};

const RolesList: React.FC<{ workspaceId: string }> = ({ workspaceId }) => {
  const { data, isLoading, error, refetch } = useWorkspaceRoles(workspaceId);
  const m = useWorkspaceRoleMutations(workspaceId);
  const toast = useToast();
  const [editing, setEditing] = useState<{ role?: WorkspaceRole } | null>(null);
  const [deleting, setDeleting] = useState<WorkspaceRole | null>(null);
  const missing = (data?.roles ?? []).some((r) => r.missing.length > 0);
  const fail = (e: unknown) => toast.error((e as Error).message);

  return (
    <Screen
      title="Roles"
      intro="One list of roles for every base of the workspace. A new role is added to every app, without rules: set what it may do in each base on Rules of each base."
      actions={
        <>
          {missing && (
            <Button icon={<RefreshCw className="w-4 h-4" />} busy={m.sync.isPending} onClick={() => m.sync.mutate(undefined, { onSuccess: () => toast.success('Roles added where missing'), onError: fail })}>
              Sync
            </Button>
          )}
          <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setEditing({})}>
            New role
          </Button>
        </>
      }
    >
      {error && <ErrorNote error={error} onRetry={() => void refetch()} />}
      {data && data.unreachable.length > 0 && (
        <Note>The roles of {data.unreachable.map((b) => b.title).join(', ')} could not be read just now, so what is missing there isn’t shown.</Note>
      )}
      {isLoading ? (
        <Loading />
      ) : !data || data.roles.length === 0 ? (
        !error && (
          <Empty icon={<ShieldCheck className="w-5 h-5" />} title="No roles yet">
            Every signed-in user has Authenticated. Add roles to give some users more.
          </Empty>
        )
      ) : (
        <section className={`${tableCardClass} overflow-x-auto`}>
          <table className={`${bleedTableClass} min-w-[480px]`}>
            <thead>
              <tr>
                <th className="w-[28%]">Role</th>
                <th className="w-2/5">Description</th>
                <th className="w-[16%]">In every app</th>
                <th className="w-[16%]" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.roles.map((r) => (
                <tr key={r.name}>
                  <td>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-medium">{r.name}</span>
                      {r.default && <Badge tone="green">New users get this role</Badge>}
                    </div>
                  </td>
                  <td>{r.description || '—'}</td>
                  <td>
                    {r.missing.length === 0 ? (
                      <Badge tone="green">Yes</Badge>
                    ) : (
                      <Badge tone="amber">Missing in {r.missing.map((b) => b.title).join(', ')}</Badge>
                    )}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <button type="button" aria-label={`Edit ${r.name}`} className={iconButtonClass} onClick={() => setEditing({ role: r })}>
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button type="button" aria-label={`Delete ${r.name}`} className={`${iconButtonClass} hover:text-red-600`} onClick={() => setDeleting(r)}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {editing && <RoleModal workspaceId={workspaceId} role={editing.role} onClose={() => setEditing(null)} />}
      <ConfirmModal
        isOpen={!!deleting}
        title={`Delete role ${deleting?.name ?? ''}?`}
        message="It is deleted in every app, with its rules. Users who have it lose the access it gives, on their next request."
        confirmLabel="Delete role"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          const gone = deleting;
          setDeleting(null);
          if (gone) m.remove.mutate(gone.name, { onSuccess: () => toast.success(`Role ${gone.name} deleted`), onError: fail });
        }}
      />
    </Screen>
  );
};

const RoleModal: React.FC<{ workspaceId: string; role?: WorkspaceRole; onClose: () => void }> = ({ workspaceId, role, onClose }) => {
  const m = useWorkspaceRoleMutations(workspaceId);
  const toast = useToast();
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const busy = m.create.isPending || m.update.isPending;
  const n = name.trim();

  const submit = () => {
    const done = {
      onSuccess: () => {
        toast.success(role ? `Role ${n} saved` : `Role ${n} added to every app`);
        onClose();
      },
      onError: (e: unknown) => toast.error((e as Error).message),
    };
    if (role) m.update.mutate({ role: role.name, name: n !== role.name ? n : undefined, description: description.trim() }, done);
    else m.create.mutate({ name: n, description: description.trim() || undefined }, done);
  };

  return (
    <Modal
      open
      size="sm"
      title={role ? 'Edit role' : 'New role'}
      subtitle={role ? 'Its users and rules are kept. Code that uses the old name must change too.' : 'Added to every app of the workspace, without rules.'}
      icon={<ShieldCheck />}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={!n || n.length > 40} onClick={submit}>
            {role ? 'Save' : 'Add role'}
          </Button>
        </>
      }
    >
        <Field label="Name *" hint="Up to 40 characters. Anonymous and Authenticated are taken.">
          <input autoFocus aria-label="Role name" className={inputClass} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description">
          <input aria-label="Role description" className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
    </Modal>
  );
};

export default WorkspaceRolesScreen;
