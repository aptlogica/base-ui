// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import type { BaseApiStatus } from '../../../service/clientService';
import { Badge, Card, CopyButton, Screen, formatDateTime } from './ui';

const OnOff: React.FC<{ on: boolean }> = ({ on }) => <Badge tone={on ? 'green' : 'gray'}>{on ? 'On' : 'Off'}</Badge>;

// Developer › API status: what workspace maintainers see in place of Overview. Nothing here can be changed.
const ApiStatusScreen: React.FC<{ api: BaseApiStatus }> = ({ api }) => {
  const rows: [string, React.ReactNode][] = [['API', <OnOff on={api.enabled} />]];
  if (api.base_path) {
    rows.push([
      'Address',
      <span className="inline-flex items-center gap-1 font-mono text-xs break-all">
        {api.base_path} <CopyButton text={api.base_path} label="Copy address" />
      </span>,
    ]);
  }
  if (api.enabled_at) rows.push(['Turned on', formatDateTime(api.enabled_at)]);
  if (api.settings) {
    rows.push(['Base management', <OnOff on={api.settings.base_management.enabled} />]);
    if (api.settings.user_management) rows.push(['User management', <OnOff on={api.settings.user_management.enabled} />]);
  }
  return (
    <Screen title="API status" intro="View only. Owners and co-owners turn the API on and manage its keys, login and access rules.">
      <Card>
        <dl className="grid grid-cols-[10rem_1fr] items-center gap-x-4 gap-y-3 text-sm">
          {rows.map(([label, value]) => (
            <React.Fragment key={label}>
              <dt className="text-secondary">{label}</dt>
              <dd className="text-primary">{value}</dd>
            </React.Fragment>
          ))}
        </dl>
      </Card>
    </Screen>
  );
};

export default ApiStatusScreen;
