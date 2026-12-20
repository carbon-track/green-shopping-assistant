export { canSave, validProduct, reconcile, type Pending } from '../../src/shared/products';
export const AUTO_SAVE = 'ecopick.autoSave';
export const PREFIX = 'ecopick.pending.';
export type SaveResult = 'saved' | 'unchanged' | 'conflict' | 'disabled' | 'failed';
