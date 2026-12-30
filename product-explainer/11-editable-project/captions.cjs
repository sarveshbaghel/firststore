const {fs,loc}=require('./kit.cjs');
const assert=require('node:assert/strict'),rows=JSON.parse(fs.readFileSync(loc(2,'narration.json'),'utf8'));
let pcm=fs.readFileSync(loc(8,'firststore-voice.wav'));assert.equal(pcm.readUInt32LE(24),48000);assert.equal(pcm.length,44+102*96000);
let rms=[];
for(let i=44;i<pcm.length;i+=960){
 let p=0;for(let k=i;k<i+960;k+=2)p+=(pcm.readInt16LE(k)/32768)**2;
 rms.push(Math.sqrt(p/480));
}
let time=t=>new Date(Math.round(t*1000)).toISOString().slice(11,23);
const cues=rows.map(([a,b,s],i)=>{
 const times=time(a)+' --> '+time(b);
 for(let ext of ['vtt','srt'])assert(fs.readFileSync(loc(10,'FirstStore.'+ext),'utf8').replaceAll('\r','').includes((ext==='srt'?times.replaceAll('.',','):times)+'\n'+s));
 let inCue=rms.slice(Math.round(100*a),Math.round(100*b)),on=x=>x>.010;
 assert(inCue.some(on));
 return {cue:i+1,times,firstEnergyOffsetMs:inCue.findIndex(on)*10,lastEnergyGapMs:(inCue.length-1-inCue.findLastIndex(on))*10};
});
let outside=[],inGap=0;
for(let [i,v] of rms.entries()){
 if(v>.010&&!rows.some(([a,b])=>a<=i/100&&b>=i/100)){
 if(!inGap)outside.push([i/100,0]);inGap++;outside.at(-1)[1]=inGap*10
 }else inGap=0
}
const gaps=outside.filter(([i,d])=>d>=60);
console.log(cues.map(c=>[c.cue,c.firstEnergyOffsetMs,c.lastEnergyGapMs].join('/')).join(' '),gaps);
fs.writeFileSync(loc(1,'caption-check.json'),JSON.stringify({sampleRate:48000,thresholdRMS:0.01,windowMs:10,cues,energyOutsideCues60msOrMore:gaps},null,2));
