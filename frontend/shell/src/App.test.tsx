import type { ManifestEntry, ModuleDefinition } from '@app/module-sdk';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { SessionContext, type Session } from './session';

const modules: ManifestEntry[] = [
  { id: 'index', title: 'Index', order: 2, requiresAuth: false },
  { id: 'macro', title: 'Macro', order: 1, requiresAuth: false, url: 'http://x/remoteEntry.js' },
  { id: 'stock', title: 'Stock', order: 3, requiresAuth: true, url: 'http://x/remoteEntry.js' },
];

const loggedOut: Session = { enabled: true, loading: false, login: vi.fn(), logout: vi.fn() };
const loggedIn: Session = { ...loggedOut, user: { name: 'Alice', email: 'alice@example.com' } };
const stockModule: ModuleDefinition = {
  id: 'stock', title: 'Stock', requiresAuth: true, App: () => <p>stock page</p>,
};

function renderAt(
  path: string,
  session = loggedOut,
  load: () => Promise<ModuleDefinition> = () => Promise.reject(new Error('boom')),
) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SessionContext.Provider value={session}>
        <App title="test-app" modules={modules} loadModule={load} />
      </SessionContext.Provider>
    </MemoryRouter>,
  );
}

describe('App shell', () => {
  it('lists modules in manifest order', () => {
    renderAt('/index');
    const items = within(screen.getByRole('navigation', { name: 'Modules' })).getAllByRole('link');
    expect(items.map((i) => i.textContent)).toEqual(['Macro', 'Index', 'Stock']);
  });

  it('shows an error card when a module fails to load, keeping the menu', async () => {
    renderAt('/macro');
    expect(await screen.findByText('Macro failed to load')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Modules' })).toBeTruthy();
  });

  it('marks modules without a remote as not built yet', () => {
    renderAt('/index');
    expect(screen.getByText("This module isn't built yet.")).toBeTruthy();
  });
});

describe('Login (AC 6, AC 7)', () => {
  it('asks a logged-out user to log in before loading a private module', () => {
    const load = vi.fn(() => Promise.resolve(stockModule));
    renderAt('/stock', loggedOut, load);
    expect(screen.getByText('Log in to see Stock')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
  });

  it('shows the user in the header and loads private modules when logged in', async () => {
    renderAt('/stock', loggedIn, () => Promise.resolve(stockModule));
    expect(screen.getByRole('button', { name: /Alice/ })).toBeTruthy();
    expect(await screen.findByText('stock page')).toBeTruthy();
  });
});
