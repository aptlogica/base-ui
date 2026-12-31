// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { ExternalLink } from 'lucide-react';
import { buttonClass } from '../../pages/developer/screens/ui';

// Opens the base's Swagger UI and ReDoc pages in a new tab
const LiveDocsLinks: React.FC<Readonly<{ urls: { swagger: string; redoc: string } }>> = ({ urls }) => {
  return (
    <div className="flex flex-wrap gap-3">
      <a href={urls.swagger} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
        <ExternalLink className="w-4 h-4" />
        Open Swagger UI
      </a>
      <a href={urls.redoc} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
        <ExternalLink className="w-4 h-4" />
        Open ReDoc
      </a>
    </div>
  );
};

export default LiveDocsLinks;
