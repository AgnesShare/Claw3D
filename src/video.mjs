import {execFile,spawnSync} from 'node:child_process'
import {createReadStream} from 'node:fs'
import {mkdir,mkdtemp,rm,writeFile,rename,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {requireThat} from './profiles.mjs'
const run=promisify(execFile)
const options={env:{PATH:process.env.PATH},timeout:100000,killSignal:'SIGKILL',maxBuffer:1024*1024}
const shapes={portrait:[720,1280],square:[720,720],wide:[1280,720]}
export const canEdit=()=>['ffmpeg','ffprobe'].every(bin=>spawnSync(bin,['-version'],{...options,timeout:3000}).status===0)

export async function cutClip(dir,req,settings){
  const {start,end,shape,caption,mute}=settings
  requireThat(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end-start>=1&&end-start<=60,'需截取 1 至 60 秒的片段')
  requireThat(Object.hasOwn(shapes,shape)&&typeof caption==='string'&&Array.from(caption).length<=24&&!/[\x00-\x1f]/.test(caption),'请检查画幅和标题')
  requireThat(settings.rights===true,'请确认素材使用权')
  const size=Number(req.headers['content-length']??0)
  const maxBytes=64*1024*1024
  requireThat(size>=0&&size<=maxBytes,'视频文件限 64 MB')
  await mkdir(dir,{recursive:true,mode:0o700})
  const cwd=await mkdtemp(join(dir,'upload-'))
  try{
    const chunks=[]
    let bytes=0
    for await(const buf of req){bytes+=buf.length;requireThat(bytes<=maxBytes,'视频文件过大');chunks.push(buf)}
    requireThat(bytes>0&&(!size||bytes===size),'上传中断')
    const file=Buffer.concat(chunks)
    const input=file.toString('ascii',4,8)==='ftyp'?'mov':file.toString('hex',0,4)==='1a45dfa3'?'matroska':''
    requireThat(input,'请使用 MP4、MOV 或 WebM 视频')
    await writeFile(join(cwd,'source'),file,{mode:0o600})
    const format=['-protocol_whitelist','file','-f',input,'-threads','2']
    const probe=async args=>{
      try{return JSON.parse((await run('ffprobe',['-v','error','-select_streams','V:0','-show_entries','stream=width,height:format=duration','-of','json',...args],{...options,cwd})).stdout)}
      catch{throw Error('无法读取视频，请检查素材格式')}
    }
    const info=await probe([...format,'source'])
    const video=info.streams?.[0]
    requireThat(video&&video.width>0&&video.height>0&&video.width*video.height<=4096*2160&&video.width/video.height<=4&&video.height/video.width<=4,'需要常规画幅、不超过 4K 的视频')
    requireThat(end<=Number(info.format.duration)+0.05,'结束位置超过原片时长')
    const [w,h]=shapes[shape]
    const filters=['fps=25:start_time=0','scale='+w+':'+h+':force_original_aspect_ratio=increase:force_divisible_by=2','crop='+w+':'+h,'setsar=1']
    if(caption){
      await writeFile(join(cwd,'caption.txt'),caption,{mode:0o600})
      filters.push('drawtext=font=Noto Sans CJK SC:textfile=caption.txt:expansion=none:fontsize='+Math.min(48,Math.floor(w*.86/Array.from(caption).length))+':fontcolor=white:box=1:boxcolor=black@0.58:boxborderw=12:x=(w-tw)/2:y=h*0.78')
    }
    filters.push('fade=t=in:d=0.2','fade=t=out:st='+(end-start-0.25)+':d=0.25')
    const sound=mute?['-an']:['-map','0:a:0?','-c:a','aac','-b:a','128k']
    try{
      await run('ffmpeg',['-nostdin','-v','error','-filter_threads','2',...format,'-ss',String(start),'-i','source','-t',String(end-start),'-map','0:V:0',...sound,
        '-map_metadata','-1','-map_chapters','-1','-vf',filters.join(','),'-c:v','libx264','-threads','2','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart','clip.mp4'],{...options,cwd})
    }catch{throw Error('FFmpeg 剪辑失败或超时，请缩短片段或更换原片')}
    const output=await probe(['clip.mp4'])
    requireThat(output.streams?.[0]?.width===w&&output.streams[0].height===h&&Number(output.format.duration)>0,'无法验证输出片段')
    const id=crypto.randomUUID()
    await rename(join(cwd,'clip.mp4'),join(dir,id+'.mp4'))
    return {id,at:new Date().toISOString(),start,end,shape,caption,mute:!!mute,width:w,height:h,duration:Number(output.format.duration)}
  }finally{await rm(cwd,{recursive:true,force:true})}
}
export async function serveClip(dir,id,req,res){
  const file=join(dir,id+'.mp4')
  const meta=await stat(file).catch(()=>null)
  if(!meta){res.writeHead(404);res.end();return}
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),meta.size-1):meta.size-1
  if(start>end){res.writeHead(416);res.end();return}
  res.setHeader('Accept-Ranges','bytes')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  if(range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+meta.size)
  res.writeHead(range?206:200,{'Content-Type':'video/mp4','Content-Length':end-start+1})
  const stream=createReadStream(file,{start,end})
  stream.on('error',()=>res.destroy())
  res.on('close',()=>stream.destroy())
  stream.pipe(res)
}
