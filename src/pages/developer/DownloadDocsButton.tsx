// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { downloadTextContent } from '../../components/modals/importer/importDownload';
import type { AppAuthStatus } from '../../types/developer';
import { docsUrls } from './docsUrls';
import { Button } from './screens/ui';

// "Sales CRM" -> sales-crm-developer-docs.md; a title without letters or digits leaves only the ending
export const docsFileName = (title: string) =>
  [...(title.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []), 'developer-docs'].join('-') + '.md';

// Downloads the User guide, the Developer guide and the API reference as one Markdown file
const DownloadDocsButton: React.FC<{ status: AppAuthStatus }> = ({ status }) => {
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const download = async () => {
    setBusy(true);
    try {
      // Loaded only when it is used
      const { docsMarkdown } = await import('./docsMarkdown');
      const text = docsMarkdown({ title: status.base_title, baseUrl: docsUrls(status).base });
      downloadTextContent(text, docsFileName(status.base_title));
    } catch {
      toast.error('The documentation could not be downloaded. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      icon={<Download className="w-4 h-4" />}
      busy={busy}
      onClick={() => void download()}
      title="User guide, Developer guide and API reference in one Markdown file"
    >
      Download .md
    </Button>
  );
};

export default DownloadDocsButton;
