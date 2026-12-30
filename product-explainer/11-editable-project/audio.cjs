const {exec,loc,fs}=require('./kit.cjs');
const sr=48000,n=sr*102;
function pcm(f,ch=1){let b=exec(['-i',f,'-ar','48000','-ac',String(ch),'-f','f32le','-']);return new Float32Array(b.buffer,b.byteOffset,b.length/4)}
function write(f,data,ch=1){let b=Buffer.alloc(44+data.length*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(ch,22);b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2*ch,28);b.writeUInt16LE(2*ch,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);for(let i=0;i<data.length;i++)b.writeInt16LE(Math.round(Math.min(.99,Math.max(-.99,data[i]))*32767),44+2*i);fs.writeFileSync(f,b)}
const voice=new Float32Array(n),mix=new Float32Array(n*2),bed=pcm(loc(9,'instrumental.wav'),2),fx=pcm(loc(9,'foley.wav'));
function level(a){let power=[],v=0;for(let j=0;j<a.length;j++){v+=a[j]**2;if(j%2400===2399){power.push(Math.sqrt(v/2400));v=0}}power.sort((a,b)=>b-a);return power[Math.floor(power.length*.17)]||.001}
function place(out,a,start,end,at,rms,fade=.022){
 let v=a.subarray(Math.round(start*sr),Math.round(end*sr)),gain=rms/level(v);
 for(let i=0;i<v.length;i++)out[i+Math.round(at*sr)]+=v[i]*gain*Math.min(1,i/(sr*fade),(v.length-i)/(sr*fade))
}
for(let [i,off] of [4,22,38,54.4,72,86.1].entries()){
 const a=pcm(loc(8,'scene-'+i+'.wav'));
 const regions=[[[.23,16.105]],[[.4,16]],[[.21,16]],[[.035,12.7],[12.9,17.5]],[[.49,13.97]],[[1.35,3.65],[4.84,15.88]]][i];
 for(let [s,e] of regions)place(voice,a,s,e,off+s,.129)
}
for(let i=0;i<n;i++)voice[i]=.84*Math.tanh(voice[i]/.84);
// Fit pauses between phrases to the locked picture, preserving the spoken words.
function move(start,end,delta){
 const s=Math.round(start*sr),e=Math.round(end*sr),v=voice.slice(s,e);
 voice.fill(0,s,e);
 for(let i=0;i<v.length;i++)voice[s+i+Math.round(delta*sr)]+=v[i]*Math.min(1,i/320,(v.length-i)/320)
}
move(27.55,30.17,-.245);
move(40.32,41.71,-.16);
move(87.48,89.82,-.30);
move(90.94,93.84,-.44);
move(94.18,97.56,.165);
function consonant(data,t,a,b,gain){
 const i=Math.round(t*sr),s=Math.round(a*sr),n=Math.round((b-a)*sr),fade=840;
 const old=data.slice();data.copyWithin(i+n-fade,i,Math.round(53.75*sr));
 for(let j=0;j<n;j++){
 let u=Math.min(1,j/fade,(n-j)/fade);
 data[i+j]=(1-u)*(j<fade?old[i+j]:old[i+j-n+fade])+u*gain*old[s+j];
 }
}
// Reinforce the final consonant of "arrives" using the same speaker's "leaves".
consonant(voice,53.32,10.459,10.532,1.3);
write(loc(8,'firststore-voice.wav'),voice);exec(['-i',loc(8,'firststore-voice.wav'),'-codec:a','libmp3lame','-q:a','2',loc(8,'firststore-voice.mp3')]);
const cues=new Float32Array(n);for(let t of [1.68,22.8,31.9,35.8,38.2,42.4,46.35,51.7,59.26,60.8,62.1,65.1])place(cues,fx,1.08,1.31,t,.01,.008);
for(let t of [13.64,53.82,67.15,81.04,90])place(cues,fx,.29,1.02,t,.009)
for(let t of [29.6,72,96.6])place(cues,fx,5.89,6.88,t,.008)
write(loc(9,'effects.wav'),cues);
const gain=.028/level(bed);
for(let i=0;i<n;i++){
 let t=i/sr,duck=(t<4?1.4:1)*Math.min(1,(102-t)/1.6);
 for(let j=0;j<2;j++){let p=2*i+j;let music=bed[p];if(t>=91)music+=bed[p-2*sr*48]*Math.min(1,(t-91)/2)*Math.min(1,(102-t)/1.5);
 mix[p]=.93*Math.tanh((voice[i]+music*gain*duck+cues[i])/.93)}
}
write(loc(9,'mix.wav'),mix,2);
const rows=JSON.parse(fs.readFileSync(loc(2,'narration.json'),'utf8')),time=(s,comma=false)=>new Date(Math.round(s*1000)).toISOString().slice(11,23).replace('.',comma?',':'.');
for(let t of ['vtt','srt'])fs.writeFileSync(loc(10,'FirstStore.'+t),(t==='vtt'?'WEBVTT\n\n':'')+rows.map(([a,b,line],i)=>(i+1)+'\n'+time(a,t==='srt')+' --> '+time(b,t==='srt')+'\n'+line).join('\n\n')+'\n');
fs.writeFileSync(loc(2,'script.md'),'# FirstStore | Chai for friends\n\n'+rows.map(([a,b,s])=>time(a).slice(3,8)+'  '+s).join('\n\n')+'\n')

