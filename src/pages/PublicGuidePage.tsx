// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { Link } from 'react-router-dom';
import UserGuide from './developer/screens/UserGuide';
import { SDK_DOCS_PATH } from './developer/sdkDocs/paths';
import { linkClass } from './developer/screens/ui';
import { DocsPage, docsPageMain } from '../components/platform/docs/DocsLayout';

/** The path of the guide, which opens without an account: it holds no data of any base */
export const PUBLIC_GUIDE_PATH = '/guide';

// The Developer guide for people without a SereniBase account, such as an outside frontend developer
const PublicGuidePage: React.FC = () => (
  <DocsPage
    title="SereniBase guide for app builders"
    action={
      <Link to={SDK_DOCS_PATH} className={linkClass}>
        SDK documentation
      </Link>
    }
  >
    <main className={docsPageMain}>
      <UserGuide appLoginOn height={735} />
    </main>
  </DocsPage>
);

export default PublicGuidePage;
