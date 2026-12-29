// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from "react";
import { AuditUser } from './AuditUser';

interface AuditLastModifiedByProps {
  value?: unknown;
  placeholder?: string;
}

export const AuditLastModifiedBy: React.FC<AuditLastModifiedByProps> = ({
  value,
  placeholder = "Last Modified by...",
}) => {
  return <AuditUser value={value} placeholder={placeholder} />;
};
