import type { ModuleDefinition } from '@app/module-sdk';
import { StockPage } from './StockPage';

export default {
  id: 'stock',
  title: 'Stock',
  App: StockPage,
  requiresAuth: true,
} satisfies ModuleDefinition;
