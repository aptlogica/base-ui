// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { Link, useParams } from 'react-router-dom';
import ApiDocsView from '../components/platform/docs/ApiDocsView';
import { DocsPage } from '../components/platform/docs/DocsLayout';
import { linkClass } from './developer/screens/ui';

// The base API docs on a page of their own, for direct links.
// Route: /base/:baseId/developer/api-docs
const ApiDocsPage: React.FC = () => {
  const { baseId } = useParams();

  return (
    <DocsPage
      title="SereniBase API documentation"
      action={
        <Link to="/workspace" className={linkClass}>
          Back to home
        </Link>
      }
    >
      <main>
        <ApiDocsView baseId={baseId} />
      </main>
    </DocsPage>
  );
};

export default ApiDocsPage;
