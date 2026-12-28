// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from 'react';
import { Edit, Users, Trash2, MoreVertical, Download, Database, FileText, FileSpreadsheet, FileJson, Code2 } from 'lucide-react';
import { SquareArrowUpExit } from './SquareArrowUpExit';
import { PopoverMenu } from './PopoverMenu';
import type { Base } from '../../types/api.types';

export type BaseExportFormat = 'sbase' | 'csv' | 'excel' | 'json';

interface BaseMenuProps {
  base: Base;
  onEdit: (base: Base) => void;
  onAddMembers: (base: Base) => void;
  onDelete: (base: Base) => void;
  onExport?: (base: Base, format: BaseExportFormat) => void;
  /** Opens the base's Developer section; shown only with canOpenDeveloper (owners, co-owners and maintainers) */
  onOpenDeveloper?: (base: Base) => void;
  canOpenDeveloper?: boolean;
  canExport?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canAddMembers?: boolean;
  align?: 'left' | 'right'
}

export const BaseMenu: React.FC<BaseMenuProps> = ({
  base,
  onEdit,
  onAddMembers,
  onDelete,
  onExport,
  onOpenDeveloper,
  canOpenDeveloper = false,
  canExport = true,
  canEdit = true,
  canDelete = true,
  canAddMembers = true,
  align = "right"
}) => {
  const menuItems = [
    ...(canEdit ? [{
      label: 'Edit',
      icon: <Edit className="w-5 h-5 text-gray-500" />,
      onClick: () => onEdit(base),
    }] : []),
    ...(canAddMembers ? [{
      label: 'Add Members',
      icon: <Users className="w-5 h-5 text-gray-500" />,
      onClick: () => onAddMembers(base),
    }] : []),
    ...(canExport && onExport ? [{
      label: 'Export',
      icon: <SquareArrowUpExit className="w-5 h-5 text-gray-500" />,
      onClick: () => undefined,
      children: [
        { label: 'Sereni Base', icon: <img src="/assets/sereni-logo.svg" alt="" className="w-4 h-4 object-contain" />, onClick: () => onExport(base, 'sbase') },
        { label: 'CSV', icon: <img src="/assets/csv.png" alt="" className="w-4 h-4 object-contain" />, onClick: () => onExport(base, 'csv') },
        { label: 'Excel', icon: <img src="/assets/docx.png" alt="" className="w-4 h-4 object-contain" />, onClick: () => onExport(base, 'excel') },
        { label: 'JSON', icon: <img src="/assets/json.png" alt="" className="w-4 h-4 object-contain" />, onClick: () => onExport(base, 'json') },
      ],
    }] : []),
    ...(canOpenDeveloper && onOpenDeveloper ? [{
      label: 'Developer',
      icon: <Code2 className="w-5 h-5 text-gray-500" />,
      onClick: () => onOpenDeveloper(base),
    }] : []),
    ...(canDelete ? [{
      label: 'Delete',
      icon: <Trash2 className="w-5 h-5 text-red-600" />,
      onClick: () => onDelete(base),
      danger: true,
    }] : []),
  ];

  return (
    <PopoverMenu
      align={align}
      portaled={true}
      trigger={<MoreVertical className="w-4 h-4 text-gray-500" />}
      items={menuItems}
    />
  );
};

