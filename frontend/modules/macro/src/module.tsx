import type { ModuleDefinition } from '@app/module-sdk';
import { MacroPage } from './MacroPage';

export default {
  id: 'macro',
  title: 'Macro',
  App: MacroPage,
  requiresAuth: false,
} satisfies ModuleDefinition;
