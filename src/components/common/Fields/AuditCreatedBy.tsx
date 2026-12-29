// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React from "react";
import { AuditUser } from './AuditUser';

interface AuditCreatedByProps {
  value?: unknown;
  placeholder?: string;
}

export const AuditCreatedBy: React.FC<AuditCreatedByProps> = ({
  value,
  placeholder = "Created by...",
}) => {
  return <AuditUser value={value} placeholder={placeholder} />;
};
