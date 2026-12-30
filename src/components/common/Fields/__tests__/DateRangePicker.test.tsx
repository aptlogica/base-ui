import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { DateRangePicker } from '../DateRangePicker';

const pad2 = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const addDays = (base: Date, delta: number) => {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return d;
};

describe('DateRangePicker', () => {
  let mockOnChange: ReturnType<typeof vi.fn>;
  const today = new Date();
  const todayISO = isoOf(today);

  beforeEach(() => {
    mockOnChange = vi.fn();
    vi.clearAllMocks();
  });

  describe('Trigger display', () => {
    it('shows a placeholder when no value is set', () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      expect(screen.getByRole('button', { name: /select dates/i })).toBeInTheDocument();
    });

    it('shows a single formatted date when from and to match', () => {
      render(<DateRangePicker value={{ from: '2026-01-15', to: '2026-01-15' }} onChange={mockOnChange} />);
      expect(screen.getByRole('button', { name: /jan 15, 2026/i })).toBeInTheDocument();
    });

    it('shows a formatted range when from and to differ', () => {
      render(<DateRangePicker value={{ from: '2026-01-01', to: '2026-01-31' }} onChange={mockOnChange} />);
      expect(screen.getByText(/jan 1, 2026.*jan 31, 2026/i)).toBeInTheDocument();
    });

    it('clears the value directly from the trigger without opening the picker', async () => {
      render(<DateRangePicker value={{ from: '2026-01-01', to: '2026-01-31' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByLabelText(/clear date range/i));
      expect(mockOnChange).toHaveBeenCalledWith({ from: '', to: '' });
      expect(screen.queryByText(/select date/i)).not.toBeInTheDocument();
    });
  });

  describe('Opening the picker', () => {
    it('opens the dual-calendar popover with presets on click', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));

      expect(screen.getByText('Select date')).toBeInTheDocument();
      expect(screen.getByText('Today')).toBeInTheDocument();
      expect(screen.getByText('Yesterday')).toBeInTheDocument();
      expect(screen.getByText('Last 7 days')).toBeInTheDocument();
      expect(screen.getByText('Last 15 days')).toBeInTheDocument();
      expect(screen.getByText('Last 30 days')).toBeInTheDocument();
      expect(screen.getByText('Apply')).toBeInTheDocument();
      expect(screen.getByText('Cancel')).toBeInTheDocument();
    });

    it('disables Apply until a day or preset is picked', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));
      expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    });
  });

  describe('Presets', () => {
    it('applies the "Today" preset', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));
      await userEvent.click(screen.getByText('Today'));
      await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(mockOnChange).toHaveBeenCalledWith({ from: todayISO, to: todayISO });
    });

    it('applies the "Last 7 days" preset', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));
      await userEvent.click(screen.getByText('Last 7 days'));
      await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(mockOnChange).toHaveBeenCalledWith({ from: isoOf(addDays(today, -6)), to: todayISO });
    });
  });

  describe('Picking days on the calendar', () => {
    it('applies a single day when only one day is clicked', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));

      // Today's cell always exists in the left (current) month; it is the first match.
      const todayDay = String(today.getDate());
      const dayButtons = screen.getAllByRole('button', { name: new RegExp(`^${todayDay}$`) });
      await userEvent.click(dayButtons[0]);
      await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(mockOnChange).toHaveBeenCalledWith({ from: todayISO, to: todayISO });
    });

    it('applies a range spanning the left and right calendar months', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));

      const todayDay = String(today.getDate());
      const startButtons = screen.getAllByRole('button', { name: new RegExp(`^${todayDay}$`) });
      await userEvent.click(startButtons[0]); // left (current) month, today

      // "5" exists in both visible months; the second match is the right (next) month.
      const endButtons = screen.getAllByRole('button', { name: /^5$/ });
      await userEvent.click(endButtons[endButtons.length - 1]);
      await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

      const rightMonth = new Date(today.getFullYear(), today.getMonth() + 1, 5);
      expect(mockOnChange).toHaveBeenCalledWith({ from: todayISO, to: isoOf(rightMonth) });
    });
  });

  describe('Cancel', () => {
    it('discards the in-progress pick and does not call onChange', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));
      await userEvent.click(screen.getByText('Today'));
      await userEvent.click(screen.getByText('Cancel'));

      expect(mockOnChange).not.toHaveBeenCalled();
      expect(screen.queryByText('Select date')).not.toBeInTheDocument();
    });
  });

  describe('Placement', () => {
    const panel = () => document.querySelector('div.fixed.z-\\[9999\\]') as HTMLElement;

    it('stops at the left edge of the page content, so it does not cover the sidebar', async () => {
      const main = document.createElement('main');
      main.getBoundingClientRect = () => ({ left: 290, right: 1000, top: 0, bottom: 600, width: 710, height: 600, x: 290, y: 0, toJSON: () => ({}) });
      document.body.appendChild(main);
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));
      expect(parseFloat(panel().style.left)).toBeGreaterThanOrEqual(298);
      main.remove();
    });

    it('stops at the left edge of the dialog it is in, not of the page content', async () => {
      const box = (left: number) => () => ({ left, right: 1580, top: 0, bottom: 600, width: 1580 - left, height: 600, x: left, y: 0, toJSON: () => ({}) });
      const main = document.createElement('main');
      main.getBoundingClientRect = box(290);
      document.body.appendChild(main);
      render(<dialog open data-testid="dialog"><DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} /></dialog>);
      screen.getByTestId('dialog').getBoundingClientRect = box(340);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));
      expect(parseFloat(panel().style.left)).toBe(348);
      main.remove();
    });

    it('is not held back when the page has no content area', async () => {
      render(<DateRangePicker value={{ from: '', to: '' }} onChange={mockOnChange} />);
      await userEvent.click(screen.getByRole('button', { name: /select dates/i }));
      expect(parseFloat(panel().style.left)).toBeLessThan(298);
    });
  });
});
