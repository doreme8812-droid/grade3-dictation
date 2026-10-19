/* 多词库学期仿真 —— 回答两个问题：
   1) 同时开 N 个词库，孩子每天要花多少分钟？
   2) 各词库多久能练完一个单元？
   运行： node tests/semester.sim.js  */
const fs=require('fs');
const src=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8')
  .match(/<script>([\s\S]*?)<\/script>/)[1];

const store={};
const el=()=>({innerHTML:'',textContent:'',value:'',style:{setProperty(){}},
  classList:{contains:()=>false,toggle(){},add(){},remove(){}},
  querySelector:()=>el(),appendChild(){},remove(){},click(){}});
global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
global.document={querySelector:()=>el(),createElement:()=>el(),body:{appendChild(){}}};
global.window={}; global.confirm=()=>true;
global.speechSynthesis={getVoices:()=>[],speak(){},cancel(){},pause(){},resume(){}};
global.requestAnimationFrame=()=>0; global.Image=function(){}; global.Blob=function(){}; global.FileReader=function(){};

eval(src+'\n;module.exports={get DB(){return DB},set DB(v){DB=v},pickWords,settle,weightOf,'
 +'newBank,defDB,activePool,currentWeek,hasWork,presetFor,pad};');
const M=module.exports;

const READ=2;                       // 每遍朗读约 2 秒
const minutesFor=(b,n)=>{ const s=b.settings;
  return n*(s.reads*READ + s.gapRead*(s.reads-1) + s.gapWord)/60 };

function fresh(){ M.DB=M.defDB(); return M.DB }
function mkBank(name,lang,nWords,unitName){
  const b=M.newBank(name,lang);
  const d=new Date(); d.setDate(d.getDate()-1);
  b.startDate=d.getFullYear()+'-'+M.pad(d.getMonth()+1)+'-'+M.pad(d.getDate());
  const u={id:'u'+Math.random().toString(36).slice(2,6),name:unitName||'第一单元',weekStart:1,words:[]};
  for(let i=0;i<nWords;i++) u.words.push({id:'w'+name+i,text:'词'+i,
    heard:0,target:b.settings.masterTarget,errors:0,streak:0,mastered:false,active:true});
  b.units.push(u); M.DB.banks.push(b); M.DB.forced[b.id]=[];
  return b;
}

console.log('\n===== 一、每天要花多少时间（这是多词库最硬的约束）=====');
console.log('词库组合                        每天词数   每天分钟   说明');
console.log('─────────────────────────────────────────────────────────────');
const combos=[
  [['语文','zh-CN',10]],
  [['语文','zh-CN',10],['英语','en-US',12]],
  [['语文','zh-CN',10],['英语','en-US',12],['法语','fr-FR',12]],
  [['语文','zh-CN',10],['英语','en-US',12],['法语','fr-FR',12],['粤语','zh-HK',10]],
  [['语文','zh-CN',10],['英语','en-US',12],['法语','fr-FR',12],['粤语','zh-HK',10],['日语','ja-JP',10]],
];
combos.forEach(combo=>{
  fresh();
  const banks=combo.map(c=>mkBank(c[0],c[1],30,c[0]+'U1'));
  let words=0, mins=0;
  banks.forEach(b=>{ const p=M.pickWords(b,b.settings.dailyCount);
    words+=p.length; mins+=minutesFor(b,p.length) });
  const label=combo.map(c=>c[0]).join(' + ');
  const flag=mins>40?'  ⚠ 偏重':(mins>25?'  · 适中':'  · 轻松');
  console.log(label.padEnd(30,' ')+String(words).padStart(6)+'  '+mins.toFixed(1).padStart(7)+'  '+flag);
});
console.log('\n注：按默认节奏估算（汉字 20/30s，字母 15/22s，每遍朗读 2s）。');

console.log('\n===== 二、三库并行 60 个工作日后的状态 =====');
fresh();
const zh=mkBank('语文','zh-CN',25), en=mkBank('英语','en-US',25), fr=mkBank('法语','fr-FR',20);
const all=[zh,en,fr];
const acc={[zh.id]:0.85,[en.id]:0.88,[fr.id]:0.80};
const hard=new Set([zh.units[0].words[0].id, en.units[0].words[0].id]);
let day=0, totalMin=0, totalWords=0, activeDays=0, peakW=0, peakM=0;
const finishDay={};
for(day=1;day<=60;day++){
  let dMin=0,dWords=0;
  all.forEach(b=>{
    if(!M.hasWork(b)) return;
    const p=M.pickWords(b,b.settings.dailyCount);
    if(!p.length) return;
    const wrong=p.filter(w=>Math.random()>(hard.has(w.id)?0.35:(acc[b.id]||0.85))).map(w=>w.id);
    M.settle(b,'daily',p,wrong,null);
    dWords+=p.length; dMin+=minutesFor(b,p.length);
    if(!finishDay[b.id] && b.units[0].words.every(w=>w.mastered)) finishDay[b.id]=day;
  });
  if(dWords>0){ activeDays++; totalMin+=dMin; totalWords+=dWords;
    if(dWords>peakW){ peakW=dWords; peakM=dMin } }
}
all.forEach(b=>{
  const ws=b.units[0].words, m=ws.filter(w=>w.mastered).length, g=ws.filter(w=>w.graduated).length;
  const avg=(ws.reduce((a,w)=>a+w.heard,0)/ws.length).toFixed(1);
  console.log('  '+b.name+'：过关 '+m+'/'+ws.length+'　平均听 '+avg+' 次'
    +(g?'　需线下补 '+g+' 个':'')+'　'+(finishDay[b.id]?('第 '+finishDay[b.id]+' 天练完（≈'+(finishDay[b.id]/5).toFixed(1)+' 周）'):'60 天未练完'));
});
console.log('  ── 满负荷日 '+peakW+' 词 / '+peakM.toFixed(1)+' 分钟；活跃期平均 '
  +Math.round(totalWords/activeDays)+' 词 / '+(totalMin/activeDays).toFixed(1)+' 分钟（共 '+activeDays+' 天）');
console.log('  ── 学期积分 '+M.DB.points+' 分');

console.log('\n===== 三、如果嫌重：把副科错开到隔天 =====');
fresh();
const zh2=mkBank('语文','zh-CN',25), en2=mkBank('英语','en-US',25), fr2=mkBank('法语','fr-FR',20);
const all2=[zh2,en2,fr2];
const acc2={[zh2.id]:0.85,[en2.id]:0.88,[fr2.id]:0.80};
// 语文每天；英语每天；法语只在单号工作日
let aMin=0,aWords=0,aDays=0,frDone=0;
for(let d=1;d<=60;d++){
  let m=0,w=0;
  all2.forEach((b,i)=>{
    if(i===2 && d%2===0) return;            // 法语隔天
    if(!M.hasWork(b)) return;
    const p=M.pickWords(b,b.settings.dailyCount);
    if(!p.length) return;
    const wrong=p.filter(x=>Math.random()>(acc2[b.id]||0.85)).map(x=>x.id);
    M.settle(b,'daily',p,wrong,null);
    w+=p.length; m+=minutesFor(b,p.length);
  });
  if(w>0){ aDays++; aMin+=m; aWords+=w }
  if(!frDone && fr2.units[0].words.every(x=>x.mastered)) frDone=d;
}
console.log('  错开后：活跃期平均 '+Math.round(aWords/aDays)+' 词 / '+(aMin/aDays).toFixed(1)+' 分钟（共 '+aDays+' 天）');
console.log('  三库全做：活跃期平均 '+Math.round(totalWords/activeDays)+' 词 / '+(totalMin/activeDays).toFixed(1)+' 分钟（共 '+activeDays+' 天）');
console.log('  法语 '+(frDone?('第 '+frDone+' 天练完'):'60 天未练完')
  +'（全做是 '+(finishDay[fr.id]?('第 '+finishDay[fr.id]+' 天'):'--')+'）—— 隔天只让它慢一倍，每天总时长能降下来');

console.log('\n===== 四、单元词量 vs 完成周数（85% 正确率，单库）=====');
[15,20,25,30,40].forEach(n=>{
  fresh();
  const b=mkBank('测试','zh-CN',n);
  let d=0;
  for(d=1;d<=200;d++){
    const p=M.pickWords(b,b.settings.dailyCount);
    if(!p.length)break;
    const wrong=p.filter(w=>Math.random()>0.85).map(w=>w.id);
    M.settle(b,'daily',p,wrong,null);
    if(b.units[0].words.every(w=>w.mastered))break;
  }
  console.log('  '+String(n).padStart(3)+' 词 → '+String(d).padStart(3)+' 个工作日 ≈ '
    +(d/5).toFixed(1)+' 周'+(d/5<=4.5?'  ✓ 跟得上 3-4 周节奏':'  ⚠ 偏长'));
});
console.log('');
