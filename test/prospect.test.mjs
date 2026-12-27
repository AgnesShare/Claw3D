import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,apply} from '../src/agents.mjs'
import {outreach} from '../src/sales.mjs'
import {reserveDaily} from '../src/discovery.mjs'
test('daily consent, MYT, restart deduplication, expiry and stop',()=>{
  const s=initial(),at='2026-02-01T01:00:00Z'
  assert.equal(reserveDaily(s,at,true),undefined)
  apply(s,{type:'prospecting',enable:true,confirm:true},at,true)
  assert.equal(reserveDaily(s,'2026-02-01T00:59:59Z',true),undefined)
  assert.equal(reserveDaily(s,at,true).area,'Penang')
  assert.equal(reserveDaily(s,at,true),undefined)
  assert.equal(reserveDaily(s,'2026-02-07T01:00:00Z',true).area,'Butterworth')
  assert.equal(reserveDaily(s,'2026-02-08T01:00:00Z',true),undefined)
  apply(s,{type:'prospecting',enable:false},at,true)
  assert.equal(s.prospectUntil,'')
})
test('only known channel destinations and encoded drafts',()=>{
  assert.equal(outreach('wa','012-3456789','A & B').url,'https://wa.me/60123456789?text=A%20%26%20B')
  assert.equal(outreach('ig','@demo','').url,'https://www.instagram.com/demo')
  assert.equal(outreach('fb','demo','').url,'https://m.me/demo')
  assert.match(outreach('mail','shop@example.org','Hi').url,/body=Hi/)
  assert.throws(()=>outreach('mail','shop@example.org?bcc=test',''))
  assert.throws(()=>outreach('ig','../x',''))
})
