// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { ImportSbaseModal } from './ImportSbaseModal';
import type { ExistingItem } from '../../utils/nameValidation';

interface ImportCsvModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  existingBases?: ExistingItem[];
  /** Called once the new base exists */
  onImported: (job: any) => void;
  /** Shows a back arrow on the file step, to go back to the choice of what to import */
  onBack?: () => void;
}

/**
 * The one CSV import: ImportSbaseModal (format csv), the background import job API. It takes one .csv, several .csv files
 * or a .zip of .csv files, so a single file needs no separate flow.
 */
export const ImportCsvModal: React.FC<ImportCsvModalProps> = ({ isOpen, onClose, workspaceId, existingBases, onImported, onBack }) => {
  if (!isOpen) return null;

  return (
    <ImportSbaseModal
      isOpen
      format="csv"
      csvDialog
      workspaceId={workspaceId}
      existingBases={existingBases}
      onClose={onClose}
      onImported={onImported}
      onBack={onBack}
    />
  );
};
