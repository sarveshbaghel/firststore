const {home,fs,dir,path,cp,loc,mod,ff,fp}=require('./kit.cjs'),sharp=mod('sharp');
async function sheet(f){
 const name=f.split('.')[0],input=loc(6,f),json=JSON.parse(cp.execFileSync(fp,['-v','error','-show_format','-show_streams','-of','json',input]));
 const v=json.streams[0];console.log(name,v.width,v.height,json.format.duration,v.nb_frames);
 const out=path.resolve(home,name+'-grid.jpg');
 cp.execFileSync(ff,['-v','error','-y','-i',input,'-vf','fps=1,scale=120:-2,tile=7x'+Math.ceil(+json.format.duration/7),'-frames:v','1','-q:v','3',out])
}
(async()=>{for(let f of fs.readdirSync(dir(6)).filter(q=>q.endsWith('.mp4')))await sheet(f)})()
