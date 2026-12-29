import type { Candidate } from '../../src/shared/claims';
import type { Preview } from './product-preview';
import type { Claim } from './claims';
import type { AnalysisResponse } from '../../src/shared/contracts';
import type { Discovery } from './discovery';
import type { AirDisplay } from './air';
import type { SaveResult } from './records';

export type PageDiscovery = Discovery | { category: 'unknown'; issue: string };

export interface PageState {
  key: string;
  asin: string;
  found: PageDiscovery;
  general?: import('../../src/shared/ai').GeneralListing;
  claims: Claim[];
  preview?: Preview;
  checkingEPA?: boolean;
  candidate?: Candidate;
  loading: boolean;
  error?: boolean;
  disabled?: boolean;
  busy?: boolean;
  analysis?: AnalysisResponse;
  air?: AirDisplay;
  saved?: SaveResult;
}
