import type { AnalysisResponse } from '../../src/shared/contracts';
import type { Discovery } from './discovery';
import type { AirDisplay } from './air';
import type { SaveResult } from './records';

export type PageDiscovery = Discovery | { category: 'unknown'; issue: string };

export interface PageState {
  key: string;
  asin: string;
  found: PageDiscovery;
  loading: boolean;
  error?: boolean;
  disabled?: boolean;
  busy?: boolean;
  analysis?: AnalysisResponse;
  air?: AirDisplay;
  saved?: SaveResult;
}
