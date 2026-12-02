import type { ManifestEntry, ModuleDefinition } from '@app/module-sdk';
import { MessageCard } from '@app/ui';
import { CircularProgress } from '@mui/material';
import { Component, useEffect, useState, type ReactNode } from 'react';

export type LoadModule = (entry: ManifestEntry) => Promise<ModuleDefinition>;

/**
 * Loads one module at runtime. If it fails to load or crashes, only its own page shows an
 * error card and the rest of the app keeps working (AC 5). Mount with `key={entry.id}`.
 */
export function ModuleHost({ entry, load }: { entry: ManifestEntry; load: LoadModule }) {
  const [state, setState] = useState<{ module?: ModuleDefinition; error?: Error }>({});
  useEffect(() => {
    if (!entry.url) return;
    let live = true;
    load(entry).then(
      (module) => live && setState({ module }),
      (error: Error) => live && setState({ error }),
    );
    return () => {
      live = false;
    };
  }, [entry, load]);

  const failed = `${entry.title} failed to load`;
  if (!entry.url) {
    return <MessageCard severity="info" title={entry.title} message="This module isn't built yet." />;
  }
  if (state.error) return <MessageCard title={failed} message={state.error.message} />;
  if (!state.module) return <CircularProgress />;
  const ModuleApp = state.module.App;
  return (
    <ErrorBoundary title={failed}>
      <ModuleApp />
    </ErrorBoundary>
  );
}

class ErrorBoundary extends Component<{ title: string; children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <MessageCard title={this.props.title} message={error.message} />;
  }
}
