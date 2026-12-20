import type { AnalysisResponse } from '../../src/shared/contracts';
import type { Discovery } from './discovery';
import type { AirDisplay } from './air';
import type { SaveResult } from './records';

export interface PageState {
  key: string;
  asin: string;
  found: Discovery;
  loading: boolean;
  error?: boolean;
  analysis?: AnalysisResponse;
  air?: AirDisplay;
  saved?: SaveResult;
}
