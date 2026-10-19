/* 听写工具算法回归测试 —— v3 多词库结构
   运行： node tests/algorithm.test.js  */
const fs=require('fs');
const src=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8')
  .match(/<script>([\s\S]*?)<\/script>/)[1];

const store={};
const el=()=>({innerHTML:'',textContent:'',value:'',style:{setProperty(){}},
  classList:{contains:()=>false,toggle(){},add(){},remove(){}},
  querySelector:()=>el(),appendChild(){},remove(){},click(){}});
global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
global.document={querySelector:()=>el(),createElement:()=>el(),body:{appendChild(){}}};
global.window={}; global.confirm=()=>true; global.alert=()=>{};
global.speechSynthesis={getVoices:()=>[],speak(){},cancel(){},pause(){},resume(){}};
global.requestAnimationFrame=()=>0;
global.Image=function(){}; global.Blob=function(){}; global.FileReader=function(){};

eval(src+'\n;module.exports={get DB(){return DB},set DB(v){DB=v},pickWords,settle,weightOf,currentWeek,'
 +'activePool,streakDays,gateStatus,hasWork,newBank,activeBanks,archivedBanks,bankById,migrate,'
 +'MAX_ACTIVE,presetFor,isCJK,GS,defDB,pad};');
const M=module.exports;

let pass=0,fail=0;
const ok=(c,m)=>{ c?(pass++,console.log('  \u2713 '+m)):(fail++,console.log('  \u2717 '+m)) };
const mkWord=(t,o)=>Object.assign({id:'w'+Math.random().toString(36).slice(2,7),text:t,
  heard:0,target:7,errors:0,streak:0,mastered:false,active:true},o||{});
const fresh=()=>{ M.DB=M.defDB(); return M.DB };
function mkBank(name,lang,nWords,startOffsetDays){
  const b=M.newBank(name,lang||'zh-CN');
  const d=new Date(); d.setDate(d.getDate()-(startOffsetDays||14));
  b.startDate=d.getFullYear()+'-'+M.pad(d.getMonth()+1)+'-'+M.pad(d.getDate());
  const u={id:'u'+Math.random().toString(36).slice(2,6),name:'第一单元',weekStart:1,words:[]};
  for(let i=0;i<(nWords||12);i++) u.words.push(mkWord('词'+i));
  b.units.push(u); M.DB.banks.push(b); M.DB.forced[b.id]=[];
  return b;
}

console.log('\n[1] 进度锁：只能抽到已解锁单元的词');
fresh();
let b1=mkBank('语文','zh-CN',12,14);
b1.units.push({id:'u2',name:'第二单元',weekStart:5,words:[mkWord('超前词')]});
ok(M.currentWeek(b1)===3,'学期起点 14 天前 → 第 3 周（实际 '+M.currentWeek(b1)+'）');
ok(M.activePool(b1).length===12,'只看到第一单元 12 个词（实际 '+M.activePool(b1).length+'）');
let picked=M.pickWords(b1,10);
ok(picked.every(w=>w.text!=='超前词'),'抽出的词不含未解锁单元');
ok(picked.length===10,'抽满 10 个词');

console.log('\n[2] 权重公式');
fresh();
b1=mkBank('语文','zh-CN',0,14);
const U=b1.units[0];
U.words=[mkWord('新词'),mkWord('半熟',{heard:3}),mkWord('错1次',{errors:1})];
const st=b1.settings;
ok(M.weightOf(U.words[0],st)===7,'新词权重 7');
ok(M.weightOf(U.words[1],st)===4,'听 3 次权重 4');
ok(M.weightOf(U.words[2],st)===10.5,'错 1 次权重 7×1.5 = 10.5');
U.words.push(mkWord('已过关',{heard:7,mastered:true,streak:2}));
ok(M.weightOf(U.words[3],st)===0,'过关词权重归零');

console.log('\n[3] 错词强制入选 + 目标次数累加（含封顶）');
fresh();
b1=mkBank('语文','zh-CN',12,14);
let first=M.pickWords(b1,10);
let wrong=[first[0].id,first[1].id,first[2].id];
M.settle(b1,'daily',first,wrong,null);
ok(first[0].target===8.5,'错词目标 7 → 8.5');
ok(M.DB.forced[b1.id].length===3,'3 个错词进入强制队列');
let second=M.pickWords(b1,10);
ok(wrong.every(id=>second.some(w=>w.id===id)),'下次必含上次 3 个错词');
for(let i=0;i<6;i++) M.settle(b1,'daily',[first[0]],[first[0].id],null);
ok(first[0].target===12,'目标次数封顶在 12（实际 '+first[0].target+'）');

console.log('\n[4] 错词配额：错 8 个，下次最多带 5 个');
fresh();
b1=mkBank('语文','zh-CN',20,14);
let f2=M.pickWords(b1,10);
let wrong8=f2.slice(0,8).map(w=>w.id);
M.settle(b1,'daily',f2,wrong8,null);
let third=M.pickWords(b1,10);
ok(third.filter(w=>wrong8.includes(w.id)).length===5,'下次强制入选 5 个（10×50%）实际 '
  +third.filter(w=>wrong8.includes(w.id)).length);
ok(M.DB.forced[b1.id].length===8,'剩余 3 个仍留在队列，等再下次');

console.log('\n[5] 毕业线：听满上限自动过关并标记');
fresh();
b1=mkBank('语文','zh-CN',0,14);
const W=mkWord('顽固词'); b1.units[0].words=[W];
for(let i=0;i<14;i++) M.settle(b1,'daily',[W],[W.id],null);
ok(W.heard===14 && !W.mastered,'听 14 次仍未毕业');
M.settle(b1,'daily',[W],[W.id],null);
ok(W.mastered===true,'听满 15 次自动毕业');
ok(W.graduated===true,'标记为 graduated，交给线下补');
ok(M.DB.forced[b1.id].indexOf(W.id)===-1,'毕业时同时移出错词队列');
ok(!M.hasWork(b1),'全部毕业后 hasWork 为 false');

console.log('\n[6] 积分规则');
fresh();
b1=mkBank('语文','zh-CN',10,14);
b1.settings.deadline='23:59';
let r1=M.settle(b1,'daily',M.pickWords(b1,10),[],null);
ok(r1.pts===50,'准时全对 = 50 分（实际 '+r1.pts+'）');
let g=M.pickWords(b1,10);
ok(M.settle(b1,'daily',g,[g[0].id,g[1].id],null).pts===44,'准时错 2 个 = 44 分');
b1.settings.deadline='00:01';
let g3=M.pickWords(b1,10);
let r3=M.settle(b1,'daily',g3,g3.map(w=>w.id),null);
ok(r3.pts===10 && r3.quality===0,'逾期全错 = 10 分，质量分不为负');
b1.settings.deadline='23:59';
ok(M.settle(b1,'extra',M.pickWords(b1,10),[],null).pts===15,'加练全对 = 30×0.5 = 15 分');

console.log('\n[7] 抽不满不复活已过关的词');
fresh();
b1=mkBank('语文','zh-CN',0,14);
const A=mkWord('A'),B=mkWord('B');
b1.units[0].words=[A,B];
ok(M.pickWords(b1,10).length===2,'池里只有 2 个词就只抽 2 个');
for(let i=0;i<9;i++) M.settle(b1,'daily',[A,B],[],null);
ok(A.mastered&&B.mastered,'两个词都过关');
ok(M.pickWords(b1,10).length===0,'全部过关后日常听写返回空，不再凑数');
ok(M.pickWords(b1,10,true).length===2,'加练允许复活 2 个做总复习');

console.log('\n[8] 多词库：各库互不干扰');
fresh();
const zh=mkBank('语文','zh-CN',12,14);
const en=mkBank('英语','en-US',12,14);
ok(M.activeBanks().length===2,'两个词库同时在用');
let pe=M.pickWords(en,10);
M.settle(en,'daily',pe,[pe[0].id],null);
ok(M.DB.forced[en.id].length===1,'英语错词进英语队列');
ok((M.DB.forced[zh.id]||[]).length===0,'不影响语文队列');
ok(M.pickWords(zh,10).every(w=>!M.DB.forced[en.id].includes(w.id)),'语文抽词不含英语错词');
ok(zh.settings.dailyCount===10 && en.settings.dailyCount===12,'汉字库 10 词 / 字母库 12 词（预设不同）');
ok(zh.settings.gapRead===20 && en.settings.gapRead===15,'汉字库间隔 20s / 字母库 15s');
const old=mkBank('旧词库','zh-CN',12,70);
ok(M.currentWeek(old)>M.currentWeek(zh),'不同学期起点 → 进度周不同（'
  +M.currentWeek(zh)+' vs '+M.currentWeek(old)+'）');
const before=M.DB.points;
M.settle(zh,'daily',M.pickWords(zh,5),[],null);
M.settle(en,'daily',M.pickWords(en,5),[],null);
ok(M.DB.points>before,'两个词库的积分进同一个账户（+'+(M.DB.points-before)+' 分）');

console.log('\n[9] 归档：不占名额、数据保留、可恢复');
fresh();
for(let i=0;i<5;i++) mkBank('词库'+(i+1),'zh-CN',10,14);
ok(M.activeBanks().length===5,'5 个在用');
const arc=M.DB.banks[0];
M.settle(arc,'daily',M.pickWords(arc,5),[],null);
const sessBefore=M.DB.sessions.length;
arc.status='archived';
ok(M.activeBanks().length===4,'归档后只剩 4 个在用');
ok(M.archivedBanks().length===1,'归档列表里有它');
ok(M.DB.sessions.length===sessBefore,'听写记录完整保留');
ok(arc.units[0].words.length===10,'生词完整保留');
arc.status='active';
ok(M.activeBanks().length===5,'恢复后回到 5 个在用');

console.log('\n[10] v1 → v3 数据迁移');
const v1={v:1,
  settings:{dailyCount:9,deadline:'20:00',reads:3,gapRead:18,gapWord:28,rate:0.9,masterTarget:8,
    errPenalty:1.5,maxTarget:13,hardCap:16,forcedRatio:0.4,unitWeeks:4,unlockRate:0.85,
    startDate:'2026-09-01',strictGate:true,weekend:true,extraFactor:0.6,readHint:true},
  subjects:{ chinese:{label:'语文',lang:'zh-CN',units:[{id:'u1',name:'一单元',weekStart:1,
      words:[mkWord('天空'),mkWord('苹果')]}]},
    english:{label:'英语',lang:'en-US',units:[{id:'u2',name:'Unit 1',weekStart:1,
      words:[mkWord('apple')]}]} },
  forced:{chinese:['x1']}, sessions:[{date:'2026-10-10',sub:'chinese',type:'daily',pts:50,words:[]}],
  points:120, ledger:[]};
const v2=M.migrate(v1);
ok(v2.v===3,'版本号升到 3');
ok(v2.banks.length===2,'迁移出 2 个词库（语文 / 英语）实际 '+v2.banks.length);
ok(v2.banks[0].name==='语文' && v2.banks[1].name==='英语','名称保留');
ok(v2.banks[0].lang==='zh-CN' && v2.banks[1].lang==='en-US','语言正确映射');
ok(v2.banks[0].units[0].words.length===2,'语文生词 2 个保留');
ok(v2.banks[0].settings.dailyCount===9 && v2.banks[0].settings.deadline==='20:00','节奏设置带过来');
ok(v2.banks[0].settings.masterTarget===8,'权重设置带过来');
ok(v2.settings.strictGate===true && v2.settings.weekend===true,'全局开关带过来');
ok(v2.settings.extraFactor===0.6,'加练折扣带过来');
ok(v2.sessions[0].bankId===v2.banks[0].id,'听写记录关联到新词库 id');
ok(Object.values(v2.forced)[0][0]==='x1','错词队列迁移过来');
ok(v2.points===120,'积分保留');

console.log('\n[11] 语言预设');
ok(M.isCJK('zh-CN')&&M.isCJK('zh-HK')&&M.isCJK('ja-JP'),'中日韩判定为汉字语言');
ok(!M.isCJK('en-US')&&!M.isCJK('fr-FR'),'英法判定为字母语言');
ok(M.presetFor('zh-HK').gapWord===30,'粤语按汉字节奏（30s 词间隔）');
ok(M.presetFor('fr-FR').gapWord===22,'法语按字母节奏（22s 词间隔）');

console.log('\n结果: '+pass+' 通过 / '+fail+' 失败\n');
process.exit(fail?1:0);
