module.exports=g=>{
const {c,box:B,oval:E,shape:P,line:L,wrap:W,ink,green,amber,cream,tx,im,smooth:S,head,arm,torso,fingers,bottle,packet,bag,mug}=g;
const mint='#BCDABF',pine='#134D3F',light='#FFE9C9',clay='#C86643',pink='#F97446',gold='#FFC459',white='#FFF8E8',sky='#C4E1E1';
function plant(x,y,k){
 W(x,y,k,0,()=>{for(let j=0;j<5;j++)W(0,0,1,(j-2)*.58,()=>{E(0,-57,20,57,j%2?green:'#568953');L(0,0,0,-75,pine,3)});B(-43,-10,86,75,24,clay);B(-48,-11,96,18,8,pink)})
}
function skyline(t,y,speed){
 B(-500,-500,3200,2100,0,sky);E(750,113,98,98,'#FFF0BA');
 for(let j=0;j<2;j++)for(let i=-2;i<17;i++){
 let x=i*180-(t*speed*(.4+j))%180,h=94+55*(1+Math.sin(i*2+j));
 B(x,y-h+j*65,181,h+270,2,j?'#89B7A9':'#A3CDC2');B(x+21,y-h+j*65-28,80,31,2,j?'#89B7A9':'#A3CDC2');
 for(let r=0;r<3;r++)for(let k=0;k<3;k++)B(x+23+k*49,y-h+22+j*65+r*57,23,32,4,j?'#699E8C':'#90BFB3')
 }
}
function kitchen(t,end){
 B(-500,-500,3000,2100,0,'#FFE3B9');for(let x=0;x<2200;x+=94)for(let y=532;y<950;y+=94){B(x+2,y+2,90,90,6,'#F5AC6B');E(x+48,y+48,21,21,'#F89D62')}
 B(50,35,740,786,210,white);c.save();c.beginPath();c.roundRect(74,61,690,740,185);c.clip();skyline(t,525,0);
 for(let i=0;i<5;i++){E(180+i*148,602,140,100,i%2?'#4F9876':'#75A45B')}
 B(402,44,24,773,0,white);B(45,351,740,22,0,white);c.restore();
 B(33,730,766,34,15,'#AC5D36');plant(165,648,1.22);
 for(let j=0;j<2;j++){let y=240+j*218;B(1210,y,702,26,10,'#A86138');for(let k=0;k<4;k++){let x=1250+k*159,h=112+24*Math.cos(k+j);B(x,y-h,117,h,28,[green,clay,white,gold][(j+k)%4]);B(x+25,y-h-9,66,18,7,ink);B(x+18,y-h*.7,80,42,5,'#FFEAC0');E(x+58,y-h*.7+21,11,11,'#BB743B')}}
 let f=end?S(t,86,88):S(t,8.8,10.8)-S(t,12.4,13.5),d=end?S(t,88,89)-S(t,89.4,90.6):S(t,10,11.3)-S(t,12,13.2);
 W(876,361,1.45,0,()=>{
 let nod=end?.06*Math.sin(t*3):.13*f;
 torso(t,'mira',end?1:1-f*1.8,nod,1);
 let ph=end?0:S(t,12.2,13.6),x=210+40*f,y=245-172*f;
 arm(-102,194,-181,298,-118,319-162*ph,pink);
 if(ph>.1){W(-122,300-165*ph,ph,-.15,()=>{B(-37,-76,74,130,12,pine);E(-21,-61,8,8,ink);im('mark',-18,-32,36)});fingers(-113,312-164*ph,.18)}
 arm(109,192,167+f*19,258-f*37,x,y,pink);
 if(!end||t<90.7){let angle=d*(end?2.2:2.56);bottle(x+17,y-15,angle,end);fingers(x-4,y-8,-.2);
 if(d>.88){let xx=x+17+Math.sin(angle)*100,yy=y-15-Math.cos(angle)*100;
 if(end)L(xx,yy,xx,304,white,11);else{let q=(t*1.6)%1;E(xx,yy+13+128*q,5,8,white);for(let a of [-.4,0,.4])L(x+108,y+49+a*46,x+135,y+51+a*85,brickColor,6)}}
 }else {mug(x+16,y-12,.83,green,t);fingers(x-5,y-19)}
 });
 B(-50,836,2050,390,0,'#9B5338');B(-50,836,2060,138,3,'#E99B59');B(-50,836,2060,13,3,'#FFE1A7');
 E(954,877,696,40,'#7435212B');mug(436,862,1.5,pine,t,end&&t>=90);mug(642,892,1.25,white,t,end&&t>=90);
 if(!end||t<90.75){B(1247,789,414,42,18,ink);B(1240,739,290,140,48,pine);E(1385,739,146,21,'#1B352A');E(1385,738,132,13,'#AB5A29');B(1251,811,267,14,5,green)}
 if(end&&t>90.65){let k=S(t,90.65,91.3);W(1370,893,k,0,()=>{E(0,3,190,38,pine);E(0,-7,176,29,white);for(let j=0;j<6;j++){let x=(j%3-1)*87,y=-(j%2)*19-Math.floor(j/3)*31-170*(1-S(t,90.7+j*.22,91.35+j*.22));E(x,y,47,20,'#B96A2F');E(x,y-9,47,18,'#FFCF77');for(let k=0;k<5;k++)E(x+27*Math.cos(k*1.3),y-9+10*Math.sin(k*1.3),3,3,ink)}})}
}
const brickColor='#BD5736';
function shop(t,x=575){
 W(x,380,1.27,0,()=>{
 torso(t,'seller',1,.07*Math.sin(t*2.6),1);let a=S(t,58,59.5),b=S(t,61,62.5);
 arm(-100,191,-167,259,-76,298,amber,'#CD774B');arm(106,183,178,227,217-25*a,121+138*a,amber,'#CD774B');
 if(t<61)bottle(212-25*a,107+153*a,-.13,true);else packet(218,86+133*b,.22);fingers(182,130+110*(t<61?a:b),-.1)
 });B(x-345,796,702,94,20,'#D28751');bag(x+175,676,1.3)
}
function street(t){
 skyline(t,475,48);B(-300,601,2600,600,0,'#E7B57F');for(let i=-1;i<7;i++){let x=i*455-(t*231)%455;B(x,447,451,347,6,['#FAD5A7','#F2AF7A','#FFE7B0'][((i+3)%3)]);B(x+64,515,288,268,7,pine);B(x+78,536,125,179,6,'#77A592');for(let n=0;n<8;n++)B(x+34+n*45,490,45,73,21,n%2?white:clay);plant(x+399,749,.91)}
 B(-300,814,2640,520,0,'#64796C');B(0,803,1980,26,1,light);for(let i=0;i<8;i++)B(i*370-(t*520)%370,968,159,9,3,'#FFEDBE');
 const tm=t-68;
 W(750+tm*33,693+3*Math.sin(t*15),1.04,0,()=>{
 E(0,172,424,26,'#102B2B44');for(let x of [-201,211])W(x,90,1,t*6,()=>{E(0,0,89,89,'#172932');E(0,0,59,59,'#EEE8D6');E(0,0,43,43,'#99ADA4');for(let k=0;k<6;k++)L(0,0,43*Math.sin(k*1.047),43*Math.cos(k*1.047),ink,9);E(0,0,22,22,amber)});
 B(-330,-215,215,180,22,pine);B(-335,-226,225,30,10,green);im('wordlight',-303,-141,159);
 W(-55,-365,.85,.13,()=>{torso(t,'rider',1,.02,1);arm(92,176,197,257,301,212,green,'#AB5C3E')});
 L(-79,-77,86,-46,ink,82);L(86,-46,52,50,ink,62);L(45,44,112,51,white,34);
 P('M-340 70 Q-326 -48 -212 -53 H-68 L-19 49 H94 Q177 42 149 -149 L231 -147 Q316 -68 261 7 Q159 -34 132 90 H-303Z',amber);
 B(-252,-87,238,45,20,'#24393A');L(133,-147,218,-149,pine,20);E(235,-144,43,37,amber);E(258,-144,20,29,white);L(159,-151,137,-233,ink,8);E(125,-238,26,16,pine);B(-345,15,27,29,8,clay);L(-241,7,-101,7,white,8)
 })
}
function exchange(t,door){
 let q=S(t,door?81.8:68.4,door?84.7:71.2);
 B(-100,-100,2300,1400,0,door?'#FFE1B5':'#AFD7BD');B(940,-25,937,1060,66,door?clay:pine);B(990,44,829,978,40,door?light:'#DDECDD');
 for(let x of [200,1700])plant(x,767,1.8);
 W(602,362,1.4,0,()=>{torso(t,door?'rider':'seller',1,.09,1);arm(-101,192,-153,268,-113,348,door?green:amber);arm(98,180,177,222,214+72*q,166+20*q,door?green:amber)});
 W(1318,362,-1.4,0,()=>{torso(t,door?'mira':'rider',1,.06,1);arm(-100,194,-151,268,-138,328,door?pink:green);arm(94,185,182,234,290-68*q,177,door?pink:green)});
 B(-30,885,2100,264,0,'#D9965B');bag(905+110*q,765+20*q,1.34);fingers(905+110*q,577+20*q)
}
return{kitchen,street,shop,exchange,plant}
}
