import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,apply} from '../src/agents.mjs'
import {rankedPenang} from '../src/sales.mjs'
test('batch review ranks only Penang leads and preserves outreach controls',()=>{
 const s=initial()
 s.leads=['new','blocked','meeting','new'].map((stage,id)=>({stage,id,batch:id===3?'other':'penang15',name:String(id),score:100,next:'2026-09-01',history:[]}))
 s.leads[0].publicContacts={wa:{address:'123'}}
 assert.deepEqual(rankedPenang(s).map(r=>r.total),[75,45,0])
 const row=id=>({id,decision:'keep',note:'review'})
 for(const id of [1,3])assert.throws(()=>apply(s,{type:'reviewPenang',rows:[row(0),row(id)]}))
 assert.equal(s.leads[0].internalReview,undefined)
 apply(s,{type:'reviewPenang',rows:[row(0),row(2)]})
 for(const id of [0,2]){
  assert.equal(s.leads[id].internalReview.decision,'keep')
  assert.equal(s.leads[id].approval,undefined)
  assert.equal(s.leads[id].next,'2026-09-01')
 }
})
