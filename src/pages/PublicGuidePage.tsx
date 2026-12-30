// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { Link } from 'react-router-dom';
import UserGuide from './developer/screens/UserGuide';
import { SDK_DOCS_PATH } from './developer/sdkDocs/paths';
import { linkClass } from './developer/screens/ui';

/** The path of the guide, which opens without an account: it holds no data of any base */
export const PUBLIC_GUIDE_PATH = '/guide';

// The Developer guide for people without a SereniBase account, such as an outside frontend developer
const PublicGuidePage: React.FC = () => (
  <main className="h-screen overflow-y-auto bg-main text-text">
    <div className="mx-auto flex max-w-[70rem] flex-col gap-6 px-6 py-10">
      <header>
        <h1 className="text-2xl font-semibold text-primary">SereniBase guide for app builders</h1>
        <p className="mt-1 text-sm text-secondary">
          How to connect a website, an app or a server to a base. Ask the owner of the base for its address and a public key.{' '}
          <Link to={SDK_DOCS_PATH} className={linkClass}>SDK documentation</Link>
        </p>
      </header>
      <UserGuide appLoginOn />
    </div>
  </main>
);

export default PublicGuidePage;
