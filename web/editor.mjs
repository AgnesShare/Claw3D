function planPanel(){
  const off=state.disabled.includes('video-editor')
  const canPlan=api.configured&&!off&&api.used<api.cap
  const role=directory(state).find(r=>r.id==='video-editor')
  const records=(state.consults||[]).filter(r=>r.kind==='editPlan')
  return `<section class="editCoach">
    <div class="row spread"><div class="row"><img alt="" src="${picture(role)}" width="46" height="50"><div><h3>AI 视频剪辑师</h3><small>OpenAI · 单段选取、构图与全程字幕</small></div></div>
    <span class="badge ${canPlan?'accepted':''}">${off?'已停用':!api.configured?'未连接':canPlan?'今日还可用 '+(api.cap-api.used)+' 次':'今日限额已用完'}</span></div>
    <label>剪辑简报<textarea maxlength="320" name="brief" rows="2" placeholder="例如，剪一段 12 秒竖屏美食短片，开头突出拉面动作，字幕用中文。"></textarea></label>
    <label class="checked"><input type="checkbox" name="shareFrames">允许发送 4 张低清预览图，辅助选段</label>
    <p class="sub">默认只发送简报、时长和目标画幅。不会向 OpenAI 发送原片或音频。预览图只代表取样时刻，请复核实际画面。生成建议需额外计费。</p>
    <div><button type="button" class="primary" id="getPlan" ${canPlan?'':'disabled'}>请剪辑师拟方案</button></div>
    <p id="planStatus" role="status" class="sub"></p>
    <div id="proposal" hidden><p id="planText"></p><button class="block" type="button" id="takePlan">采用方案并预览起点</button></div>
    ${records.length?'<details><summary>最近的剪辑方案 · '+records.length+'</summary>'+records.slice(0,5).map(r=>'<p class="sub">'+when(r.reserved)+' · '+h(r.answer||r.error||'处理中')+'</p>').join('')+'</details>':''}
  </section>`
}
function frameReady(player,event,action){
  return new Promise((resolve,reject)=>{
    const dispose=()=>{
      clearTimeout(ticket)
      player.removeEventListener(event,ok)
      player.removeEventListener('error',fail)
    }
    const ok=()=>{dispose();resolve()}
    const fail=()=>{dispose();reject(Error('无法获取预览图，请换用浏览器可播放的素材，或关闭画面分享。'))}
    const ticket=setTimeout(fail,9000)
    player.addEventListener(event,ok)
    player.addEventListener('error',fail)
    action()
  })
}
async function sampleFrames(url,duration){
  const video=document.createElement('video')
  video.preload='auto';video.muted=true;video.playsInline=true
  try{
    await frameReady(video,'loadeddata',()=>{video.src=url})
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    const ratio=Math.min(1,384/Math.max(video.videoWidth,video.videoHeight))
    canvas.width=Math.max(1,Math.round(video.videoWidth*ratio))
    canvas.height=Math.max(1,Math.round(video.videoHeight*ratio))
    const frames=[]
    for(const fraction of [0.1,0.35,0.6,0.85]){
      const at=Math.round(duration*fraction*100)/100
      await frameReady(video,'seeked',()=>{video.currentTime=at})
      ctx.drawImage(video,0,0,canvas.width,canvas.height)
      frames.push({at,image:canvas.toDataURL('image/jpeg',0.62)})
    }
    return frames
  }finally{video.removeAttribute('src');video.load()}
}
$('#desk').addEventListener('click',async e=>{
  if(e.target.id!=='getPlan'||busy)return
  const btn=e.target,form=btn.form,player=$('#rawClip'),status=$('#planStatus')
  const proposal=$('#proposal'),source=originalClipUrl
  const question=form.elements.brief.value.trim(),shape=form.elements.shape.value
  const duration=Math.floor(player.duration*10)/10
  const shareFrames=form.elements.shareFrames.checked
  if(!source||!Number.isFinite(duration)||duration<1){status.textContent='请先选择一段可播放且时长至少 1 秒的视频。';return}
  if(!form.elements.rights.checked){status.textContent='请先确认素材使用权。';return}
  if(!question){status.textContent='请填写想要的风格、用途或时长。';form.elements.brief.focus();return}
  const contents='简报、原片时长和画幅'+(shareFrames?'，以及四张低清画面（可能包含人物或私人信息）':'，不包含音视频')
  if(!confirm('确认将'+contents+'交给 OpenAI？本次单独计费，占用 1 次额度，最多输出 280 token。不会直接生成或发布成片。'))return
  busy=true;btn.disabled=true;proposal.hidden=true
  status.textContent=shareFrames?'正在本机提取 4 张画面…':'剪辑师正在拟方案…'
  try{
    const frames=shareFrames?await sampleFrames(source,duration):[]
    if(!form.isConnected||source!==originalClipUrl||shareFrames!==form.elements.shareFrames.checked||!form.elements.rights.checked){
      status.textContent='素材或授权已变化，未发送。'
      return
    }
    const requestId=crypto.randomUUID()
    status.textContent='剪辑师正在拟方案…'
    await sync({type:'editPlan',duration,shape,question,requestId,frames,shareFrames,rights:true,confirm:true})
    const receipt=state.consults.find(c=>c.id===requestId)
    if(!form.isConnected||source!==originalClipUrl)return
    if(!receipt?.plan){status.textContent=receipt?.error||'未取得建议，请查看员工工作记录。';return}
    const plan=receipt.plan
    proposal.hidden=false
    status.textContent=(shareFrames?'基于 4 张采样图和简报':'仅基于简报，未分析画面')+' · 待你确认 · 未导出'
    $('#planText').textContent=receipt.answer
    $('#takePlan').onclick=()=>{
      if(source!==originalClipUrl)return
      for(const k of ['start','end','shape','caption'])form.elements[k].value=plan[k]
      player.pause();player.currentTime=plan.start
      player.scrollIntoView({block:'center'})
      status.textContent='已填入参数，请核实起止时间、标题和画幅后再点「生成 MP4」。'
    }
  }catch(error){status.textContent=error.message+'。未自动重试，请核对用量。'}
  finally{
    busy=false
    btn.disabled=!api.configured||api.used>=api.cap||state.disabled.includes('video-editor')
    if(btn.isConnected)form.querySelector('.editCoach .badge').textContent='今日还可用 '+Math.max(0,api.cap-api.used)+' 次'
  }
})
