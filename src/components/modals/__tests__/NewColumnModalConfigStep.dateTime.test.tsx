import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { renderDateTimeConfigStep } from '../NewColumnModalConfigStep.dateTime';

vi.mock('../NewColumnModalConfigStep', () => ({
  renderDescriptionToggle: () => <div data-testid="description-toggle" />,
}));
vi.mock('../FieldFormatSelectors', () => ({
  DateFormatSelect: ({ onChange }: any) => <button onClick={() => onChange('DD/MM/YYYY')}>format</button>,
}));
vi.mock('../../../components/common/Fields', () => ({
  DateField: ({ onChange }: any) => <button onClick={() => onChange('2024-01-02')}>date-field</button>,
  Year: ({ onChange }: any) => (
    <div>
      <button onClick={() => onChange(2020)}>year-num</button>
      <button onClick={() => onChange('')}>year-empty</button>
      <button onClick={() => onChange('2021')}>year-str</button>
      <button onClick={() => onChange('abc')}>year-bad</button>
    </div>
  ),
  Time: ({ onChange }: any) => <button onClick={() => onChange('10:00')}>time-field</button>,
}));
vi.mock('../../../utils/helpers', () => ({ convertDateFormat: (d: string) => `fmt:${d}` }));

const props = () => ({
  dateFormat: 'YYYY-MM-DD', setDateFormat: vi.fn(),
  showDateDefault: true, setShowDateDefault: vi.fn(), dateDefault: '2024-01-01', setDateDefault: vi.fn(),
  showDescription: false, setShowDescription: vi.fn(), description: '', setDescription: vi.fn(),
  showYearDefault: true, setShowYearDefault: vi.fn(), yearDefault: 2020, setYearDefault: vi.fn(),
  hourFormat: '12', setHourFormat: vi.fn(),
  showTimeDefault: true, setShowTimeDefault: vi.fn(), timeDefault: '', setTimeDefault: vi.fn(),
});

describe('renderDateTimeConfigStep', () => {
  let p: ReturnType<typeof props>;
  beforeEach(() => { p = props(); });

  it('renders a date field with a default, ignoring an empty value', () => {
    render(<div>{renderDateTimeConfigStep({ ...p, selectedType: { key: 'date' } })}</div>);
    fireEvent.click(screen.getByText('format'));
    expect(p.setDateFormat).toHaveBeenCalledWith('DD/MM/YYYY');
    fireEvent.click(screen.getByText('date-field'));
    expect(p.setDateDefault).toHaveBeenCalledWith('2024-01-02');
    fireEvent.click(screen.getByRole('button', { name: /Set default value/ }));
    expect(p.setShowDateDefault.mock.calls[0][0](false)).toBe(true);
  });

  it('renders a date field without a default', () => {
    render(<div>{renderDateTimeConfigStep({ ...p, dateDefault: '', showDateDefault: false, selectedType: { key: 'date' } })}</div>);
    expect(screen.queryByText('date-field')).toBeNull();
  });

  it('parses the year the user types', () => {
    render(<div>{renderDateTimeConfigStep({ ...p, selectedType: { key: 'year' } })}</div>);
    fireEvent.click(screen.getByText('year-num'));
    expect(p.setYearDefault).toHaveBeenLastCalledWith(2020);
    fireEvent.click(screen.getByText('year-empty'));
    expect(p.setYearDefault).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByText('year-str'));
    expect(p.setYearDefault).toHaveBeenLastCalledWith(2021);
    fireEvent.click(screen.getByText('year-bad'));
    expect(p.setYearDefault).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByRole('button', { name: /Set default value/ }));
    expect(p.setShowYearDefault.mock.calls[0][0](true)).toBe(false);
  });

  it('renders the time options and default', () => {
    render(<div>{renderDateTimeConfigStep({ ...p, selectedType: { key: 'time' } })}</div>);
    fireEvent.click(screen.getByLabelText('24 Hrs'));
    expect(p.setHourFormat).toHaveBeenCalledWith('24');
    fireEvent.click(screen.getByText('time-field'));
    expect(p.setTimeDefault).toHaveBeenCalledWith('10:00');
    fireEvent.click(screen.getByRole('button', { name: /Set default value/ }));
    expect(p.setShowTimeDefault.mock.calls[0][0](false)).toBe(true);
  });

  it('renders the 24 hour option as selected and nothing for another type', () => {
    render(<div>{renderDateTimeConfigStep({ ...p, hourFormat: '24', selectedType: { key: 'time' } })}</div>);
    expect((screen.getByLabelText('24 Hrs') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByLabelText('12 Hrs'));
    expect(p.setHourFormat).toHaveBeenCalledWith('12');
    expect(renderDateTimeConfigStep({ ...p, selectedType: { key: 'zzz' } })).toBeNull();
  });
});
