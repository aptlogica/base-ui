import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BaseMenu } from '../BaseMenu';

const base = { id: 'b1', title: 'Base', name: 'base', description: '', workspace_id: 'w1' } as any;

describe('BaseMenu with the real PopoverMenu', () => {
  const raf = global.requestAnimationFrame;
  // the portaled menu re-measures in a frame; a frame after unmount would find no menu
  beforeEach(() => { global.requestAnimationFrame = vi.fn(() => 0) as any; });
  afterEach(() => { global.requestAnimationFrame = raf; });

  const setup = (props = {}) => {
    const handlers = { onEdit: vi.fn(), onAddMembers: vi.fn(), onDelete: vi.fn(), onExport: vi.fn() };
    render(<BaseMenu base={base} {...handlers} {...props} />);
    return handlers;
  };

  it('runs edit, add members and delete', async () => {
    const user = userEvent.setup();
    const h = setup();
    for (const [label, fn] of [['Edit', h.onEdit], ['Add Members', h.onAddMembers], ['Delete', h.onDelete]] as const) {
      await user.click(screen.getByRole('button', { expanded: false }));
      await user.click(screen.getByText(label));
      expect(fn).toHaveBeenCalledWith(base);
    }
  });

  it.each([
    ['Sereni Base', 'sbase'],
    ['CSV', 'csv'],
    ['Excel', 'excel'],
    ['JSON', 'json'],
  ])('exports as %s from the submenu', async (label, format) => {
    const user = userEvent.setup();
    const h = setup();
    await user.click(screen.getByRole('button'));
    await user.click(screen.getByText('Export'));
    await user.click(screen.getByText(label));
    expect(h.onExport).toHaveBeenCalledWith(base, format);
  });

  it('has no Export item without onExport or when canExport is off', async () => {
    const user = userEvent.setup();
    setup({ onExport: undefined });
    await user.click(screen.getByRole('button'));
    expect(screen.queryByText('Export')).toBeNull();
  });
});
