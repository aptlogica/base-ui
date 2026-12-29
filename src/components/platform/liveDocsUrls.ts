// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// The pages the API serves for a base, built from its real tables and fields
export const liveDocsUrls = (baseUrl: string) => ({
  swagger: `${baseUrl}/docs`,
  redoc: `${baseUrl}/redoc`,
  spec: `${baseUrl}/openapi.json`,
  postman: `${baseUrl}/postman.json`,
});
