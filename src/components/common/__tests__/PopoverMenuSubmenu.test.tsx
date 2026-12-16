import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PopoverMenu } from '../PopoverMenu';

const rect = (r: Partial<DOMRect>): DOMRect => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}), ...r }) as DOMRect;

describe('PopoverMenu submenus', () => {
  const child = vi.fn();
  const disabledChild = vi.fn();
  const items = [
    { label: 'Export', onClick: vi.fn(), children: [
      { label: 'CSV', onClick: child, icon: <i>c</i> },
      { label: 'Off', onClick: disabledChild, disabled: true },
    ] },
    { label: 'Locked', onClick: vi.fn(), disabled: true, children: [{ label: 'X', onClick: vi.fn() }] },
    { label: 'Delete', onClick: vi.fn(), danger: true, icon: <i>d</i> },
  ];

  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('opens and closes a submenu and runs a child', async () => {
    const user = userEvent.setup();
    render(<PopoverMenu trigger="open" items={items} />);
    await user.click(screen.getByText('open'));
    await user.click(screen.getByText('Export'));
    expect(screen.getByText('CSV')).toBeInTheDocument();
    await user.click(screen.getByText('Export'));
    expect(screen.queryByText('CSV')).toBeNull();
    await user.click(screen.getByText('Export'));
    await user.click(screen.getByText('Off'));
    expect(disabledChild).not.toHaveBeenCalled();
    await user.click(screen.getByText('CSV'));
    expect(child).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Export')).toBeNull();
  });

  it('places the submenu on the left when there is no room on the right', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'innerWidth', { value: 300, configurable: true });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect({ top: 20, left: 100, right: 280, width: 180, height: 100 }));
    render(<PopoverMenu trigger="open" items={items} />);
    await user.click(screen.getByText('open'));
    await user.click(screen.getByText('Export'));
    const sub = screen.getByText('CSV').closest('div.fixed') as HTMLElement;
    expect(sub.style.right).not.toBe('');
    expect(sub.style.left).toBe('');
  });

  it('places the submenu on the right when there is room', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect({ top: 20, left: 10, right: 190, width: 180, height: 100 }));
    render(<PopoverMenu trigger="open" items={items} />);
    await user.click(screen.getByText('open'));
    await user.click(screen.getByText('Export'));
    const sub = screen.getByText('CSV').closest('div.fixed') as HTMLElement;
    expect(sub.style.left).toBe('192px');
  });

  it('does not open a disabled submenu item', async () => {
    const user = userEvent.setup();
    render(<PopoverMenu trigger="open" items={items} />);
    await user.click(screen.getByText('open'));
    await user.click(screen.getByText('Locked'));
    expect(screen.queryByText('X')).toBeNull();
  });
});

describe('PopoverMenu portaled positioning', () => {
  const originalRaf = global.requestAnimationFrame;
  const items = [{ label: 'One', onClick: vi.fn() }, { label: 'Two', onClick: vi.fn() }];
  afterEach(() => { global.requestAnimationFrame = originalRaf; vi.restoreAllMocks(); });

  const open = async (align: 'left' | 'right' | 'auto', buttonRect: DOMRect, menuRect: DOMRect, viewport: [number, number]) => {
    Object.defineProperty(window, 'innerWidth', { value: viewport[0], configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: viewport[1], configurable: true });
    global.requestAnimationFrame = ((cb: FrameRequestCallback) => { cb(0); return 0; }) as any;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'BUTTON' && this.getAttribute('aria-haspopup') ? buttonRect : menuRect;
    });
    render(<PopoverMenu trigger="open" items={items} align={align} portaled />);
    await act(async () => { fireEvent.click(screen.getByText('open')); });
    return screen.getByText('One').closest('[data-popover-menu-portal]') as HTMLElement;
  };

  const b = (o: Partial<DOMRect>) => rect(o);

  it('aligns left and keeps the menu inside the viewport', async () => {
    const menu = await open('left', b({ top: 100, left: 5, right: 40, bottom: 130 }), b({ width: 200, height: 80 }), [1000, 800]);
    expect(menu.style.left).toBe('10px');
    expect(menu.style.top).toBe('138px');
  });

  it('aligns right and opens above when there is no room below', async () => {
    const menu = await open('right', b({ top: 700, left: 900, right: 950, bottom: 730 }), b({ width: 200, height: 150 }), [1000, 760]);
    expect(menu.style.left).toBe('750px');
    expect(menu.style.top).toBe('542px');
  });

  it('auto aligns right for a button on the right side, left otherwise', async () => {
    const right = await open('auto', b({ top: 10, left: 800, right: 900, bottom: 40 }), b({ width: 200, height: 80 }), [1000, 800]);
    expect(right.style.left).toBe('700px');
  });

  it('auto aligns left for a button on the left side', async () => {
    const left = await open('auto', b({ top: 10, left: 100, right: 150, bottom: 40 }), b({ width: 200, height: 80 }), [1000, 800]);
    expect(left.style.left).toBe('100px');
  });

  it('pulls a menu that overflows the right edge back inside', async () => {
    const menu = await open('left', b({ top: 10, left: 900, right: 950, bottom: 40 }), b({ width: 200, height: 80 }), [1000, 800]);
    expect(menu.style.left).toBe('790px');
  });

  it('pulls a menu that overflows the bottom back inside', async () => {
    const menu = await open('left', b({ top: 100, left: 10, right: 50, bottom: 130 }), b({ width: 200, height: 900 }), [1000, 800]);
    expect(parseInt(menu.style.top)).toBeLessThanOrEqual(10);
  });
});

describe('PopoverMenu non-portaled positioning', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens to the right and upwards when there is no room left or below', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 300, configurable: true });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.getAttribute('aria-haspopup') ? rect({ top: 250, bottom: 280, left: 350, right: 390 }) : rect({ width: 210, height: 100 });
    });
    render(<PopoverMenu trigger="open" items={[{ label: 'One', onClick: vi.fn() }]} />);
    await act(async () => { fireEvent.click(screen.getByText('open')); });
    const menu = screen.getByText('One').closest('div.absolute') as HTMLElement;
    expect(menu.className).toContain('right-0');
    expect(menu.className).toContain('bottom-full');
  });
});
