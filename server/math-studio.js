"use strict";
const ID = /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
const templates = {
  'generic/counting': [1,12,1,12,1],
  'generic/base_ten_blocks': [1,9,10,90,10],
  'generic/tens_strategies': [1,9,10,90,10],
  'generic/rectangle_area': [1,10,1,10,1],
  'generic/tiger_zoo': [1,5,1,6,1],
  'generic/fishing_challenge': [1,10,1,10,1]
};
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
function validLesson(p){
  if (!p || !Object.hasOwn(templates,p.template) || p.grade!==3 || !Array.isArray(p.operands) || p.operands.length!==2) return false;
  const [a,b]=p.operands, [amin,amax,bmin,bmax,step]=templates[p.template];
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<amin||a>amax||b<bmin||b>bmax||b%step!==0)return false;
  if(p.template!=='generic/counting')return p.operation==='multiplication';
  return ['addition','subtraction','multiplication','division'].includes(p.operation) && (p.operation!=='subtraction'||a>=b) && (p.operation!=='division'||a%b===0);
}
async function body(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>16384)throw Error('Request too large');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString());}
async function handleMathStudio(req,res,base){
  // No end-user authentication: restrict access at the network or gateway layer.
  if(!process.env.EDITOR_API_KEY)return send(res,503,{error:'Math studio not configured'});
  const path=(req.url||'').split('?')[0].slice('/api/math-studio'.length);
  let upstreamPath,payload;const method=req.method;
  try {
    if(method==='POST'&&path==='/lessons/generate'){
      const p=await body(req);if(!validLesson(p))return send(res,400,{error:'Invalid template, operation, grade or operands'});
      upstreamPath='/api/v1/lessons/generate';payload={grade:3,operation:p.operation,operands:p.operands,template:p.template,use_ai:false,publish:true};
    }else{
      const lesson=/^\/lessons\/([^/]+)\/videos\/generate$/.exec(path);
      const job=/^\/videos\/([^/]+)(\/playback-url)?$/.exec(path);
      if(method==='POST'&&lesson&&ID.test(lesson[1])){
        upstreamPath=`/api/v1/lessons/${lesson[1]}/videos/generate`;
        payload={use_ai:false,source_mode:'lesson_json_and_html',renderer:'browser',narration:'azure',voice:'en-US-JennyNeural',publish:true};
      }else if(method==='GET'&&job&&ID.test(job[1]))upstreamPath=`/api/v1/videos/${job[1]}${job[2]||''}`;
      else return send(res,404,{error:'Not found'});
    }
  }catch(_){return send(res,400,{error:'Invalid request body'});}
  try{
    const url=new URL(upstreamPath,base);if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid upstream');
    const upstream=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(90000),headers:{'X-Editor-Key':process.env.EDITOR_API_KEY,'Accept':'application/json',...(payload?{'Content-Type':'application/json'}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
    const chunks=[];let size=0;for await(const chunk of upstream.body){size+=chunk.length;if(size>32*1024*1024)throw Error('Response too large');chunks.push(Buffer.from(chunk));}
    const result=JSON.parse(Buffer.concat(chunks).toString());
    if(!upstream.ok)return send(res,upstream.status,{error:typeof result.detail==='string'?result.detail.slice(0,2000):'Mathematics API request failed'});
    if(path.endsWith('/playback-url')){const u=new URL(result.playback_url);if(u.protocol!=='https:'||!u.hostname.endsWith('.blob.core.windows.net')||!u.searchParams.has('sig')||u.username||u.password)throw Error('Invalid playback URL');return send(res,200,{playback_url:u.href});}
    return send(res,upstream.status,result);
  }catch(_){return send(res,502,{error:'Mathematics API unavailable or invalid response'});}
}
module.exports={handleMathStudio,validLesson};
