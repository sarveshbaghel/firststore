const {fs,exec,path,dir,loc}=require('./kit.cjs'),cache=path.join(__dirname,'.frames');fs.mkdirSync(cache,{recursive:true});
if(!fs.existsSync(path.join(cache,'intro-120.png')))exec(['-i',loc(4,'intro.mp4'),'-compression_level','1',path.join(cache,'intro-%03d.png')]);
for(let f of fs.readdirSync(dir(6)).filter(f=>f.endsWith('.mp4'))){
 let k=f.slice(0,-4);if(!fs.existsSync(path.join(cache,k+'-0001.jpg')))exec(['-i',loc(6,f),'-vf','fps=15,scale=620:-2','-q:v','2',path.join(cache,k+'-%04d.jpg')]);
 console.log(k,fs.readdirSync(cache).filter(x=>x.startsWith(k+'-')).length)
}
