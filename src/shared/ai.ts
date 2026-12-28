export const AI_DAILY_DEFAULT = 30;
export const AI_CLIENT_HEADER = 'X-EcoPick-Client';
export const validClient = (value:unknown):value is string => typeof value==='string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);

export const AI_MODEL = 'gpt-6.1-terra';
export const topics = ['insight','check','compare'] as const;
export type Guidance = Record<typeof topics[number],string>;
export type AiResult = {advice:Guidance; generated:string; cached:boolean};

// Never render provider messages, HTML, suggested links or numerical eco scores.
export function validGuidance(value:unknown):value is Guidance {
  if (!value || typeof value!=='object' || Object.keys(value).length!==topics.length) return false;
  return topics.every(key=>{
    const line = (value as Guidance)[key];
    return typeof line==='string' && line.trim().length>=5 && line.length<=320
      && !/[<>@\x00-\x1f]|https?:|www\.|\d\s*\/\s*(?:10|100)\b|\b(?:eco|environmental) score\b/i.test(line);
  });
}
