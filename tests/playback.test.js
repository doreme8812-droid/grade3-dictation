// 播放引擎测试：模拟「快速连点开始」导致并发双跑，验证修复后只有单遍顺序朗读
const fs=require('fs'),path=require('path');
const store={};
const el=()=>({innerHTML:'',textContent:'',value:'',style:{setProperty(){}},classList:{contains:()=>false,toggle(){},add(){},remove(){}},querySelector:()=>el(),appendChild(){},remove(){},click(){},set checked(v){},get checked(){return false}});
global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
global.document={querySelector:()=>el(),getElementById:()=>el(),createElement:()=>el(),body:{appendChild(){}}};
const SPOKEN=[];
global.SpeechSynthesisUtterance=function(text){ this.text=text; this.lang=''; this.rate=1; this.volume=1; this.voice=null; };
const synth={ getVoices:()=>[], speak(u){ if(u&&typeof u.onstart==='function')try{u.onstart()}catch(e){} ; if(u&&typeof u.onend==='function')setTimeout(()=>{try{u.onend()}catch(e){}},0); SPOKEN.push(u&&u.text) }, cancel(){}, pause(){}, resume(){} };
global.speechSynthesis=synth;
global.window={speechSynthesis:synth, scrollTo(){}};
global.confirm=()=>true; global.alert=()=>{};
global.requestAnimationFrame=()=>0; global.Image=function(){}; global.Blob=function(){}; global.FileReader=function(){};

const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
eval(src+'\n;module.exports={DEF:defDB,newBank,launch,get P(){return P},set DB(v){DB=v},pickWords};');
const M=module.exports;
let pass=0,fail=0; const ok=(c,m)=>c?(pass++,console.log('  OK '+m)):(fail++,console.log('  XX '+m));

(async()=>{
  const DB=M.DEF();
  const b=M.newBank('语文','zh-CN');
  b.settings.reads=3; b.settings.gapRead=0; b.settings.gapWord=0; b.settings.dailyCount=5;
  const U={id:'u1',name:'U1',weekStart:1,words:[]};
  for(let i=0;i<5;i++) U.words.push({id:'w'+i,text:'词'+i,heard:0,target:7,errors:0,streak:0,mastered:false,active:true});
  b.units.push(U); DB.banks.push(b); DB.forced[b.id]=[];
  M.DB=DB;   // 注入应用内部 DB，使 bankById / pickWords 能找到词库

  const words=M.pickWords(b,5);
  ok(words.length===5,'抽到 5 个词');

  console.log('\n[场景A] 连续两次 launch（模拟移动端连点开始）');
  SPOKEN.length=0;
  M.launch(b, words, 'daily');
  M.launch(b, words, 'daily');   // 第二次必须被忽略
  await new Promise(r=>setTimeout(r, 3000));
  const spoken=SPOKEN.filter(t=>t && t.trim()!=='' && t!==' ');
  const expect=words.length*b.settings.reads;
  ok(spoken.length===expect, '朗读总次数 = '+expect+'（实际 '+spoken.length+'；并发双跑会翻倍到 '+(expect*2)+'）');
  // 每个词连续读 3 遍、之间不被其他词插入（无交错 = 无并发）
  let contiguous=true;
  for(let i=0;i<words.length;i++){
    const t=words[i].text;
    const idxs=spoken.map((x,k)=>x===t?k:-1).filter(k=>k>=0);
    if(idxs.length!==3){contiguous=false;break;}
    for(let k=1;k<idxs.length;k++) if(idxs[k]!==idxs[k-1]+1){contiguous=false;break;}
  }
  ok(contiguous,'每个词连续读 3 遍、词序无交错（无重叠/跳针）');
  ok(M.P.active===false,'播放结束后 P.active 复位，不残留');

  console.log('\n[场景B] 正常单次启动');
  SPOKEN.length=0;
  M.launch(b, words, 'daily');
  await new Promise(r=>setTimeout(r, 3000));
  const s2=SPOKEN.filter(t=>t && t.trim()!=='' && t!==' ');
  ok(s2.length===expect,'单次启动朗读次数 = '+expect);

  console.log('\n播放引擎测试: '+pass+' 通过 / '+fail+' 失败\n');
  process.exit(fail?1:0);
})();
