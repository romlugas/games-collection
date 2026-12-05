// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Modal } from '../components/Modal';
import { Shell } from '../components/Shell';
import type { RoutePath } from '../url';

const noop = () => {};
const shell = (path: RoutePath, onAdd: (kind: 'game' | 'console') => void = noop) =>
  render(
    <Shell path={path} q="" onSearch={noop} onNavigate={noop} onAdd={onAdd}>
      <p>x</p>
    </Shell>,
  );
const plus = (name = 'Add') => screen.getByRole('button', { name });
const choices = () => Array.from(document.querySelectorAll('.fab-item'), (b) => b.textContent);
const exit = () => act(() => void vi.advanceTimersByTime(200));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.removeAttribute('data-motion');
});

describe('+ add menu (ROM-142)', () => {
  it('is the only add button and starts closed', () => {
    shell('/');
    expect(screen.getAllByRole('button', { name: /^add/i })).toHaveLength(1);
    expect(plus().getAttribute('aria-expanded')).toBe('false');
    expect(plus().getAttribute('aria-controls')).toBe('add-menu');
    expect(choices()).toEqual([]);
  });

  it('opens with "Add game" and "Add console", focus on the choice next to the button', () => {
    shell('/consoles');
    fireEvent.click(plus());
    expect(plus().getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById('add-menu')).not.toBeNull();
    expect(choices()).toEqual(['Add game', 'Add console']);
    expect(document.activeElement?.textContent).toBe('Add game');
  });

  it('names the wishlist on the Wishlist page', () => {
    shell('/wishlist');
    fireEvent.click(plus('Add to wishlist'));
    expect(choices()).toEqual(['Add game to wishlist', 'Add console to wishlist']);
  });

  it.each([
    ['Add game', 'game'],
    ['Add console', 'console'],
  ])('"%s" closes the menu, reports %s and leaves focus on + for the dialog to return to', (label, kind) => {
    const onAdd = vi.fn(() => expect(document.activeElement).toBe(plus()));
    shell('/', onAdd);
    fireEvent.click(plus());
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(onAdd).toHaveBeenCalledWith(kind);
    expect(choices()).toEqual([]);
  });

  it('Esc closes it and returns focus to +', () => {
    vi.useFakeTimers();
    shell('/');
    fireEvent.click(plus());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(document.activeElement).toBe(plus());
    expect(plus().getAttribute('aria-expanded')).toBe('false');
    exit();
    expect(choices()).toEqual([]);
  });

  it('a click outside and a second press on + close it', () => {
    document.documentElement.setAttribute('data-motion', 'off');
    shell('/');
    fireEvent.click(plus());
    fireEvent.click(document.querySelector('.fab-scrim')!);
    expect(choices()).toEqual([]);
    expect(document.activeElement).toBe(plus());
    fireEvent.click(plus());
    fireEvent.click(plus());
    expect(choices()).toEqual([]);
  });

  it('closes when focus tabs away', () => {
    document.documentElement.setAttribute('data-motion', 'off');
    shell('/');
    fireEvent.click(plus());
    act(() => screen.getByRole('searchbox').focus());
    expect(choices()).toEqual([]);
  });

  it('closes on Tab past the last choice, which has nothing after it in the page', () => {
    document.documentElement.setAttribute('data-motion', 'off');
    shell('/');
    fireEvent.click(plus());
    fireEvent.keyDown(screen.getByRole('button', { name: 'Add game' }), { key: 'Tab' });
    expect(choices()).toHaveLength(2);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Add console' }), { key: 'Tab' });
    expect(choices()).toEqual([]);
  });
});

describe('a dialog opened from + and closed by its backdrop (ROM-152)', () => {
  function App() {
    const [kind, setKind] = useState<'game' | 'console' | null>(null);
    return (
      <Shell path="/" q="" onSearch={noop} onNavigate={noop} onAdd={setKind}>
        {kind && (
          <Modal title={kind} onClose={() => setKind(null)}>
            <input aria-label="field" />
          </Modal>
        )}
      </Shell>
    );
  }

  /** jsdom has no default action for mousedown: a browser moves focus to body unless the event is cancelled. */
  const pressBackdrop = () => {
    if (fireEvent.mouseDown(document.querySelector('.modal-backdrop')!)) (document.activeElement as HTMLElement | null)?.blur();
  };

  it.each(['full', 'reduced', 'off'])('returns focus to + with Animations %s', (motion) => {
    vi.useFakeTimers();
    if (motion !== 'full') document.documentElement.setAttribute('data-motion', motion);
    render(<App />);
    for (const label of ['Add game', 'Add console']) {
      fireEvent.click(plus());
      fireEvent.click(screen.getByRole('button', { name: label }));
      act(() => screen.getByRole('textbox', { name: 'field' }).focus());
      pressBackdrop();
      exit();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(plus());
    }
  });

  it('a press inside the dialog keeps its default action, so fields can still be focused', () => {
    render(<App />);
    fireEvent.click(plus());
    fireEvent.click(screen.getByRole('button', { name: 'Add game' }));
    expect(fireEvent.mouseDown(screen.getByRole('textbox', { name: 'field' }))).toBe(true);
  });
});
