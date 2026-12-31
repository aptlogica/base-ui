// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { useToast } from '../../../components/common/Toast';
import { useAppAccessImpact, useChangeAppAccess } from '../../../hooks/useDeveloper';
import type { AppAccess, AppAccessJob } from '../../../types/developer';
import { Button, Card, ChoiceCard, ErrorNote, Modal, Note, bleedTableClass } from './ui';

// App access (Login settings › Sign-in & security): which of the workspace's app users may use each app. It is
// saved on its own, not with Save changes: a stricter value can lock people out, so it is confirmed first.

const CHOICES: { value: AppAccess; label: string; hint: string; unavailable?: string }[] = [
  { value: 'every_app', label: 'Every app', hint: 'Every user of the workspace can sign in to every app.' },
  {
    value: 'with_role',
    label: 'Only apps where the user has a role',
    hint: 'Users can sign in to an app where they have a role or were given access. Works while the workspace has fewer than 20 roles.',
  },
  { value: 'chosen', label: 'Only apps the user was given', hint: 'Users can sign in only to the apps you give them on App users, or the app they signed up in.' },
];

const strictness: Record<AppAccess, number> = { every_app: 0, with_role: 1, chosen: 2 };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const AppAccessCard: React.FC<{ baseId: string; workspaceId: string; value: AppAccess; job?: AppAccessJob }> = ({ baseId, workspaceId, value, job }) => {
  const [asked, setAsked] = useState<AppAccess | null>(null);
  const running = job?.state === 'running';
  return (
    <Card title="App access" intro="Which app users may use each app of this workspace. A user without access gets “You don’t have access to this app” at sign-in.">
      <div className="flex flex-col gap-2.5">
        {CHOICES.map((c) => (
          <ChoiceCard
            key={c.value}
            name="app-access"
            label={c.label}
            hint={c.unavailable ? `${c.hint} ${c.unavailable}` : c.hint}
            checked={value === c.value}
            disabled={!!c.unavailable || running}
            onSelect={() => c.value !== value && setAsked(c.value)}
          />
        ))}
      </div>
      {job && <JobNote job={job} onRetry={() => setAsked(job.target)} />}
      {asked && (
        <ChangeModal baseId={baseId} workspaceId={workspaceId} from={value} to={asked} onClose={() => setAsked(null)} />
      )}
    </Card>
  );
};

const JobNote: React.FC<{ job: AppAccessJob; onRetry: () => void }> = ({ job, onRetry }) => {
  const target = CHOICES.find((c) => c.value === job.target)?.label ?? job.target;
  if (job.state === 'running')
    return (
      <Note tone="blue" icon={<Loader2 className="w-4 h-4 shrink-0 animate-spin" />}>
        Giving current users access to every app ({plural(job.users, 'user')} so far). App access changes to “{target}” when it is done.
      </Note>
    );
  if (job.state === 'failed')
    return (
      <Note action={<Button onClick={onRetry}>Try again</Button>}>
        Giving current users access stopped after {plural(job.users, 'user')}: {job.error || 'the login service could not be reached'}. App access was not changed.
      </Note>
    );
  return null;
};

const ChangeModal: React.FC<{ baseId: string; workspaceId: string; from: AppAccess; to: AppAccess; onClose: () => void }> = ({
  baseId,
  workspaceId,
  from,
  to,
  onClose,
}) => {
  const stricter = strictness[to] > strictness[from];
  const impact = useAppAccessImpact(workspaceId, stricter ? to : null);
  const change = useChangeAppAccess(baseId, workspaceId);
  const toast = useToast();
  const label = CHOICES.find((c) => c.value === to)?.label ?? to;

  const apply = (giveCurrentUsersAccess: boolean) =>
    change.mutate(
      { value: to, giveCurrentUsersAccess },
      {
        onSuccess: () => {
          toast.success(giveCurrentUsersAccess ? 'Giving current users access. App access changes when that is done.' : `App access is now “${label}”`);
          onClose();
        },
        onError: (e) => toast.error((e as Error).message),
      },
    );

  const data = impact.data;
  const nobodyLoses = !!data && data.lose_some === 0;
  const atLeast = data?.partial ? 'at least ' : '';
  return (
    <Modal
      open
      danger={stricter && !nobodyLoses}
      icon={<KeyRound />}
      title={`Change App access to “${label}”?`}
      subtitle={stricter ? 'Users without access are signed out of that app at their next request.' : 'More users will be able to sign in to your apps.'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {stricter && !nobodyLoses ? (
            <>
              <Button variant="danger" busy={change.isPending} disabled={!data} onClick={() => apply(false)}>
                Change now
              </Button>
              <Button variant="primary" busy={change.isPending} disabled={!data} onClick={() => apply(true)}>
                Give current users access, then change
              </Button>
            </>
          ) : (
            <Button variant="primary" busy={change.isPending} disabled={stricter && !data} onClick={() => apply(false)}>
              Change
            </Button>
          )}
        </>
      }
    >
      {!stricter && <p className="text-sm text-secondary">Every user of the workspace will be able to sign in to every app. Access you gave users is kept, in case you change back.</p>}
      {stricter && impact.isLoading && (
        <p className="flex items-center gap-2 text-sm text-secondary">
          <Loader2 className="w-4 h-4 animate-spin" /> Counting who would lose access…
        </p>
      )}
      {stricter && impact.error && <ErrorNote error={impact.error} onRetry={() => void impact.refetch()} />}
      {stricter && data && (
        <div className="flex flex-col gap-4 text-sm">
          {nobodyLoses ? (
            <p className="text-secondary">Nobody loses access: every user already has access to the apps they would need.</p>
          ) : (
            <>
              <p className="text-primary">
                {atLeast}
                <b>{plural(data.lose_some, 'user')}</b> would lose access to at least one app
                {data.lose_all > 0 && (
                  <>
                    , and {atLeast}
                    <b>{plural(data.lose_all, 'user')}</b> to every app
                  </>
                )}
                .
              </p>
              <div className="overflow-x-auto">
                <table className={bleedTableClass}>
                  <thead>
                    <tr>
                      <th className="w-3/5">App</th>
                      <th className="w-2/5 text-right">Who loses access</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.apps.map((a) => (
                      <tr key={a.base_id}>
                        <td>{a.title}</td>
                        <td className="text-right">
                          {a.lose > 0 ? <span className="text-red-700">{`${atLeast}${plural(a.lose, 'user')} lose access`}</span> : 'Nobody loses access'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-secondary">
                “Give current users access, then change” gives every current user access to every app first, in the background, and then changes the setting: nobody is
                locked out, and new users start without access.
              </p>
            </>
          )}
          {data.partial && <p className="text-xs text-gray-600">The first {data.users.toLocaleString()} users were counted.</p>}
        </div>
      )}
    </Modal>
  );
};
