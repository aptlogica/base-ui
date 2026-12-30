import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import PublicGuidePage from '../PublicGuidePage';

describe('PublicGuidePage', () => {
  it('shows the guide without an account, and no buttons to screens a visitor can\'t open', () => {
    render(<MemoryRouter><PublicGuidePage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'SDK documentation' })).toHaveAttribute('href', '/guide/sdk');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('guide for app builders');
    expect(screen.getByRole('button', { name: 'Your first app' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open this screen' })).toBeNull();
  });
});
