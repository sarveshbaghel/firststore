// Original character rigs and props. All coordinates are in local illustration units.
module.exports=function(g){
 const {c,box:B,oval:E,shape:P,line:L,wrap:W,ink,green,amber,cream,tx,im,smooth:S}=g;
 const hair='#241F27',skin='#C07046',shine='#ECa06b',brick='#9A452B',rose='#F97446',navy='#163C38',chalk='#FFF9E9';
 function arm(x,y,m,n,a,b,color,hand=shine){
   L(x,y,m,n,color,69); L(m,n,a,b,hand,45);L(x,y,m,n,color,59);E(a,b,26,25,hand);
 }
 function fingers(x,y,angle=0){W(x,y,1,angle,()=>{for(let j=0;j<3;j++)L(-11,j*11-7,14-j*3,j*11-9,shine,11);L(-14,-8,-3,-23,shine,13)})}
 function head(t,who,mood=1,turn=0,gaze=1){
 const girl=who==='mira',helmet=who==='rider',face=girl?shine:who==='seller'?'#CD774B':'#AB5C3E',shade=girl?skin:brick;
 W(0,0,1,turn,()=>{
 if(girl){E(-62,-94,55,54,hair);E(-68,-99,45,39,'#353039');E(-68,-92,42,38,hair);L(-97,-70,-38,-99,amber,10)}
 E(-8,-8,105,112,hair);B(-77,-76,163,177,73,face);E(23,17,66,81,face);
 E(-79,17,24,26,face);P('M-89 17 Q-85 2 -70 20',null,shade,5);
 if(girl){
 P('M-82 -5 Q-139 -91 -32 -110 Q64 -138 95 -45 Q53 -43 30 -69 Q6 -35 -53 -28 L-64 13Z',hair);
 P('M-78 -43 Q-44 -101 20 -94 Q-38 -88 -78 -43','#403436');
 E(-80,43,9,9,amber);E(-80,56,7,12,'#FFD673');E(30,-31,5.5,5.5,'#A83724')
 }else{
 P('M-84 -5 Q-116 -78 -62 -100 Q16 -142 93 -86 Q105 -42 58 -48 L-41 -59 Q-55 -27 -60 21Z',hair);
 P('M-59 15 Q-45 57 8 51 Q46 24 84 43 Q78 112 18 105 Q-49 100 -59 15',hair)
 }
 const blink=(Math.sin(t*2.75+.4)>.987||Math.sin(t*1.48-1)>.998),dy=3*(1-mood);
 for(let [j,x] of [-7,60].entries()){
 const k=(j?1:-1);W(x,-19,1,.16*k*(mood-1),()=>{P('M-14 0 Q0 -7 14 0',null,hair,6)});
 if(blink)P('M'+(x-9)+' 7 q9 7 18 0',null,hair,4);else{E(x,6,11,14,chalk);E(x+gaze*3,7+dy,6.8,9,hair);E(x+gaze*3+2,4+dy,2.1,2.1,'white')}
 }
 P('M34 8 L41 26 Q38 30 30 28',null,shade,4);
 if(girl){E(-24,33,15,7,'#E48157');E(73,30,9,5,'#E48157')}
 if(mood>.45)P('M9 51 Q32 58 53 45 Q37 78 9 51',chalk);
 else P('M14 57 Q30 '+(53+mood*14)+' 47 55',null,girl?'#842F29':chalk,5);
 if(helmet){
 P('M-107 28 Q-146 -132 -12 -136 Q92 -136 103 -50 L79 -39 L-35 -42 L-58 32Z',green);
 P('M-105 -38 Q-77 -143 45 -114 Q-44 -125 -105 -38','#68C697');L(-42,-47,112,-47,navy,18);L(-83,26,-46,86,hair,13);E(-81,13,30,31,navy);E(-81,13,17,17,amber)
 }
 })
 }
 function torso(t,who,mood,angle,gaze){
 const girl=who==='mira',shirt=girl?rose:who==='seller'?'#F5A623':green;
 P('M-149 395 L-134 202 Q-130 138 -42 125 H45 Q134 141 139 210 L155 395Z',shirt);
 if(girl){
 P('M-144 356 L-134 212 Q-102 246 -88 356Z','#D85D37');
 for(let y=204;y<370;y+=52)for(let x=-95;x<115;x+=54){E(x,y,5,9,'#FFA779');E(x,y,9,4,'#FFA779')}
 }else if(who==='seller'){
 L(-83,147,-67,244,navy,24);L(74,146,64,246,navy,24);B(-100,199,197,210,14,navy);im('wordlight',-69,236,140)
 }else {P('M-76 133 L-23 384 H12 L-35 137Z',amber);if(c.getTransform().a>0)im('wordlight',20,201,87);else W(107,201,-1,0,()=>im('wordlight',0,0,87))}
 B(-41,48,78,113,34,who==='mira'?skin:'#9A4A2E');P('M-40 130 Q-12 193 37 130',who==='mira'?skin:'#9A4A2E');
 W(0,Math.sin(t*2.15)*3,1,0,()=>head(t,who,mood,angle,gaze))
 }
 function bottle(x,y,a,full){
 W(x,y,1,a,()=>{P('M-20 -93 H20 V-60 Q41 -48 41 -22 V78 Q41 92 26 92 H-26 Q-41 92 -41 78 V-22 Q-41 -48 -20 -60Z',full?chalk:'#C2E1D8','#335E53',5);L(-29,-21,-29,69,'#F6FFF7',6);B(-23,-100,46,14,4,full?green:'#619581');B(-40,-18,80,65,4,green);E(0,14,21,23,chalk);P('M0 -4 Q28 29 0 30 Q-25 29 0 -4',green)})
 }
 function packet(x,y,a=0){W(x,y,1,a,()=>{B(-54,-45,108,92,5,rose);B(-54,-36,108,74,3,amber);E(0,0,31,31,'#B86529');E(0,-2,28,28,'#FFE29D');for(let i=0;i<7;i++)E(18*Math.cos(i*1.9),17*Math.sin(i*1.9),3.7,3.7,'#B86529')})}
 function bag(x,y,k=1){W(x,y,k,0,()=>{P('M-42 -64 V-101 C-42 -161 47 -161 47 -101 V-64',null,navy,11);P('M-108 -86 H105 L92 109 H-93Z','#DDA460');P('M-77 -86 H105 L92 109 H-68Z','#FFE1A8');P('M-108 -86 L-77 -86 L-68 109 L-92 109Z','#C58741');im('mark',-33,-40,92)})}
 function mug(x,y,k=1,col=green,t=0,tea=true){W(x,y,k,0,()=>{if(k>1)E(0,22,98,14,'#132A1C25');B(36,-66,58,66,27,col);B(45,-54,36,38,14,cream);P('M-61 -77 H61 V-32 Q61 18 0 18 Q-61 18 -61 -32Z',col);E(0,-77,61,13,'#FBEFD8');E(0,-76,52,8,tea?'#A3542E':'#E6CFA6');if(tea){for(let j of [-1,1]){let d=Math.sin(t*2+j)*12;P('M'+18*j+' -102 q'+(d+5)+' -22 0 -38 t0 -35',null,'#FFFFFFAD',6)}}})}
 return{head,arm,torso,fingers,bottle,packet,bag,mug}
}
