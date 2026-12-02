import type { ManifestEntry, ModuleDefinition } from '@app/module-sdk';
import { theme } from '@app/ui';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { loadRemote, registerRemotes } from '@module-federation/runtime';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { loadAuthConfig, SessionProvider } from './session';
import { visibleModules } from './visibleModules';

const title: string = import.meta.env.APP_ID ?? 'example-strategy-app';

async function loadModule(entry: ManifestEntry): Promise<ModuleDefinition> {
  const remote = await loadRemote<{ default: ModuleDefinition }>(`${entry.id}/module`);
  if (!remote) throw new Error(`Module "${entry.id}" did not load from ${entry.url}`);
  return remote.default;
}

async function main() {
  const manifest = (await (await fetch('/modules.manifest.json')).json()) as {
    modules: ManifestEntry[];
  };
  // Hidden modules are never registered, so their code is never loaded.
  const modules = visibleModules(manifest.modules, import.meta.env.NAV_HIDDEN_MODULES);
  const authConfig = await loadAuthConfig();
  registerRemotes(
    modules.filter((m) => m.url).map((m) => ({ name: m.id, entry: m.url!, type: 'module' })),
  );
  document.title = title;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter>
          <SessionProvider config={authConfig}>
            <App title={title} modules={modules} loadModule={loadModule} />
          </SessionProvider>
        </BrowserRouter>
      </ThemeProvider>
    </StrictMode>,
  );
}

main();
