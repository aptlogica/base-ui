import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ImportCsvModal } from '../ImportCsvModal';

vi.mock('../ImportSbaseModal', () => ({
  ImportSbaseModal: ({ format, csvDialog }: any) => (
    <div data-testid="csv-popup" data-format={format} data-csv-dialog={String(!!csvDialog)} />
  ),
}));

const props = { isOpen: true, onClose: vi.fn(), workspaceId: 'w1', onImported: vi.fn() };

describe('ImportCsvModal', () => {
  it('renders nothing when closed', () => {
    const { container } = render(<ImportCsvModal {...props} isOpen={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows only the csv import (one .csv, several .csv files or a .zip), with no Single/Multiple choice', () => {
    render(<ImportCsvModal {...props} />);
    const popup = screen.getByTestId('csv-popup');
    expect(popup).toHaveAttribute('data-format', 'csv');
    expect(popup).toHaveAttribute('data-csv-dialog', 'true');
    expect(screen.queryByLabelText('Single CSV file')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Multiple CSV files')).not.toBeInTheDocument();
  });
});
