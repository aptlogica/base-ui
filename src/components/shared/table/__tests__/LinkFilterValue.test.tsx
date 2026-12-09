import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LinkFilterValue } from '../LinkFilterValue';

const useTableMock = vi.fn();
vi.mock('../../../../hooks/useApi', () => ({ useTable: (...args: unknown[]) => useTableMock(...args) }));

// the picker of the link field is tested on its own: here it only hands over the records that were chosen
let chosen: Array<Record<string, unknown>> = [];
let pickerProps: Record<string, any> = {};
vi.mock('../../../common/Fields/LinksField', () => ({
  LinksField: (props: Record<string, any>) => {
    pickerProps = props;
    return (
      <button type="button" data-testid="picker" onClick={() => props.onChange(chosen)}>
        picker {(props.value || []).length}
      </button>
    );
  },
}));

const linked = {
  data: {
    columns: [{ id: 'c-name', column_name: 'name', title: 'Name', uidt: 'text' }],
    records: [{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }, { id: 3, name: 'acme' }],
  },
};

describe('LinkFilterValue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTableMock.mockReturnValue({ data: linked });
    chosen = [];
    pickerProps = {};
  });

  it('keeps the names of the chosen records, once each, as a JSON list (a record without a name is named like the list names it)', () => {
    chosen = [{ id: 1, name: 'Acme' }, { id: 2, name: 'Globex' }, { id: 5, name: 'Acme' }, { id: 6, name: '  ' }];
    const onChange = vi.fn();
    render(<LinkFilterValue value="" onChange={onChange} linkedTableId="t1" displayColumnId="c-name" inputClassName="x" />);
    fireEvent.click(screen.getByTestId('picker'));
    const names = JSON.parse(onChange.mock.calls[0][0]);
    expect(names.slice(0, 2)).toEqual(['Acme', 'Globex']);
    expect(names).toHaveLength(3);
    expect(names[2]).toContain('6');
  });

  it('keeps an empty value when no record is chosen', () => {
    chosen = [];
    const onChange = vi.fn();
    render(<LinkFilterValue value='["Acme"]' onChange={onChange} linkedTableId="t1" displayColumnId="c-name" inputClassName="x" />);
    fireEvent.click(screen.getByTestId('picker'));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('shows the records the stored names stand for, ignoring case and names that are not found', () => {
    render(<LinkFilterValue value='["globex","Nobody"]' onChange={vi.fn()} linkedTableId="t1" displayColumnId="c-name" inputClassName="x" />);
    expect(pickerProps.value).toEqual([{ id: 2 }]);
    expect(pickerProps.allowMultiple).toBe(true);
    expect(pickerProps.persistImmediately).toBe(false);
  });

  it('types the names when the link has no display column and one is required', () => {
    const onChange = vi.fn();
    render(<LinkFilterValue value="" onChange={onChange} linkedTableId="t1" inputClassName="x" />);
    expect(screen.queryByTestId('picker')).toBeNull();
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'Acme, Globex' } });
    expect(onChange).toHaveBeenCalledWith('Acme, Globex');
  });

  it('offers the records without a display column when it is not required, and types the names without a linked table', () => {
    const { rerender } = render(<LinkFilterValue value="" onChange={vi.fn()} linkedTableId="t1" requireDisplayColumn={false} inputClassName="x" />);
    expect(screen.getByTestId('picker')).toBeTruthy();
    rerender(<LinkFilterValue value="" onChange={vi.fn()} requireDisplayColumn={false} inputClassName="x" />);
    expect(screen.getByLabelText('Value')).toBeTruthy();
  });

  it('keeps a click or press on the typed names from reaching the filter menu around it', () => {
    const outside = vi.fn();
    render(
      <div onClick={outside} onMouseDown={outside} role="none">
        <LinkFilterValue value="" onChange={vi.fn()} linkedTableId="t1" inputClassName="x" />
      </div>,
    );
    fireEvent.click(screen.getByLabelText('Value'));
    fireEvent.mouseDown(screen.getByLabelText('Value'));
    expect(outside).not.toHaveBeenCalled();
  });
});
