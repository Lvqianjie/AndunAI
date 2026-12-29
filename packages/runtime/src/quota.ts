import { tx, one, pool, type Client } from './db'
export async function consume(c: Client, scope: string, period: string, amount: number, limit: number) {
  if (amount > limit) return false
  const row = await one(
    'insert into token_ledger values($1,$2,$3) on conflict(scope,period) do update set used=token_ledger.used+excluded.used where token_ledger.used+excluded.used<=$4 returning used',
    [scope, period, amount, limit],
    c,
  )
  return !!row
}
export const reserve = (a: any, config: any) => async (amount: number) => {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
  const key = 'class:' + a.class_id
  if (!(await tx((c) => consume(c, key, day, amount, config.daily_tokens)))) {
    await pool.query(
      "update attempts set budget_block='TOKEN_BUDGET_EXCEEDED',needs_review=true where id=$1 and status<>'reviewed'",
      [a.id],
    )
    throw Object.assign(Error('TOKEN_BUDGET_EXCEEDED'), { code: 'TOKEN_BUDGET_EXCEEDED' })
  }
  return async (actual?: number) => {
    if (actual !== undefined && Number.isSafeInteger(actual) && actual >= 0)
      await pool.query('update token_ledger set used=used+$3 where scope=$1 and period=$2', [
        key,
        day,
        actual - amount,
      ])
  }
}
