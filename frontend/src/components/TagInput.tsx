import { Icon } from '../icons';
import { useState, type KeyboardEvent } from 'react';

/** Free-text tag input: Enter or comma adds a tag, Backspace on an empty field removes the last one. */
export function TagInput({
  value,
  onChange,
  label,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  label: string;
}) {
  const [draft, setDraft] = useState('');

  const add = (raw: string) => {
    const t = raw.trim();
    setDraft('');
    if (!t || value.some((v) => v.toLowerCase() === t.toLowerCase())) return;
    onChange([...value, t]);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="tag-input">
      {value.map((t) => (
        <span key={t} className="tag">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((v) => v !== t))}>
            <Icon name="x" className="icon-sm" />
          </button>
        </span>
      ))}
      <input
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => add(draft)}
        placeholder={value.length ? '' : 'Type a genre, press Enter'}
        maxLength={60}
      />
    </div>
  );
}
