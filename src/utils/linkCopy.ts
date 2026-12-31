// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

type LinkColumn = {
  uidt?: string | null;
  // Parsed column meta: entity_role and relation { type, with }
  config?: Record<string, any>;
};

// Whether a duplicated record gets the links of this field: only when a linked record can hold many links, as
// otherwise the original would lose them. The server decides what is saved (linkIsCopied); this is only for display.
export const isLinkCopied = ({ uidt, config }: LinkColumn): boolean => {
  if (uidt !== 'links') return false;
  const type = config?.relation?.type;
  return type === 'many-to-many' || (type === 'has-many' && config?.entity_role === 'target');
};

// The tables whose records change when a record with these fields is duplicated
export const copiedLinkTableIds = (columns: LinkColumn[]): string[] => [
  ...new Set(columns.filter(isLinkCopied).map(c => String(c.config?.relation?.with ?? '')).filter(Boolean)),
];
