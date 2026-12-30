const {fs,path,cp,loc,dir,mod,home,ff,exec}=require('./kit.cjs'),{createCanvas,Path2D,loadImage}=mod('@napi-rs/canvas'),sharp=mod('sharp');
const rows=JSON.parse(fs.readFileSync(loc(2,'narration.json'),'utf8')),mode=process.argv[2]||'proof',tall=mode.includes('vertical'),scale=mode.includes('4k')?2:1,w=(tall?1080:1920)*scale,h=(tall?1920:1080)*scale,C=createCanvas(w,h),c=C.getContext('2d'),images={};
const ink='#132A1C',green='#1F7A4D',amber='#F5A623',cream='#FAF7F4',dark='#0B1F16',mint='#D9EFDD',white='#FFFFFF';
const clamp=x=>Math.min(1,Math.max(0,x)),S=(t,a,b)=>{let u=clamp((t-a)/(b-a));return u*u*(3-2*u)},out=x=>1-(1-clamp(x))**3;
const W=(x,y,k,a,fn)=>{c.save();c.translate(x,y);c.rotate(a);c.scale(k,Math.abs(k));fn();c.restore()};
function paint(f,s,width,p){if(f){c.fillStyle=f;p?c.fill(p):c.fill()}if(s){c.strokeStyle=s;c.lineWidth=width;p?c.stroke(p):c.stroke()}}
function B(x,y,w,h,r,f,s,d){if(!r&&!s){c.fillStyle=f;c.fillRect(x,y,w,h);return}c.beginPath();c.roundRect(x,y,w,h,r);paint(f,s,d)}
function E(x,y,w,h,f){c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);paint(f)}
function L(x,y,u,v,f,d){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);paint(null,f,d)}
function P(p,f,s,d){paint(f,s,d,new Path2D(p))}
function tx(text,x,y,size,col=ink,weight=700,align='left',font='Segoe UI'){c.textAlign=align;c.textBaseline='middle';c.font=weight+' '+size+'px "'+font+'"';c.fillStyle=col;c.fillText(text,x,y)}
function im(key,x,y,width,height){const m=images[key];c.drawImage(m,x,y,width,height||width*m.height/m.width)}
function clip(x,y,w,h,r,fn){c.save();c.beginPath();c.roundRect(x,y,w,h,r);c.clip();fn();c.restore()}
const g={c,box:B,oval:E,shape:P,line:L,wrap:W,ink,green,amber,cream,tx,im,smooth:S};Object.assign(g,require(loc(5,'cast.cjs'))(g));const scenes=require(loc(7,'scenes.cjs'))(g);
const {bottle,packet,mug,bag}=g;
function label(s,x,y,color=green){E(x+7,y,7,7,amber);tx(s,x+31,y-2,27,color,700)}
function title(t,t0,x,y,str,col=ink,size=102){
 str.split('|').forEach((line,j)=>{const a=out((t-t0-.1*j)/.65);c.save();c.globalAlpha*=a;tx(line,x,y+j*size*1.05+40*(1-a),size,col,700,'left','Georgia');c.restore()})
}
function device(x,y,width,key,t,tilt=0){
 W(x,y,width/500,tilt,()=>{
 c.save();c.shadowColor='#0B1F163D';c.shadowOffsetY=21;c.shadowBlur=42;B(-246,-477,492,954,72,'#274238');c.restore();
 B(-255,-257,14,106,6,'#414C48');B(239,-191,15,154,6,'#414C48');B(-250,-480,500,960,74,'#54625B','#14251E',3);
 B(-246,-476,492,952,70,'#111714');clip(-233,-464,466,928,58,()=>{
 let zoom=1,fy=0;
 const hits=[[26.19,268,377],[27.82,113,377],[31.95,344,873],[35.38,762,873],[37.6,322,1664],[41.68,628,1496],[44.87,628,1496],[50.52,628,1496],[58.52,243,567],[60.9,572,462],[62.96,572,512],[65.5,432,567]];
 let lift=(a,b)=>S(t,a,a+.6)-S(t,b-.6,b);
 zoom+=.05*lift(29.7,37.35)+.045*lift(45.45,49.7)+.035*lift(55.08,64.9);fy=t<40?0:-212;
 W(0,fy*(1-zoom),zoom,0,()=>{im(key,-233,-465,466,932);
 for(let [h,u,v] of hits){let z=(t-h+.29)/.57;if(z<=0||z>=1)continue;
 let x=(u-432)*466/864,y=(v-864)*932/1728;
 
 c.save();c.globalAlpha*=Math.sin(z*Math.PI);E(x,y,15,15,'#F5A62366');c.beginPath();c.arc(x,y,13+19*z,0,Math.PI*2);paint(null,amber,4);c.restore()
 }
 })
 });
 E(0,-444,10,10,'#0A140F');E(2,-445,3,3,'#293A3F')
 })
}
const steps=[
 [21.6,'CUSTOMER','Open the|shop.','shelves'],[24.1,'CUSTOMER','Browse the|shelves.','shelves'],[29.9,'CUSTOMER','Fresh milk.','one'],[34.05,'CUSTOMER','Something|to dunk.','two'],[37.9,'CHECKOUT','Check the|basket.','cart'],[41.6,'CHECKOUT','Send it|home.','address'],[45.1,'CHECKOUT','See the full|total.','payment'],[49.8,'CHECKOUT','Pay at the|door.','payment'],[52.1,'CHECKOUT','Order|placed.','success'],
 [54.25,'PARTNER STORE','A new order.','new'],[59,'PARTNER STORE','Pick each|item.','picking'],[64,'PARTNER STORE','Pack the|bag.','packed']];
function demo(t,key){
 const j=steps.findLastIndex(a=>t>=a[0]),[t0,l,s,k]=steps[j],seller=j>=9,phoneKey=key||k;
 B(0,0,1920,1920,0,seller?'#FFE6C4':j>=4?mint:cream);
 const a=S(t,t0,t0+.45),x=tall?540:1380+19*Math.sin(t*.8);
 E(x,tall?1118:556,tall?540:550,tall?540:550,seller?'#F8CB80':j>=4?'#B6DFC4':'#D9EFDD');
 if(!tall){
 label(l,133,117);im('word',129,864,234);tx('Android demo  /  Sample data',394,889,22,ink,500);
 if(seller){
 title(t,t0,138,220,j===10?'Pick each item.':j===11?'Pack the bag.':'A new order.',ink,81);
 W(52,97,.82,0,()=>scenes.shop(t,475))
 }else{
 title(t,t0,127,298,s,ink,104);
 let p=S(t,21.6,22.45);W(382,655+Math.sin(t*2)*7,p,0,()=>{
 if(j<2){B(-238,-81,438,151,40,white);clip(-218,-64,117,117,28,()=>im('app',-218,-64,117));tx('FirstStore',-75,-25,40,ink);tx('Customer Shop',-74,24,29,green,500)}
 if(j===2||j===3){E(-103,24,115,115,'white');W(-100,12,1,-.12+.04*Math.sin(t*3),()=>bottle(0,0,0,true));if(j>=3){W(149,30,out((t-34.1)/.5),.12,()=>{E(0,0,101,101,white);packet(0,0,.08)})}}
 if(j===4){B(-259,-114,714,250,34,white);let v=images.cart; c.drawImage(v,28,305,811,292,-248,-109,683,246)}
 if(j===5){P('M-155 73 L-155 -26 L-62 -103 L33 -26 V73Z',white);B(-94,-1,61,74,6,green);L(-176,-14,-62,-112,green,17);L(-62,-112,54,-14,green,17);E(93,-79,43,43,amber);E(93,-79,15,15,cream)}
 if(j===6||j===7){B(-250,-97,508,184,32,white);tx(j===6?'Items + delivery':'Payment method',-219,-49,31,green,600);tx(j===6?'₹109 + ₹20':'Cash on delivery',-219,21,48,ink)}
 if(j===8){E(0,0,104,104,green);L(-39,0,-10,32,white,16);L(-10,32,50,-35,white,16)}
 });
 }
 }else{
 label(l,76,108);title(t,t0,69,232,s.replace('|',' '),ink,81);
 tx('Android demo  /  Sample data',540,1580,30,ink,500,'center')
 }
 device(x,tall?942:497,tall?600:469+7*Math.sin(t),phoneKey,t,0);
}
function subtitle(t){let r=rows.find(([a,b])=>t>=a&&t<b);if(!r)return;let line=r[2],f=tall?44:39,max=tall?910:1695;
 c.font='600 '+f+'px "Segoe UI"';let words=line.split(' '),lines=[''];for(let w of words){let p=(lines.at(-1)+' '+w).trim();if(c.measureText(p).width>max)lines.push(w);else lines[lines.length-1]=p}
 let width=Math.max(...lines.map(x=>c.measureText(x).width))+68,h=lines.length*(f+10)+22,x=tall?540:960,y=(tall?1800:1054)-h;
 B(x-width/2,y,width,h,21,'#0B1F16F5');lines.forEach((l,i)=>tx(l,x,y+11+(i+.5)*(f+10)-2,f,white,600,'center'))
}
function stage(t,key,sub){
 c.resetTransform();c.scale(scale,scale);c.lineCap='round';c.lineJoin='round';const X=tall?540:960,Y=tall?960:540;
 B(0,0,1920,1920,0,cream);
 if(t<4){B(0,0,1920,1920,0,white);im(key,tall?-89:0,tall?606:0,tall?1258:1920)}
 else if(t<13.8||(t>=67.45&&t<97.65)){
 let ride=t>=71.9&&t<80.85,ending=t>=85.7,zoom=1+.055*Math.sin(t*.77);
 if(tall){
  B(0,0,1080,1920,0,dark);im('wordlight',78,107,310);
  const line=t<13.8?'Out of milk.':ride?'On the way.':ending?'Time for chai.':t<72?'At the shop.':'At the door.';
  tx(line,79,355,92,cream,700,'left','Georgia');
 }
 const k=tall?(ride?1.11:t<13.8||ending?.98:.89):1.04+.025*Math.sin(t*.63);
 clip(0,tall?497:0,1920,tall?1048:1080,tall?50:0,()=>W(X,tall?1021:537,k,0,()=>{
 c.translate(-(ride&&tall?765+33*(t-68):960),-540);
 if(t<13.8||ending)scenes.kitchen(t,ending);else if(ride)scenes.street(t);else scenes.exchange(t,t>80)
 }));
 if(ride){let y=tall?1634:123,x=tall?88:122;B(x-35,y-52,tall?970:796,101,46,white);for(let i=0;i<3;i++){let z=x+i*(tall?304:244);E(z+18,y,13,13,t>72+2.45*i?green:'#A4AE9D');tx(['Placed','Packed','On the way'][i],z+47,y-2,32,ink,600)}}
 }else if(t<21.6){
 B(0,0,1920,1920,0,dark);let p=out((t-13.9)/1.13);
 E(tall?540:1450,tall?1170:497,500*p,500*p,green);
 const x=tall?87:153,y=tall?274:410;W(x+69,y-(tall?142:185),out((t-13.8)/.65),0,()=>clip(-66,-65,132,132,29,()=>im('app',-66,-65,132)));
 title(t,14.27,x,y,'Groceries from|a nearby shop.',white,tall?86:96);
 device((tall?540:1410)+620*(1-p),tall?1074:506,tall?555:442,'shelves',t,-.058+.018*Math.sin(t*1.5));
 if(!tall)im('wordlight',149,756,361);tx('Android demo  /  Sample data',tall?540:155,tall?480:897,26,cream,500,tall?'center':'left')
 }else if(t<67.45)demo(t,key);
 else{
 const y=tall?1060:597,p=out((t-97.65)/.71),a=tall?886:1170;
 W(X,y-310,p,0,()=>{clip(-71,-71,142,142,32,()=>im('app',-71,-71,142))});
 W(X,y,1,0,()=>{c.globalAlpha=S(t,97.7,98.36);im('tag',-a/2,-a*108/761,a)});
 tx('Make time for the people at your table.',X,y+246,tall?37:44,green,600,'center')
 }
 for(let [i,k] of [4,13.8,21.6,54.25,67.45,71.9,80.85,85.7,90.7,97.65].entries()){if(Math.abs(t-k)<.34){let p=S(t,k-.34,k+.34);const u=tall?1080:1920;W(-1.6*u+p*3.2*u,0,1,0,()=>{B(-u*.6,-30,u*1.25,2100,0,i%2?green:amber);B(-u*.69,-30,.1*u,2100,0,cream)})}}
 if(sub)subtitle(t)
}
async function ready(){
 for(let [key,name] of Object.entries({word:'05-wordmark',wordlight:'05-wordmark',tag:'08-tagline',app:'15-app',mark:'06-brandmark'})){
 let xml=fs.readFileSync(loc(4,name+'.svg'),'utf8');if(key==='wordlight')xml=xml.replace('#132A1C','#FFFFFF');images[key]=await loadImage(await sharp(Buffer.from(xml),{density:160}).png().toBuffer())
 }
 for(let f of fs.readdirSync(dir(6)).filter(f=>f.endsWith('.png')))images[f.slice(0,-4)]=await loadImage(loc(6,f))
}
async function proof(seq){
 let a=[],cols=tall?4:2,ww=tall?274:530,hh=Math.round(ww*h/w);
 for(let [j,t] of seq.entries()){
 let key=await media(t);stage(t,key,true);let input=await sharp(C.toBuffer('image/png')).resize(ww,hh).png().toBuffer();a.push({input,left:j%cols*ww,top:Math.floor(j/cols)*hh})
 }await sharp({create:{width:cols*ww,height:Math.ceil(seq.length/cols)*hh,channels:3,background:'#FFFFFF'}}).composite(a).png().toFile(path.join(home,mode+'.png'))
}
const cache=path.join(__dirname,'.frames'),slots=fs.existsSync(loc(7,'edits.json'))?JSON.parse(fs.readFileSync(loc(7,'edits.json'),'utf8').trim()):[];
async function media(t){
 let f;
 if(t<4)f=path.join(cache,'intro-'+String(Math.round(t*30)+1).padStart(3,'0')+'.png');
 else if(t>=21.6&&t<67.45){
  const scene=slots.find(([a,b])=>t>=a&&t<b);
  if(scene){const [a,b,k,start,rate]=scene;if(start===undefined)return k;
   const sample=Math.floor((start+(t-a)*rate)*15)+1;f=path.join(cache,k+'-'+String(sample).padStart(4,'0')+'.jpg');
   if(!fs.existsSync(f))throw Error(f);
  }
 }
 if(f){if(images.now?.file!==f){images.now=await loadImage(f);images.now.file=f}return 'now'}
 return null
}
async function render(){
 let output=mode==='clean'?'FirstStore-clean':tall?'FirstStore-vertical':scale===2?'FirstStore-4K':'FirstStore';
 const enc=cp.spawn(ff,['-y','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r','30','-i','-','-i',loc(9,'mix.wav'),'-threads','4','-c:v','libx264','-pix_fmt','yuv420p','-crf',scale===2?'17':'16','-preset',scale===2?'ultrafast':'veryfast','-c:a','aac','-b:a','192k','-movflags','+faststart',loc(12,output+'.mp4')],{stdio:['pipe','ignore','inherit'],windowsHide:true});
 const done=new Promise((r,j)=>enc.on('exit',n=>n?j(Error('ffmpeg '+n)):r()));
 const once=require('events').once;let start=Date.now();
 for(let i=0;i<3060;i++){
  let t=i/30;stage(t,await media(t),mode!=='clean');
  if(!enc.stdin.write(C.data()))await once(enc.stdin,'drain');
  if(i%150===0){console.log(mode,i,((Date.now()-start)/1000).toFixed(2));if(global.gc)global.gc()}
 }
 enc.stdin.end();await done;console.log('Finished '+output)
}
ready().then(()=>mode.includes('proof')?proof(process.argv.slice(3).map(Number)):render()).catch(e=>{console.error(e);process.exit(1)})
