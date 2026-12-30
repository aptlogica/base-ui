// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { lazy, Suspense, useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { SDK_DOCS_PATH } from './developer/sdkDocs/paths';
import { Loading, linkClass } from './developer/screens/ui';
import { PUBLIC_GUIDE_PATH } from './PublicGuidePage';

const SdkDocs = lazy(() => import('./developer/sdkDocs/SdkDocs'));

// The SDK documentation for people without a SereniBase account. Every page has an address of its own.
// Route: /guide/sdk/:language?/:page?#heading
const PublicSdkDocsPage: React.FC = () => {
  const { language, page } = useParams();
  const { hash, key } = useLocation();
  const navigate = useNavigate();
  // The key changes with each visit, so choosing the same heading again scrolls to it again
  const location = useMemo(() => ({ language, page, hash: decodeURIComponent(hash.slice(1)) || undefined, key }), [language, page, hash, key]);

  return (
    <main className="h-screen overflow-y-auto bg-main text-text">
      <div className="mx-auto flex max-w-[90rem] flex-col gap-6 px-6 py-10">
        <header>
          <h1 className="text-2xl font-semibold text-primary">SereniBase SDK documentation</h1>
          <p className="mt-1 text-sm text-secondary">
            How to use a base from your own website, app or server. Ask the owner of the base for its address and a public key.{' '}
            <Link to={PUBLIC_GUIDE_PATH} className={linkClass}>Guide for app builders</Link>
          </p>
        </header>
        <Suspense fallback={<Loading />}>
          <SdkDocs
            location={location}
            onLocation={(to) => navigate(`${SDK_DOCS_PATH}/${to.language}/${to.page}${to.hash ? `#${encodeURIComponent(to.hash)}` : ''}`)}
          />
        </Suspense>
      </div>
    </main>
  );
};

export default PublicSdkDocsPage;
