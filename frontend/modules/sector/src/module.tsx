import type { ModuleDefinition } from '@app/module-sdk';
import { SectorPage } from './SectorPage';

export default {
  id: 'sector',
  title: 'Sector',
  App: SectorPage,
  requiresAuth: false,
} satisfies ModuleDefinition;
