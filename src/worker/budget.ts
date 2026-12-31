// Each reservation is a single SQLite write. Include pre-0007 usage on upgrade day.
const total = `COALESCE((SELECT SUM(calls) FROM ai_install_usage WHERE day=?),0)
  + COALESCE((SELECT calls+research FROM ai_budget WHERE day=?),0)`;

export function reserveAnalysis(db:D1Database,day:string,token:string,auto:boolean,daily:number,globalLimit:number) {
  return db.prepare(`INSERT INTO ai_install_usage(day,token,calls,automatic)
    SELECT ?,?,1,? WHERE ${total} < ?
    ON CONFLICT(day,token) DO UPDATE SET calls=calls+1,automatic=automatic+excluded.automatic
    WHERE calls<? RETURNING calls`).bind(day,token,Number(auto),day,day,globalLimit,daily).first<{calls:number}>();
}

export function reserveResearch(db:D1Database,day:string,limit:number,globalLimit:number) {
  return db.prepare(`INSERT INTO ai_budget(day,calls,research)
    SELECT ?,0,1 WHERE ?>0 AND ${total} < ?
    ON CONFLICT(day) DO UPDATE SET research=research+1 WHERE research<? RETURNING research`)
    .bind(day,limit,day,day,globalLimit,limit).first<{research:number}>();
}

export async function usageToday(db:D1Database,daily:number,globalLimit:number,researchLimit:number) {
  const day=new Date().toISOString().slice(0,10);
  const usage=await db.prepare(`SELECT COALESCE(SUM(calls),0) calls,COALESCE(SUM(automatic),0) automatic,
    COALESCE(SUM(research),0) research FROM (
      SELECT calls,automatic,0 research FROM ai_install_usage WHERE day=?
      UNION ALL SELECT calls,automatic,research FROM ai_budget WHERE day=?)`).bind(day,day)
    .first<{calls:number;automatic:number;research:number}>();
  return {day,daily,globalLimit,researchLimit,...usage!};
}
