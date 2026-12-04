import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DayEditorSheet } from './DayEditorSheet';

describe('DayEditorSheet', () => {
  it('displays full untruncated entries, allows add/edit/delete, and enforces max 2 priorities', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <DayEditorSheet
        dateIso="2026-12-17"
        isToday={false}
        record={{
          date: '2026-12-17',
          dueItems: ['~ Seguiment TFG with a very long full title'],
          priorities: ['TFG'],
          updatedAt: 1000,
        }}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Thu 17/12' })).toBeInTheDocument();
    expect(screen.getByLabelText('Due item 1')).toHaveValue(
      '~ Seguiment TFG with a very long full title',
    );

    // Edit existing priority
    const pri1 = screen.getByLabelText('Priority 1');
    await user.clear(pri1);
    await user.type(pri1, 'TFG!!!');

    // Add second priority -> hits 2/2 cap and hides New priority input
    await user.type(screen.getByLabelText('New priority'), 'LI estudiar{enter}');
    expect(screen.queryByLabelText('New priority')).not.toBeInTheDocument();
    expect(screen.getByText(/limit of 2 priorities reached/i)).toBeInTheDocument();

    // Add a due item
    await user.type(screen.getByLabelText('New due item'), '- APA Practica?{enter}');

    // Delete the first due item
    await user.click(screen.getByLabelText('Delete due item 1'));

    await user.click(screen.getByRole('button', { name: /done/i }));

    expect(onSave).toHaveBeenCalledWith(['- APA Practica?'], ['TFG!!!', 'LI estudiar']);
    expect(onClose).toHaveBeenCalled();
  });
});
