// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Download, Loader2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { PrivateRoute } from '../auth/PrivateRoute';
import { downloadExportJob } from '../service/baseExportService';
import { forgetReturnPath, rememberReturnPath } from '../utils/returnPath';

/** The page the "export ready" email links to: downloads the file of an export of the signed-in user */
export const ExportDownload: React.FC = () => {
  const { jobId = '' } = useParams();
  const [state, setState] = useState<'loading' | 'done' | 'failed'>('loading');
  const [error, setError] = useState('');
  const startedFor = useRef('');

  const download = useCallback(async () => {
    setState('loading');
    try {
      await downloadExportJob(jobId);
      setState('done');
    } catch (e) {
      setError((e as Error).message);
      setState('failed');
    }
  }, [jobId]);

  useEffect(() => {
    if (startedFor.current === jobId) return; // effects run twice in development
    startedFor.current = jobId;
    void download();
  }, [jobId, download]);

  return (
    <main className="min-h-dvh flex items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border bg-(--color-card) p-8 text-center" role="status">
        <div className="mx-auto mb-4 w-fit text-gray-500">
          {state === 'loading' && <Loader2 className="h-8 w-8 animate-spin" />}
          {state === 'done' && <CheckCircle2 className="h-8 w-8 text-green-600" />}
          {state === 'failed' && <Download className="h-8 w-8" />}
        </div>
        <h1 className="text-lg font-semibold text-primary">
          {state === 'loading' && 'Downloading your export…'}
          {state === 'done' && 'Your export is downloaded'}
          {state === 'failed' && 'The export was not downloaded'}
        </h1>
        <p className="mt-2 text-sm text-secondary">
          {state === 'loading' && 'A large export can take a few minutes. Keep this page open.'}
          {state === 'done' && 'Look in the downloads of your browser.'}
          {state === 'failed' && `${error}. Sign in as the user who made the export; exports also expire after a while.`}
        </p>
        {state !== 'loading' && (
          <div className="mt-6 flex items-center justify-center gap-4 text-sm font-medium">
            <button type="button" className="rounded-xl border px-4 py-2 text-primary hover:bg-gray-50" onClick={() => void download()}>
              {state === 'done' ? 'Download again' : 'Try again'}
            </button>
            <Link to="/workspace" className="text-secondary hover:underline">
              Go to my workspace
            </Link>
          </div>
        )}
      </div>
    </main>
  );
};

/** The route: asks to log in first, and comes back here afterwards */
const ExportDownloadPage: React.FC = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    if (user) forgetReturnPath();
    else rememberReturnPath(pathname);
  }, [user, pathname]);

  return (
    <PrivateRoute>
      <ExportDownload />
    </PrivateRoute>
  );
};

export default ExportDownloadPage;
