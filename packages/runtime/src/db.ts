import pg from 'pg'
import {env} from './env'
export const pool=new pg.Pool({connectionString:env.DATABASE_URL,min:6,max:16,connectionTimeoutMillis:5000,idleTimeoutMillis:20000})
export type Client=pg.PoolClient
export async function tx<T>(fn:(c:Client)=>Promise<T>){
 const c=await pool.connect()
 try{await c.query('begin');const result=await fn(c);await c.query('commit');return result}
 catch(e){await c.query('rollback');throw e}
 finally{c.release()}
}
export async function rows(sql:string,args:any[]=[],c:pg.Pool|Client=pool){return (await c.query(sql,args)).rows}
export async function one(sql:string,args:any[]=[],c:pg.Pool|Client=pool){return (await rows(sql,args,c))[0]}
