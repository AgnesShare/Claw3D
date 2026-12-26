import test from 'node:test'
import assert from 'node:assert/strict'
import {initial} from '../src/agents.mjs'
import {reservePlan,draftPlan} from '../src/editor.mjs'
import {finishConsult,calls} from '../src/openai.mjs'

const event=()=>({requestId:crypto.randomUUID(),employee:'coo',question:'剪一段门店短片',duration:10,shape:'portrait',confirm:true})
const at=new Date().toISOString()
test('editor requests are scoped, confirmed, validated, deduplicated and counted',async()=>{
  const s=initial()
  const req=event()
  for(const item of [{confirm:false},{duration:0},{shape:'fake'},{frames:[{at:0,image:'https://example.com/test.jpg'}],shareFrames:true,rights:true},{frames:[{}]}])
    assert.throws(()=>reservePlan(s,{...req,...item},at,true))
  assert.throws(()=>reservePlan(s,req,at,false))
  assert.equal(calls(s,at),0)
  const payload=reservePlan(s,req,at,true)
  assert.throws(()=>reservePlan(s,req,at,true))
  assert.equal(s.consults[0].employee,'video-editor')
  assert.equal(s.consults[0].frameCount,0)
  const res=await draftPlan(payload,'unused',async(url,opts)=>{
    const body=JSON.parse(opts.body)
    assert.equal(body.store,false)
    assert.equal(body.max_completion_tokens,280)
    assert.deepEqual(Object.keys(JSON.parse(body.messages[1].content)).sort(),['brief','duration','sampleSeconds','shape'])
    const plan={start:1,end:5,shape:'wide',caption:'门店探访',reason:'依据简报，未分析画面。'}
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(plan)}}]})
  })
  finishConsult(s,req.requestId,res)
  assert.equal(s.consults[0].plan.start,1)
  assert.equal(s.memories['video-editor'].length,1)
  assert.equal(calls(s,at),1)
  for(let i=0;i<2;i++)reservePlan(s,event(),at,true)
  assert.throws(()=>reservePlan(s,event(),at,true),/限额/)
})
test('invalid edit plans cannot be applied or automatically retried',async()=>{
  const s=initial()
  s.disabled.push('video-editor')
  assert.throws(()=>reservePlan(s,event(),at,true))
  s.disabled=[]
  const payload=reservePlan(s,event(),at,true)
  let sends=0
  const response=await draftPlan(payload,'unused',async()=>{
    sends++
    const invalid={start:1,end:55,shape:'wide',caption:'测试',reason:'过长'}
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(invalid)}}]})
  })
  assert.equal(sends,1)
  assert.ok(response.error)
  assert.equal(response.plan,undefined)
})
