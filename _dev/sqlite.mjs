import {DatabaseSync} from 'node:sqlite'

export function localDB(path){
 const sql=new DatabaseSync(path)
 const stats={queries:0,returned:0,written:0}
 const db={
   prepare(query){
     const statement=sql.prepare(query)
     let args=[]
     return {
       bind(...values){args=values;return this},
       first(){stats.queries++;const row=statement.get(...args);if(row)stats.returned++;return row},
       all(){stats.queries++;const results=statement.all(...args);stats.returned+=results.length;return {results}},
       run(){stats.queries++;const r=statement.run(...args);stats.written+=r.changes;return r}
     }
   },
   batch(statements){
     sql.exec('BEGIN IMMEDIATE')
     try{
       const result=statements.map(s=>s.run())
       sql.exec('COMMIT')
       return result
     }catch(e){sql.exec('ROLLBACK');throw e}
   }
 }
 return {sql,db,stats}
}
