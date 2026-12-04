import { useEffect, useState } from 'react';
import { formatDayLabel } from '../lib/dates';
import { MAX_PRIORITIES_PER_DAY } from '../lib/repository';
import type { DayRecord } from '../lib/repository';
import './DayEditorSheet.css';

export interface DayEditorSheetProps {
  dateIso: string;
  isToday: boolean;
  record?: DayRecord;
  onSave: (dueItems: string[], priorities: string[]) => void;
  onClose: () => void;
}

export function DayEditorSheet({
  dateIso,
  isToday,
  record,
  onSave,
  onClose,
}: DayEditorSheetProps) {
  const [dueItems, setDueItems] = useState<string[]>(() => record?.dueItems ?? []);
  const [priorities, setPriorities] = useState<string[]>(() => record?.priorities ?? []);
  const [newDue, setNewDue] = useState('');
  const [newPriority, setNewPriority] = useState('');

  const label = formatDayLabel(dateIso);
  const canAddPriority = priorities.length < MAX_PRIORITIES_PER_DAY;

  useEffect(() => {
    setDueItems(record?.dueItems ?? []);
    setPriorities(record?.priorities ?? []);
    setNewDue('');
    setNewPriority('');
  }, [dateIso, record]);

  const commitAndClose = () => {
    const finalDue = newDue.trim() ? [...dueItems, newDue.trim()] : dueItems;
    const finalPriorities =
      newPriority.trim() && priorities.length < MAX_PRIORITIES_PER_DAY
        ? [...priorities, newPriority.trim()]
        : priorities;
    onSave(finalDue, finalPriorities);
    onClose();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        commitAndClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleAddDue = () => {
    const trimmed = newDue.trim();
    if (!trimmed) return;
    setDueItems((prev) => [...prev, trimmed]);
    setNewDue('');
  };

  const handleAddPriority = () => {
    const trimmed = newPriority.trim();
    if (!trimmed || !canAddPriority) return;
    setPriorities((prev) => [...prev, trimmed]);
    setNewPriority('');
  };

  return (
    <div
      className="sheet-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          commitAndClose();
        }
      }}
    >
      <section
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-editor-title"
      >
        <header className="sheet-header">
          <div className="sheet-title-group">
            <h2 id="day-editor-title" className="sheet-title">
              {label.fullLabel}
            </h2>
            {isToday && <span className="sheet-today-badge">Today</span>}
          </div>
          <button type="button" className="sheet-done-button" onClick={commitAndClose}>
            Done
          </button>
        </header>

        <div className="sheet-body">
          <div className="sheet-section">
            <div className="sheet-section-header">
              <h3 className="sheet-section-title">Due / Events</h3>
            </div>
            <div className="sheet-entry-list">
              {dueItems.map((item, index) => (
                <div key={`due-${index}`} className="sheet-entry-row">
                  <input
                    type="text"
                    className="sheet-input"
                    aria-label={`Due item ${index + 1}`}
                    value={item}
                    onChange={(e) => {
                      const next = [...dueItems];
                      next[index] = e.target.value;
                      setDueItems(next);
                    }}
                  />
                  <button
                    type="button"
                    className="sheet-remove-button"
                    aria-label={`Delete due item ${index + 1}`}
                    onClick={() =>
                      setDueItems((prev) => prev.filter((_, i) => i !== index))
                    }
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
            <div className="sheet-add-row">
              <input
                type="text"
                className="sheet-input"
                placeholder="Add due project or event (e.g. - APA, ~ Meeting?)"
                aria-label="New due item"
                value={newDue}
                onChange={(e) => setNewDue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDue();
                  }
                }}
              />
              <button type="button" className="sheet-add-button" onClick={handleAddDue}>
                Add
              </button>
            </div>
          </div>

          <div className="sheet-section">
            <div className="sheet-section-header">
              <h3 className="sheet-section-title">Priority</h3>
              <span className="sheet-limit-note">
                {priorities.length}/{MAX_PRIORITIES_PER_DAY} max
              </span>
            </div>
            <div className="sheet-entry-list">
              {priorities.map((item, index) => (
                <div key={`pri-${index}`} className="sheet-entry-row">
                  <input
                    type="text"
                    className="sheet-input"
                    aria-label={`Priority ${index + 1}`}
                    value={item}
                    onChange={(e) => {
                      const next = [...priorities];
                      next[index] = e.target.value;
                      setPriorities(next);
                    }}
                  />
                  <button
                    type="button"
                    className="sheet-remove-button"
                    aria-label={`Delete priority ${index + 1}`}
                    onClick={() =>
                      setPriorities((prev) => prev.filter((_, i) => i !== index))
                    }
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
            {canAddPriority ? (
              <div className="sheet-add-row">
                <input
                  type="text"
                  className="sheet-input"
                  placeholder="Add priority for this day"
                  aria-label="New priority"
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPriority();
                    }
                  }}
                />
                <button
                  type="button"
                  className="sheet-add-button"
                  onClick={handleAddPriority}
                >
                  Add
                </button>
              </div>
            ) : (
              <span className="sheet-limit-note">
                Limit of 2 priorities reached for this day.
              </span>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
