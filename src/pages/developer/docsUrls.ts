// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { AppAuthStatus } from '../../types/developer';

export const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || window.location.origin;

// The base API serves its own docs, generated from the base's tables and fields (sereni-base
// internal/platform/docs_page.go): /docs is Swagger UI, /redoc is ReDoc, /openapi.json is the spec and
// /postman.json the same spec as a Postman collection.
export const docsUrls = (status: AppAuthStatus) => {
  const base = `${API_BASE_URL}${status.api.base_path ?? `/api/v1/${status.api.public_id ?? ''}`}`;
  return { base, swagger: `${base}/docs`, redoc: `${base}/redoc`, spec: `${base}/openapi.json`, postman: `${base}/postman.json` };
};
