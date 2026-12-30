const {fs,exec,loc}=require('./kit.cjs');
// One frame from each numbered beat, extracted from the captioned final.
let frames=[3.3,11.7,16.5,26.9,36.4,39.9,47.4,60.1,70,78.4,83.7,89.2,92.8,95.4,100.4];
let filter="select='"+frames.map(s=>'eq(n,'+Math.round(s*30)+')').join('+')+"',scale=640:360,tile=3x5:padding=6:margin=6:color=0xFAF7F4";
exec(['-threads','3','-i',loc(12,'FirstStore.mp4'),'-an','-vf',filter,'-frames:v','1','-q:v','2',loc(3,'frames.jpg')]);
