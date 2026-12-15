// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { createLucideIcon } from 'lucide-react';

/**
 * The lucide icon "square-arrow-down-enter" (the import icon, the pair of square-arrow-up-exit). The installed lucide-react
 * (0.563) does not have it yet, so it is made here with the same paths; it can be replaced by the library's own once
 * lucide-react is upgraded.
 */
export const SquareArrowDownEnter = createLucideIcon('square-arrow-down-enter', [
  ['path', { d: 'M12 3v10', key: '1n19gb' }],
  ['path', { d: 'M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3', key: '1j78x9' }],
  ['path', { d: 'm8 9 4 4 4-4', key: 'vf92d7' }],
]);
