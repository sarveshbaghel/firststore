const fs=require('fs'),path=require('path'), cp=require('child_process'),root=path.resolve(__dirname,'..'),deps=path.resolve(root,'../node_modules/firststore-brand'),home=fs.existsSync(deps)?deps:path.join(__dirname,'.proofs'),dir=n=>path.join(root,fs.readdirSync(root).find(f=>f.startsWith(('0'+n).slice(-2)+'-'))),loc=(n,f)=>path.join(dir(n),f);
fs.mkdirSync(home,{recursive:true});
function mod(m){return require(require.resolve(m,{paths:[__dirname,home]}))}
const bin=x=>process.env[x.toUpperCase()]||path.join(path.dirname(require.resolve('@'+x+'-installer/win32-x64/package.json',{paths:[__dirname,home]})),x+'.exe'),ff=bin('ffmpeg'),fp=bin('ffprobe');
const exec=(args)=>cp.execFileSync(ff,['-y','-loglevel','error',...args],{maxBuffer:64*1024*1024});
module.exports={root,home,fs,path,cp,dir,loc,mod,ff,fp,exec};
