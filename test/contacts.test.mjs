import test from 'node:test'
import assert from 'node:assert/strict'
import {lookup,eligible} from '../src/contacts.mjs'
test('public contact citations bind to the right business and channel',async()=>{
 const group=[{name:'Demo',area:'Penang',source:'https://example.org',note:'PRIVATE'}]
 const result=await lookup(group,'test',async(url,options)=>{
   assert.equal(url,'https://api.openai.com/v1/responses')
   assert.ok(!options.body.includes('PRIVATE'))
   let text='',annotations=[]
   for(const line of ['Demo | WhatsApp | +60 12 3456789','Demo | Instagram | @demo','Demo | Facebook | demo.my','Other | Email | shop@example.org','Demo | Phone | 0123456789']){
     text+='1 | '+line+' | '
     annotations.push({type:'url_citation',start_index:text.length,url:'https://example.org'})
     text+='[ref]\n'
   }
   text+='1 | Demo | Email | hello@example.org | '
   return Response.json({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',content:[{type:'output_text',text,annotations}]}]})
 })
 assert.equal(result.found[0].wa.address,'60123456789')
 assert.equal(result.found[0].ig.address,'demo')
 assert.equal(result.found[0].fb.address,'demo.my')
 assert.ok(!result.found[0].mail)
 assert.ok(!eligible({stage:'blocked',batch:'penang15'}))
 assert.ok(!eligible({stage:'new'}))
})
