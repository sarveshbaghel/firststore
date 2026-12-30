const {path,fs,dir,loc,home,cp,fp,ff,exec,mod}=require('./kit.cjs'),sharp=mod('sharp'),assert=require('node:assert/strict');
const rows=JSON.parse(fs.readFileSync(loc(2,'narration.json'),'utf8'));
const selected=process.argv.slice(2),output=loc(1,'checks.json');
let summary=selected.length&&fs.existsSync(output)?JSON.parse(fs.readFileSync(output,'utf8')):{};for(let [j,[a,b,words]] of rows.entries()){assert(a<b&&b<=102&&a>=(rows[j-1]?.[1]||0));for(let ext of ['srt','vtt'])assert(fs.readFileSync(loc(10,'FirstStore.'+ext),'utf8').includes(words));assert(!/www\.|http:|https:|\.com\b|website|download|deploy/i.test(words))}
async function main(){
for(let f of fs.readdirSync(dir(12)).filter(x=>x.endsWith('.mp4')&&(!selected.length||selected.includes(x)))){
 const inp=loc(12,f),p=JSON.parse(cp.execFileSync(fp,['-v','error','-show_format','-show_streams','-of','json',inp])),v=p.streams.find(x=>x.codec_type==='video'),a=p.streams.find(x=>x.codec_type==='audio');
 const short=f.includes('30s'),vert=f.includes('vertical'),big=f.includes('4K'),n=short?900:3060;
 assert(a&&a.codec_name==='aac'&&v.codec_name==='h264'&&v.r_frame_rate==='30/1'&&+v.nb_frames===n);assert.equal(v.width,big?3840:vert?1080:1920);assert.equal(v.height,big?2160:vert?1920:1080);
 const data=exec(['-i',inp,'-vn','-ac','2','-ar','48000','-f','f32le','-']);let sig=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);let max=0,energy=0;for(let val of sig){max=Math.max(max,Math.abs(val));energy+=val*val}
 assert(max<1&&max>.05&&Math.abs(sig.length/96000-n/30)<.15);
 assert.equal(v.pix_fmt,'yuv420p');assert.equal(a.channels,2);assert(Math.abs(+p.format.duration-n/30)<.10);
 const out=path.join(home,f+'.jpg'),cols=vert?6:4,step=short?2:4,nr=Math.ceil(n/30/step/cols);
 exec(['-xerror','-threads','4','-i',inp,'-an','-vf','fps=1/'+step+',scale='+(vert?161:313)+':-2,tile='+cols+'x'+nr,'-frames:v','1','-q:v','2',out]);
 const report={width:v.width,height:v.height,frames:v.nb_frames,rate:'30',codec:v.codec_name,audio:a.codec_name,seconds:+p.format.duration,peakDB:+(20*Math.log10(max)).toFixed(2),rmsDB:+(10*Math.log10(energy/sig.length)).toFixed(2),bytes:+p.format.size};console.log(f,report);summary[f]=report;fs.writeFileSync(output,JSON.stringify(summary,null,2))
}
fs.writeFileSync(loc(1,'checks.json'),JSON.stringify(summary,null,2))}
main()
