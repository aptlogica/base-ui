import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import UserGuide from '../screens/UserGuide';
import { GUIDE_TOPICS } from '../screens/userGuideContent';

describe('UserGuide', () => {
  it('shows every topic, with no markup left in the text', () => {
    const { container } = render(<UserGuide appLoginOn onOpen={vi.fn()} />);
    for (const t of GUIDE_TOPICS) {
      fireEvent.click(screen.getByRole('button', { name: t.title }));
      expect(screen.getByRole('heading', { level: 2, name: t.title })).toBeInTheDocument();
      expect(container.textContent).not.toContain('**');
    }
  });

  it('opens the screen of a topic', () => {
    const onOpen = vi.fn();
    render(<UserGuide appLoginOn onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: 'API keys' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open this screen' }));
    expect(onOpen).toHaveBeenCalledWith('keys');
  });

  it('does not open a screen that needs app login while it is off', () => {
    render(<UserGuide appLoginOn={false} onOpen={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'App users' }));
    expect(screen.getByRole('button', { name: 'Open this screen' })).toBeDisabled();
    expect(screen.getByText(/locked until app login is on/)).toBeInTheDocument();
  });
});
