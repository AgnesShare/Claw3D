let activeDepartment='',roomIndex=0
function refreshRooms(){
  const groups=roomsFor(state)
  const picker=$('#roomPicker')
  picker.innerHTML=groups.map((g,i)=>`<option value="${i}">${g.name} · ${g.members.length}</option>`).join('')
  picker.value=String(roomIndex)
  const frame=$('#office')
  const data=JSON.stringify(groups[roomIndex].members)
  if(frame.dataset.team!==data){
    officeReady=false
    frame.dataset.team=data
    frame.srcdoc=officeMarkup
  }
}
$('#roomPicker').onchange=e=>{focusEmployee='';roomIndex=Number(e.target.value);refreshRooms()}
function talkTo(id){
  const index=directory(state).findIndex(r=>r.id===id)
  if(index<0||state.disabled.includes(id))return
  focusEmployee=id
  roomIndex=Math.floor(index/7)
  refreshRooms()
  showOffice(true)
  goToEmployee()
}
const picture=r=>portraits[r.look||r.id]
function employeeCard(r){
  const memories=(state.memories[r.id]||[]).filter(m=>m.job)
  const {waiting,active,off,status,done}=activity(r)
  const chats=(state.consults||[]).filter(c=>c.employee===r.id)
  const work=employeeWork(r)
  const location=roomsFor(state).find(g=>g.members.some(m=>m.id===r.id)).name
  return `<section class="box staff" style="--team:${r.color}">
    <div class="row spread"><div class="row"><img src="${picture(r)}" alt="${h(r.accessory)}" class="profile" style="background:${r.color}14"><div><h3>${h(r.name)}</h3><small>${h(r.department)}</small></div></div><span class="badge">${status}</span></div>
    <p class="roleLabel">${h(r.title&&r.title!==r.name?r.title+' · ':'')}${location}</p>
    <p>${h(r.systemPrompt)}</p>
    <p class="sub">${r.tool==='consult'?'岗位咨询 · '+chats.length+' 条记录':'待处理 '+waiting.length+'　完成 '+done}　·　${api.configured?'OpenAI 已配置':'API 未连接'}</p>
    ${active?'<button class="link" data-action="job" data-id="'+active.job.id+'">'+h(active.job.command)+'</button>':''}
    ${work.page?'<button class="link" data-action="'+work.page+'">'+work.title+' ↗</button>':''}
    <details><summary>工作记录 · ${memories.length+chats.length+work.count}</summary>${work.recent}${memories.map(m=>`<div><button class="link" data-action="job" data-id="${m.job}">${when(m.at)}　${h(m.result)}</button></div>`).join('')}
    ${chats.map(c=>`<p class="sub">${when(c.reserved)} · ${h(c.question)}<br>${h(c.answer||c.error||'正在请求')}</p>`).join('')}
    ${!memories.length&&!chats.length&&!work.count?'<p class="sub">还没有工作记录。</p>':''}</details>
    <div class="row line spread"><button class="primary" data-action="talk" data-id="${r.id}" ${off?'disabled':''}>发消息 ↗</button>
    <button class="link" data-team="similar" data-id="${r.id}">新增同岗</button>
    <button class="link" data-action="toggle"  data-id="${r.id}">${off?'启用':'停用'}岗位</button></div></section>`
}
function team(){
  const list=directory(state),depts=divisions(state)
  const subset=list.filter(r=>!activeDepartment||r.department===activeDepartment)

  return `<div class="row spread"><div>${title('BOOONANA　/　PEOPLE','香蕉员工团队',depts.length+' 个部门 · '+list.filter(r=>!state.disabled.includes(r.id)).length+' 位已启用 · '+roomsFor(state).length+' 间办公室')}</div>
    <div class="row"><button data-team="division">＋ 新增部门</button><button class="yellow" data-team="hire">＋ 新增员工</button></div></div>
    <div class="categories">${['',...depts].map((d,i)=>`<button data-team="filter" data-n="${i}" aria-pressed="${activeDepartment===d}">${h(d||'全部员工')} <small>${d?list.filter(r=>r.department===d).length:list.length}</small></button>`).join('')}</div>
    <p class="sub">选择部门查看员工，或点击「新增同岗」沿用现有职责。每间办公室最多七人，新员工自动分配位置。</p>
    ${activeDepartment?`<div class="block row spread"><h2>${h(activeDepartment)}</h2><button class="link" data-team="hire">在此部门新增员工 ＋</button></div>`:''}
    ${subset.length?'<div class="grid">'+subset.map(employeeCard).join('')+'</div>':'<p class="box">此部门尚无员工。点击上方的新增员工，填写岗位与职责。</p>'}
    <p class="sub block">新增同岗会沿用岗位职责。新员工可提供岗位咨询，不会自动获得对外联系或发布权限。</p>`
}
const editor=document.createElement('dialog')
editor.id='personDialog'
document.body.appendChild(editor)
function openEditor(kind,preset=null){
  const hire=kind==='hire'
  const current=preset?.department||activeDepartment||divisions(state)[0]
  editor.innerHTML=`<form id="onboard">
    <div class="row spread"><span class="cap">BOOONANA　/　PEOPLE</span><button type="button" class="link" data-close aria-label="关闭">✕</button></div>
    <h2>${hire?'新增香蕉员工':'新增部门'}</h2>
    <label>${hire?'员工姓名':'部门名称'}<input name="name" required maxlength="${hire?24:22}" placeholder="${hire?'例如 小麦':'例如 客户增长部'}" value="${h(preset?.name||'')}"></label>
    ${hire?`<div class="fields"><label>所属部门<select name="department" required>${divisions(state).map(d=>`<option ${current===d?'selected':''} value="${h(d)}">${h(d)}</option>`).join('')}</select></label>
    <label>岗位名称<input name="title" required maxlength="32" placeholder="例如 内容编辑" value="${h(preset?.title||'')}"></label></div>
    <label>岗位职责与工作要求<textarea required name="systemPrompt" maxlength="240" rows="3" placeholder="请描述该员工的专长、工作重点和交付要求">${h(preset?.systemPrompt||'')}</textarea></label>
    <label>选择 3D 香蕉造型</label><div class="looks">${roles.map((r,i)=>`<label title="${r.accessory}"><input type="radio" name="look" value="${r.id}" ${i===directory(state).length%7?'checked':''}><img src="${picture(r)}" alt="${r.accessory}"></label>`).join('')}</div>
    <p class="sub">新增员工可以接受岗位咨询，不会自动调用付费服务。不可填写密钥或客户敏感信息。</p>`:''}
    <p role="alert" class="formError"></p>
    <div class="line row spread"><button type="button" data-close>取消</button><button type="submit" class="yellow">${hire?'加入办公室':'创建部门'}</button></div>
  </form>`
  editor.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>editor.close())
  editor.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const values=Object.fromEntries(new FormData(e.target))
    if(hire)values.systemPrompt=values.systemPrompt.replace(/\s+/g,' ').trim()
    act({type:kind,...values})
  }
  editor.showModal()
}
$('#desk').addEventListener('click',e=>{
  const b=e.target.closest('[data-team]')
  if(!b)return
  const {team:kind,n}=b.dataset
  if(kind==='filter'){activeDepartment=['',...divisions(state)][Number(n)];render();return}
  if(kind==='similar'){
    const r=directory(state).find(r=>r.id===b.dataset.id)
    openEditor('hire',{...r,name:'',title:r.title||r.name})
    return
  }
  openEditor(kind)
})
