// @vitest-environment jsdom
import { bindIdentity } from '../identity';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Statistics } from '../components/Statistics';
import { SettingsPage } from '../components/Settings';
import { formatEur } from '../money';
import { game, consoleFx } from './helpers';

const noop = () => {};
afterEach(() => {
  bindIdentity();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('offers a return to the collection without inventing charts for an empty library', () => {
  const go = vi.fn();
  render(<Statistics games={[]} onGoCollection={go} />);
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.getByText(/You have 0/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Go to collection' }));
  expect(go).toHaveBeenCalledOnce();
});

it('still shows console totals and navigation with fewer than three games', () => {
  const go = vi.fn();
  render(<Statistics games={[]} consoles={[consoleFx({purchasePrice:0})]} onGoCollection={noop} onGoConsoles={go} />);
  expect(screen.getByText('No games in the collection')).toBeTruthy();
  expect(screen.getByLabelText('Total paid').textContent).toContain(formatEur(0));
  fireEvent.click(screen.getByRole('button', { name: 'Open Consoles' }));
  expect(go).toHaveBeenCalledOnce();
});

it('keeps wishlist entries out of ratings, platforms, genres and collection artwork', () => {
  const games = [
    game({id:1,status:'owned',platform:'PC',genres:['Action'],rating:5}),
    game({id:2,progress:'completed',platform:'PS5',genres:['RPG'],rating:9}),
    game({id:3,status:'wishlist',platform:'Switch',genres:['Other'],rating:10,coverUrl:'/wanted.png'}),
  ];
  const {container} = render(<Statistics games={games} onGoCollection={noop} />);
  expect(container.querySelector('.hero-num')?.textContent).toBe('2');
  expect(container.querySelector('.status-ring strong')?.textContent).toBe('2');
  expect(container.querySelector('.stat-covers img')).toBeNull();
  expect(screen.getByLabelText('Average rating').textContent).toContain('7.0');
  expect(screen.queryByText('Switch')).toBeNull();
  expect(screen.queryByText('Other')).toBeNull();
  expect(screen.getByLabelText('Games by Month').querySelectorAll('tbody tr')).toHaveLength(12);
  expect(screen.getByLabelText('Games by Rating').querySelectorAll('tbody tr')).toHaveLength(8);
});

it('distinguishes console units, game counts, missing prices and zero in table alternatives', () => {
  const consoles = [
    consoleFx({id:1,gameCount:1,purchasePrice:0,estimatedValue:9000}),
    consoleFx({id:2,gameCount:1,purchasePrice:null,estimatedValue:12000}),
  ];
  render(<Statistics games={[game({platform:'PS5'})]} consoles={consoles} onGoCollection={noop} />);
  const platforms = screen.getByLabelText('Games by console platform');
  expect(within(platforms).getByText('2 consoles')).toBeTruthy();
  expect(within(platforms).getByText('1')).toBeTruthy();
  const values = screen.getByLabelText('Console values in euros');
  expect(values.querySelectorAll('tbody tr')).toHaveLength(2);
  expect(within(values).getByText('–')).toBeTruthy();
  expect(screen.getByText('1 console with both prices')).toBeTruthy();
});

it('masks both secret drafts again when the tab loses visibility', () => {
  vi.stubGlobal('fetch', () => new Promise(()=>{}));
  bindIdentity({protocol:20,authenticated:true,user:{id:'owner',name:'Alex',role:'admin'},collectionId:'demo',contextId:'sample',csrfToken:'test',validation:false});
  render(<SettingsPage theme="system" motion="full" onTheme={noop} onMotion={noop}
    onRawgChange={noop} igdbEnabled={false} onIgdbChange={noop}
    library={{ready:true,games:[],consoles:[],onGame:noop,onConsole:noop,onDone:noop}} />);
  const fields = ['rawg-key','igdb-secret'].map(id=>document.getElementById(id) as HTMLInputElement);
  fireEvent.click(screen.getByLabelText('Show key'));
  fireEvent.click(screen.getByLabelText('Show secret'));
  expect(fields.map(f=>f.type)).toEqual(['text','text']);
  vi.spyOn(document,'hidden','get').mockReturnValue(true);
  fireEvent(document,new Event('visibilitychange'));
  expect(fields.map(f=>f.type)).toEqual(['password','password']);
});
