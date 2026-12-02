import type { ModuleDefinition } from '@app/module-sdk';
import { IndexPage } from './IndexPage';

export default {
  id: 'index',
  title: 'Index',
  App: IndexPage,
  requiresAuth: false,
} satisfies ModuleDefinition;
