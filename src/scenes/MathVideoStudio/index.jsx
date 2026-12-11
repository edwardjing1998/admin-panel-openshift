import React, { useState, useEffect } from 'react';
import { Alert, Box, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
const options = {'generic/counting':[3,4], 'generic/base_ten_blocks':[5,20], 'generic/tens_strategies':[4,30], 'generic/rectangle_area':[6,4], 'generic/tiger_zoo':[3,4], 'generic/fishing_challenge':[4,5]};
async function request(path,payload){
  const response=await fetch('/api/math-studio'+path,{method:payload?'POST':'GET',headers:payload?{'Content-Type':'application/json'}:{},...(payload?{body:JSON.stringify(payload)}:{})});
  const data=await response.json();if(!response.ok)throw new Error(data.error||`HTTP ${response.status}`);return data;
}
export default function MathVideoStudio(){
  const [template,setTemplate]=useState('generic/tiger_zoo'),[operation,setOperation]=useState('multiplication'),[a,setA]=useState('3'),[b,setB]=useState('4');
  const [lesson,setLesson]=useState(null),[job,setJob]=useState(null),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const jobId=job?.job_id, status=job?.status;
  const running=['QUEUED','RUNNING','PENDING'].includes(status);
  useEffect(()=>{
    if(!jobId||!running)return undefined;
    let active=true, timer;
    async function poll(){try{const next=await request(`/videos/${jobId}`);if(active)setJob(next);}catch(e){if(active)setError(e.message);}finally{if(active)timer=setTimeout(poll,5000);}}
    timer=setTimeout(poll,5000);return()=>{active=false;clearTimeout(timer);};
  },[jobId,running]);
  async function run(fn){setBusy(true);setError('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}}
  const locked=busy||running;
  return <Box p={3}><Typography variant="h3" gutterBottom>Mathematics Video Studio</Typography><Typography sx={{mb:2}}>Generate an interactive lesson, then create an Azure-narrated video.</Typography>
    <Stack spacing={2}>
      <Paper sx={{p:2}}><Stack spacing={2}>
        <TextField select label="Generic template" value={template} disabled={locked} onChange={e=>{setTemplate(e.target.value);setOperation('multiplication');setA(String(options[e.target.value][0]));setB(String(options[e.target.value][1]));}}>{Object.keys(options).map(t=><MenuItem key={t} value={t}>{t}</MenuItem>)}</TextField>
        <TextField select label="Operation" value={operation} disabled={locked||template!=='generic/counting'} onChange={e=>setOperation(e.target.value)}>{['addition','subtraction','multiplication','division'].map(o=><MenuItem key={o} value={o}>{o}</MenuItem>)}</TextField>
        <Stack direction={{xs:'column',sm:'row'}} spacing={2}><TextField label="First operand" type="number" value={a} disabled={locked} onChange={e=>setA(e.target.value)}/><TextField label="Second operand" type="number" value={b} disabled={locked} onChange={e=>setB(e.target.value)}/></Stack>
        <Typography>Grade 3 · Local lesson planner · Azure narration · Jenny Neural</Typography>
        <Button variant="contained" disabled={locked||!a.trim()||!b.trim()} onClick={()=>run(async()=>{setLesson(null);setJob(null);setUrl('');setLesson(await request('/lessons/generate',{grade:3,template,operation,operands:[Number(a),Number(b)]}));})}>Generate interactive lesson</Button>
      </Stack></Paper>
      {error&&<Alert severity="error">{error}</Alert>}
      {lesson&&<Paper sx={{p:2}}><Stack spacing={2}><Typography variant="h5">{lesson.lesson?.lesson?.title} · {lesson.lesson?.template}</Typography><Typography>Lesson ID: {lesson.lesson?.lesson?.lesson_id}</Typography>
        {lesson.html&&<iframe title="Interactive lesson preview" sandbox="allow-scripts" srcDoc={lesson.html} style={{width:'100%',height:600,border:'1px solid #888',background:'white'}}/>}
        <Button variant="contained" disabled={locked} onClick={()=>run(async()=>{setJob(null);setUrl('');setJob(await request(`/lessons/${lesson.lesson.lesson.lesson_id}/videos/generate`,{}));})}>Generate narrated MP4</Button></Stack></Paper>}
      {job&&<Paper sx={{p:2}}><Stack spacing={2}><Typography>Job ID: {jobId}</Typography><Typography>Status: {status} {job.renderer?`· ${job.renderer}`:''}</Typography>{running&&<Typography>Checking status every five seconds...</Typography>}{status==='FAILED'&&<Alert severity="error">{job.error||'Video generation failed.'}</Alert>}
        {status==='SUCCEEDED'&&<Button variant="contained" disabled={busy} onClick={()=>run(async()=>setUrl((await request(`/videos/${jobId}/playback-url`)).playback_url))}>Load video / refresh playback link</Button>}
        {url&&<><video controls src={url} style={{width:'100%',maxHeight:600}}/><Button component="a" href={url} target="_blank" rel="noopener noreferrer">Open or save MP4</Button></>}
      </Stack></Paper>}
    </Stack></Box>;
}
