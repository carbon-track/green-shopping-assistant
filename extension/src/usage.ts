import type { AnalysisResponse } from '../../src/shared/contracts';

export const USAGE_CONSENT_KEY = 'ecopick-usage-consent';

const usageEvents = ['pilot-session', 'rated-pilot-session', 'recommendations-shown', 'recommendation-click'] as const;
export type UsageEvent = typeof usageEvents[number];

export function isUsageEvent(value: unknown): value is UsageEvent {
  return usageEvents.some(event => event === value);
}

export function displayedUsageEvents(analysis: Pick<AnalysisResponse, 'state' | 'recommendations'>): UsageEvent[] {
  const events: UsageEvent[] = [];
  if (analysis.state === 'rated' || analysis.state === 'unindexed' || analysis.state === 'insufficient-evidence') {
    events.push('pilot-session');
  }
  if (analysis.state === 'rated') events.push('rated-pilot-session');
  if (analysis.recommendations.length > 0) events.push('recommendations-shown');
  return events;
}
