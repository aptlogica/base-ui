// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { getApiOrigin, type BaseApiStatus } from '../../../service/clientService';
import { Badge, Card, CopyButton, Screen, formatDateMinute } from './ui';

const OnOff: React.FC<{ on: boolean }> = ({ on }) => <Badge tone={on ? 'green' : 'gray'}>{on ? 'On' : 'Off'}</Badge>;

// Developer › API status: what workspace maintainers see in place of Overview. Nothing here can be changed.
const ApiStatusScreen: React.FC<{ api: BaseApiStatus }> = ({ api }) => {
  const rows: [string, React.ReactNode][] = [['API', <OnOff on={api.enabled} />]];
  if (api.base_path) {
    const address = `${getApiOrigin()}${api.base_path}`;
    rows.push([
      'Address',
      <span className="inline-flex items-center gap-1">
        <code className="font-mono wrap-anywhere">{address}</code> <CopyButton text={address} label="Copy address" />
      </span>,
    ]);
  }
  if (api.enabled_at) rows.push(['Turned on', formatDateMinute(api.enabled_at)]);
  if (api.settings) {
    rows.push(['Base management API', <OnOff on={api.settings.base_management.enabled} />]);
    if (api.settings.user_management) rows.push(['User management API', <OnOff on={api.settings.user_management.enabled} />]);
  }
  return (
    <Screen title="API status" intro="View only. Owners and co-owners turn the API on and manage its keys, login and access rules.">
      <Card>
        <dl className="flex flex-col gap-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center gap-4 min-h-8">
              <dt className="w-[150px] shrink-0 text-secondary">{label}</dt>
              <dd className="min-w-0 text-primary">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Screen>
  );
};

export default ApiStatusScreen;
