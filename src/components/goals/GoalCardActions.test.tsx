import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GoalCardActions } from './GoalCardActions';

describe('GoalCardActions', () => {
  it('dispatches each action independently without opening the parent card', () => {
    const open = vi.fn();
    const onArchive = vi.fn();
    const onDelete = vi.fn();
    const onSync = vi.fn();
    render(<div onClick={open}>
      <GoalCardActions goal={{ id: 'sample', status: 'active' }} {...{ onArchive, onDelete, onSync }} />
    </div>);
    for (const name of ['Sync', 'Archive', 'Delete']) fireEvent.click(screen.getByRole('button', { name }));
    for (const callback of [onSync, onArchive, onDelete]) expect(callback).toHaveBeenCalledExactlyOnceWith('sample');
    expect(open).not.toHaveBeenCalled();
  });

  it('does not offer Archive again on an archived goal', () => {
    render(<GoalCardActions goal={{ id: 'sample', status: 'archived' }} onArchive={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeVisible();
  });
});
