import {randomBytes,timingSafeEqual} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

export function codespaceOrigin(env,port){
  if(env.CODESPACES!=='true')return ''
  const name=env.CODESPACE_NAME
  const domain=env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN||'app.github.dev'
  if(!name||!/^[a-z0-9][a-z0-9-]*$/i.test(name)||!/^[a-z0-9.-]+$/i.test(domain)||domain.includes('..'))throw Error('Missing or invalid Codespaces hostname')
  return 'https://'+name+'-'+port+'.'+domain
}

export function ownerCode(dir,env){
  const custom=env.BOOONANA_PASSWORD
  if(custom&&custom.trim().length>=12&&custom.length<=512&&!/^sk-/.test(custom)&&custom!==env.OPENAI_API_KEY)return {code:custom,generated:false}
  const location=join(dir,'owner-code.txt')
  try{writeFileSync(location,randomBytes(18).toString('base64url')+'\n',{mode:0o600,flag:'wx'})}
  catch(e){if(e.code!=='EEXIST')throw e}
  const code=readFileSync(location,'utf8').trim()
  if(code.length<20)throw Error('Owner code is invalid')
  return {code,generated:true}
}

const ttl=12*60*60
const cookie='__Host-booonana'
const loginPage=readFileSync(new URL('../web/owner.html',import.meta.url),'utf8')
export function ownerGate(origin,owner){
  if(!origin.startsWith('https://')||!owner?.code)throw Error('Owner sign-in requires HTTPS and a password')
  const sessions=new Map()
  let failures=[]
  const expected=Buffer.from(owner.code)
  const form=loginPage.replace('<!--HELP-->',owner.generated?
    '在自己的 Codespace 里打开 <code>.private/owner-code.txt</code>，复制登录码。若设置的密码不足 12 个字符，也请使用该文件。':
    '使用你在 GitHub Codespaces 的 BOOONANA_PASSWORD 栏设置的办公室密码。')
  return async function check(req,res,path){
    const now=Date.now()
    for(const [k,end] of sessions)if(end<=now)sessions.delete(k)
    const token=(req.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1)
    const reply=(code=200,note='')=>{
      res.setHeader('X-Booonana-Login','required')
      res.setHeader('Referrer-Policy','same-origin')
      res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
      res.writeHead(code,{'Content-Type':'text/html; charset=utf-8'})
      res.end(form.replace('<!--ERROR-->',note))
      return false
    }
    const redirect=value=>{
      res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(value?ttl:0))
      res.writeHead(303,{Location:'/'})
      res.end()
      return false
    }
    if(path==='/login'||path==='/logout'){
      if(req.method!=='POST'||req.headers.origin!==origin)return reply(403,'请从你的私人网址重新进入。')
      if(path==='/logout'){sessions.delete(token);return redirect('')}
      if(req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')return reply(400,'请通过登录表单提交。')
      failures=failures.filter(t=>now-t<60000)
      if(failures.length>=8)return reply(429,'尝试次数过多，请稍后再试。')
      let body=''
      req.setEncoding('utf8')
      for await(const part of req){body+=part;if(body.length>8192)return reply(413,'输入过长。')}
      const attempt=Buffer.from(new URLSearchParams(body).get('password')||'')
      if(attempt.length!==expected.length||!timingSafeEqual(attempt,expected)){
        failures.push(now)
        return reply(401,'登录信息不正确。请检查办公室密码或登录码。')
      }
      failures=[]
      const id=randomBytes(32).toString('base64url')
      sessions.clear()
      sessions.set(id,now+ttl*1000)
      return redirect(id)
    }
    if(sessions.has(token))return true
    if(path==='/'&&(req.method==='GET'||req.method==='HEAD'))return reply()
    res.writeHead(401,{'Content-Type':'application/json; charset=utf-8'})
    res.end('{"error":"请先登录私人办公室"}')
    return false
  }
}
