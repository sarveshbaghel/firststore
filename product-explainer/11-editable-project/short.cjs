const {fs,loc,exec}=require('./kit.cjs');
// 900 frames from the master. Stop before the next product title enters.
const ranges=[[130,636],[897,1021],[2429,2569],[2930,3060]];
const select=ranges.map(([a,b])=>'between(n,'+a+','+(b-1)+')').join('+');
const sound=ranges.map(([a,b],i)=>'[0:a]atrim=start_sample='+a*1600+':end_sample='+b*1600+',asetpts=PTS-STARTPTS,afade=t=in:d=0.055,afade=t=out:st='+((b-a)/30-.08)+':d=0.08[a'+i+']').join(';')+';'+ranges.map((_,i)=>'[a'+i+']').join('')+'concat=n=4:v=0:a=1[a]';
const chain="[0:v]select='"+select+"',setpts=N/(30*TB)[out];"+sound;
exec(['-threads','3','-i',loc(12,'FirstStore.mp4'),'-filter_complex',chain,'-map','[out]','-map','[a]','-threads','4','-pix_fmt','yuv420p','-c:v','libx264','-r','30','-crf','16','-preset','veryfast','-c:a','aac','-b:a','192k','-movflags','+faststart',loc(12,'FirstStore-30s.mp4')])
// Map the source cues to the edit without changing the wording.
let offset=0,cues=[];
const lines=JSON.parse(fs.readFileSync(loc(2,'narration.json'),'utf8'));
for(let [start,end] of ranges){
  for(let [a,b,text] of lines){
    let s=Math.max(start/30,a),e=Math.min(end/30,b);
    if(e>s)cues.push([offset+s-start/30,offset+e-start/30,text]);
  }
  offset+=(end-start)/30;
}
if(Math.abs(offset-30)>.0001||cues.length!==8||cues.some(([a,b])=>b-a<1))throw Error('Check promo timings');
for(let ext of ['srt','vtt']){
  let tc=t=>new Date(Math.round(t*1000)).toISOString().slice(11,23).replace('.',ext==='srt'?',':'.');
  fs.writeFileSync(loc(10,'FirstStore-30s.'+ext),(ext==='vtt'?'WEBVTT\n\n':'')+cues.map(([a,b,t],i)=>[i+1,tc(a)+' --> '+tc(b),t].join('\n')).join('\n\n')+'\n');
}
