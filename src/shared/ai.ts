export const AI_DAILY_DEFAULT = 30;
export const AI_CLIENT_HEADER = 'X-EcoPick-Client';
export const validClient = (value:unknown):value is string => typeof value==='string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);

export const AI_MODEL = 'gpt-6.1-terra';
export const topics = ['insight','check','compare'] as const;
export type Guidance = Record<typeof topics[number],string>;
export type GeneralListing = {asin:string; category:'unknown'; title:string; breadcrumb:string};
export type AnalysisInput = import('./products').Product | GeneralListing;
export type AiResult = {suggestedCategory?:string; advice:Guidance; generated:string; cached:boolean};

// Only a short public product name and the last Amazon category are eligible.
export function safeListingText(value:string) {
  return !/[\x00-\x1f\x7f<>@\u202a-\u202e\u2066-\u2069]|:\/\/|www\.|\b(?:https?|ASIN|order number|ship to|deliver to|my account)\b|\bB0[A-Z0-9]{8}\b|\d(?:[ .()-]*\d){9}/i.test(value);
}
export function generalListing(raw:unknown):raw is GeneralListing {
  const p=raw as GeneralListing;
  return p?.category==='unknown' && Object.keys(p).length===4 &&
    typeof p.asin==='string' && /^[A-Z0-9]{10}$/.test(p.asin) &&
    typeof p.title==='string' && p.title.length>=3 && p.title.length<=140 && /\p{L}/u.test(p.title) &&
    typeof p.breadcrumb==='string' && p.breadcrumb.length<=64 &&
    [p.title,p.breadcrumb].every(s=>s===s.trim() && !s.toUpperCase().includes(p.asin) && safeListingText(s));
}

export function validCategoryLabel(label:unknown):label is string {
  return typeof label==='string' && /^[A-Za-z][A-Za-z0-9 &'-]{1,47}$/.test(label) && label===label.trim()
    && !/\b(?:score|grade|rating|certified|verified|unknown|other|unclassified)\b/i.test(label);
}

// Never render provider messages, HTML, suggested links or numerical eco scores.
export function validGuidance(value:unknown):value is Guidance {
  if (!value || typeof value!=='object' || Object.keys(value).length!==topics.length) return false;
  return topics.every(key=>{
    const line = (value as Guidance)[key];
    return typeof line==='string' && line.trim().length>=5 && line.length<=320
      && !/[<>@\x00-\x1f]|https?:|www\.|\d\s*\/\s*(?:10|100)\b|\b(?:eco|environmental) score\b/i.test(line);
  });
}
