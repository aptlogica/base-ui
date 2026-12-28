// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { Lookup } from '../Lookup';

vi.mock('../../../../hooks/useLookupSourceColumn', () => ({
  useLookupSourceColumn: () => ({ data: { uidt: 'multiSelect', meta: { options: [] } }, isLoading: false }),
}));

vi.mock('../../../../hooks/useApi', () => ({
  useGetTenantUsers: () => ({ data: [] }),
}));

const originalOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');

const openedDropdown = () =>
  within(screen.getByPlaceholderText('Search...').closest('.fixed') as HTMLElement);

describe('Lookup of a multi-select column', () => {
  beforeAll(() => {
    // Wide enough for exactly one record
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 160 });
  });

  afterAll(() => {
    if (originalOffsetWidth) {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffsetWidth);
    }
  });

  it('opens from +N and shows every option when no record is hidden', () => {
    render(<Lookup value={[['op1', 'op2', 'op3', 'op4']]} />);
    expect(screen.queryByText('op3')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('+2'));

    const dropdown = openedDropdown();
    ['op1', 'op2', 'op3', 'op4'].forEach((option) => expect(dropdown.getByText(option)).toBeInTheDocument());
    expect(dropdown.queryByText(/^\+/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('+2'));
    expect(screen.queryByPlaceholderText('Search...')).not.toBeInTheDocument();
  });

  it('lists all options of both visible and hidden records', () => {
    render(<Lookup value={[['a1', 'a2', 'a3'], ['b1', 'b2', 'b3']]} />);

    fireEvent.click(screen.getByText('+1'));

    const dropdown = openedDropdown();
    ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].forEach((option) => expect(dropdown.getByText(option)).toBeInTheDocument());
  });
});
