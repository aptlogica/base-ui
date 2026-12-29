// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { AppAuthStatus } from '../../types/developer';

export const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || window.location.origin;

/** The base's API address. Its docs (sereni-base internal/platform/docs_page.go) are below it: see useDocsUrls. */
export const apiBaseUrl = (status: AppAuthStatus) => `${API_BASE_URL}${status.api.base_path ?? `/api/v1/${status.api.public_id ?? ''}`}`;
