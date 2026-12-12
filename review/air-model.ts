export const dataset = 'https://data.energystar.gov/Active-Specifications/ENERGY-STAR-Certified-Room-Air-Cleaners-V3-0/gaa3-swy6';
export const recordsUrl = 'https://data.energystar.gov/resource/gaa3-swy6.json';
export const metrics = ['room_size_sq_ft', 'annual_energy_use_kwh_yr', 'integrated_energy_factor_cfm_w',
  'pm25_cadr', 'smoke_free_clean_air_delivery'] as const;
export type Raw = Record<typeof metrics[number] | 'pd_id' | 'brand_name' | 'model_number' | 'model_name'
  | 'date_certified' | 'markets', string> & { upc?: string };

export interface AirModel extends Raw {
  codes: string[];
  conflicts: string[];
}
export interface AirSnapshot {
  models: AirModel[];
  total: number;
  fetchedAt: string;
  updatedAt: string;
  sha256: string;
}
export interface AirPreview {
  asin: string;
  id: string;
  brand: string;
  model: string;
  area: string;
  annual: string;
  ief: string;
  updated: string;
  observed: string;
}
