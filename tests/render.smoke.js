/* 渲染冒烟测试 —— 确保每个页面都能正常产出 HTML，且没有 undefined / NaN 漏到界面上
   运行： node tests/render.smoke.js  */
const fs=require('fs');
const src=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8')
  .match(/<script>([\s\S]*?)<\/script>/)[1];

const store={}, els={};
const el=()=>({innerHTML:'',textContent:'',value:'',style:{setProperty(){}},
  classList:{contains:()=>false,toggle(){},add(){},remove(){}},
  querySelector:()=>el(),appendChild(){},remove(){},click(){}});
global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
global.document={querySelector:s=>{ if(!els[s]) els[s]=el(); return els[s] },
  createElement:()=>el(), body:{appendChild(){}}};
global.window={scrollTo(){}}; global.confirm=()=>true; global.alert=()=>{};
global.speechSynthesis={getVoices:()=>[],speak(){},cancel(){},pause(){},resume(){}};
global.requestAnimationFrame=()=>0; global.Image=function(){}; global.Blob=function(){}; global.FileReader=function(){};

eval(src+'\n;module.exports={get DB(){return DB},set DB(v){DB=v},newBank,defDB,pickWords,settle,'
 +'go,render,bankById,activePool,pad,estMin};');
const M=module.exports;

let pass=0,fail=0;
const ok=(c,m)=>{ c?(pass++,console.log('  \u2713 '+m)):(fail++,console.log('  \u2717 '+m)) };
const app=()=>els['#app'].innerHTML||'';
const clean=h=>{
  const bad=[];
  ['undefined','NaN','[object Object]','null 词','Infinity'].forEach(k=>{ if(h.indexOf(k)>=0) bad.push(k) });
  return bad;
};
function check(label){
  const h=app(), bad=clean(h);
  ok(h.length>0 && bad.length===0, label+(bad.length?('　⚠ 出现异常值: '+bad.join(', ')):'　（'+h.length+' 字符）'));
}
function mkBank(name,lang,n,offset){
  const b=M.newBank(name,lang);
  const d=new Date(); d.setDate(d.getDate()-(offset||1));
  b.startDate=d.getFullYear()+'-'+M.pad(d.getMonth()+1)+'-'+M.pad(d.getDate());
  const u={id:'u'+Math.random().toString(36).slice(2,6),name:'第一单元',weekStart:1,words:[]};
  for(let i=0;i<n;i++) u.words.push({id:'w'+name+i,text:'词'+i,heard:0,target:b.settings.masterTarget,
    errors:0,streak:0,mastered:false,active:true});
  b.units.push(u); M.DB.banks.push(b); M.DB.forced[b.id]=[];
  return b;
}

console.log('\n[1] 空数据：所有页面都要能正常显示引导，不能报错（定制锁定版不引导新建）');
M.DB=M.defDB();
M.go('today'); check('今日页（无词库）');
ok(app().indexOf('本版词库已固定')>=0,'今日页（LOCKED）空词库显示固定提示，不引导新建');
M.go('banks'); check('词库页（空）');
M.go('log');   check('记录页（空）');
M.go('set');   check('设置页（空）');

console.log('\n[2] 三词库：今日任务清单');
M.DB=M.defDB();
const zh=mkBank('语文','zh-CN',25), en=mkBank('英语','en-US',25), fr=mkBank('法语','fr-FR',20);
M.go('today');
check('今日页（三词库）');
ok(app().indexOf('语文')>=0 && app().indexOf('英语')>=0 && app().indexOf('法语')>=0,'三个词库都出现在清单里');
ok(app().indexOf('待做约')>=0,'显示今日预计总时长');
ok(/每天|分钟/.test(app()),'含时长单位');
ok(app().indexOf('0 / 3')>=0 || app().indexOf('今日 0 / 3')>=0,'显示完成度 0/3');

console.log('\n[3] 完成一个词库后：状态与积分要更新');
M.settle(zh,'daily',M.pickWords(zh,10),[],null);
M.go('today');
check('今日页（已完成一个）');
ok(app().indexOf('已完成')>=0,'该词库标记为已完成');
ok(app().indexOf('1 / 3')>=0,'完成度更新为 1/3');
ok(app().indexOf('已得')>=0,'显示今日已得积分');

console.log('\n[4] 词库详情 / 归档 / 记录');
M.go('banks', zh.id);
check('词库详情页');
ok(app().indexOf('第一单元')>=0,'详情里列出单元');
ok(app().indexOf('词0')>=0,'详情里列出生词');
M.go('banks');
check('词库列表页');
ok(app().indexOf('1 / 5')>=0 || app().indexOf('/ 5')>=0,'显示 5 个名额占用情况');
zh.status='archived';
M.go('today');
ok(app().indexOf('语文')<0,'归档后不再出现在今日任务');
ok(app().indexOf('0 / 2')>=0,'按 2 个在用词库计算完成度（归档库不计入分母）');
M.go('banks');
ok(app().indexOf('已归档')>=0,'归档分组出现在词库页');
ok(app().indexOf('重新启用')>=0,'提供恢复入口');
zh.status='active';
M.go('log');
check('记录页（有数据）');
ok(app().indexOf('语文')>=0,'记录里显示词库名');

console.log('\n[5] 五词库满载');
M.DB=M.defDB();
for(let i=0;i<5;i++) mkBank('词库'+(i+1), i%2?'en-US':'zh-CN', 20);
M.go('today');
check('今日页（五词库满载）');
ok(app().indexOf('今日 0 / 5')>=0,'显示 0/5');
const mins=[...app().matchAll(/待做约 (\d+) 分钟/g)].map(x=>+x[1]);
ok(mins.length>0 && mins[0]>40,'提示今日总时长（'+mins[0]+' 分钟）');
ok(app().indexOf('偏重了')>=0,'五库满载时弹出过载提醒并给出三种减负办法');
M.go('banks');
check('词库页（五词库）');

console.log('\n[6] 全部练完：提示归档而不是空白');
M.DB=M.defDB();
const b=mkBank('已完成库','zh-CN',3);
b.units[0].words.forEach(w=>{ w.mastered=true; w.heard=7; w.streak=2 });
M.go('today');
check('今日页（词库已练完）');
ok(app().indexOf('已练完')>=0,'标记为已练完，不再催着听写');

console.log('\n结果: '+pass+' 通过 / '+fail+' 失败\n');
process.exit(fail?1:0);
