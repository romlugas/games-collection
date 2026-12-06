import { Icon } from '../icons';
import type { ConsoleModel } from '../types';
import { useListbox } from './useListbox';

/**
 * Model select of the Add / Edit console dialog (ADR-20). A custom listbox with the keyboard pattern of the sort
 * menu (arrows, Home / End, Enter, Esc), because each option carries the hardware codes and the year.
 * "Other / not listed" (no model) is always the last choice, so the board is never blocked.
 */
export function ModelPicker({
  id,
  labelledBy,
  models,
  value,
  disabled = false,
  onChange,
}: {
  id: string;
  labelledBy: string;
  models: ConsoleModel[];
  value: string | null;
  disabled?: boolean;
  onChange: (key: string | null) => void;
}) {
  const count = models.length + 1;
  const selected = value === null ? count - 1 : models.findIndex((m) => m.key === value);
  const pick = (i: number) => {
    onChange(i < models.length ? models[i].key : null);
    menu.close(true);
  };
  const menu = useListbox({ count, initial: () => (selected < 0 ? count - 1 : selected), onPick: pick });
  const current = models.find((m) => m.key === value);

  return (
    <div className="mpick" {...menu.rootProps}>
      <button
        {...menu.triggerProps}
        id={id}
        className={`mpick-btn${menu.open ? ' is-open' : ''}`}
        aria-labelledby={`${labelledBy} ${id}`}
        disabled={disabled}
      >
        <span className="mp-val">
          {current ? (
            <>
              {current.label}
              {current.codes && <small>{current.codes}</small>}
            </>
          ) : (
            <span className="mp-other">Other / not listed</span>
          )}
        </span>
        <Icon name="chevron-down" className="icon-sm" />
      </button>
      <ul
        {...menu.listProps}
        id={menu.menuId}
        className={`mlist${menu.menuState.className}`}
        hidden={menu.menuState.hidden}
        aria-label="Model"
      >
        {models.map((m, i) => (
          <li
            key={m.key}
            id={menu.optionId(i)}
            role="option"
            aria-selected={i === selected}
            className={i === menu.active ? 'active' : undefined}
            onMouseEnter={() => menu.setActive(i)}
            onClick={() => pick(i)}
          >
            <span className="ck" aria-hidden="true">{i === selected && <Icon name="check" className="icon-sm" />}</span>
            <b>{m.label}</b>
            <span className="yr">{m.year ?? ''}</span>
            {m.codes && <small>{m.codes}</small>}
          </li>
        ))}
        <li
          id={menu.optionId(models.length)}
          role="option"
          aria-selected={selected === models.length}
          className={`other${menu.active === models.length ? ' active' : ''}`}
          onMouseEnter={() => menu.setActive(models.length)}
          onClick={() => pick(models.length)}
        >
          <span className="ck" aria-hidden="true">{selected === models.length && <Icon name="check" className="icon-sm" />}</span>
          <b>Other / not listed</b>
          <small>Keep the model in “Edition / colour”</small>
        </li>
      </ul>
    </div>
  );
}
