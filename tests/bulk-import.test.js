// 批量导入解析测试：从 index.html 读取脚本，喂入真实导入文件验证
const fs=require('fs'), path=require('path');
const store={};
const el=()=>({innerHTML:'',textContent:'',value:'',style:{setProperty(){}},classList:{contains:()=>false,toggle(){},add(){},remove(){}},querySelector:()=>el(),appendChild(){},remove(){},click(){},set checked(v){},get checked(){return false}});
global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
global.document={querySelector:()=>el(),getElementById:()=>el(),createElement:()=>el(),body:{appendChild(){}}};
global.window={}; global.confirm=()=>true; global.alert=()=>{};
global.speechSynthesis={getVoices:()=>[],speak(){},cancel(){},pause(){},resume(){}};
global.requestAnimationFrame=()=>0; global.Image=function(){}; global.Blob=function(){}; global.FileReader=function(){};
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
eval(src+'\n;module.exports={parseBulk,parseLines,mkW,defDB,newBank};');
const M=module.exports;
let pass=0,fail=0; const ok=(c,m)=>c?(pass++,console.log('  OK '+m)):(fail++,console.log('  XX '+m));
const txt=fs.readFileSync(path.join(__dirname,'..','词库导入-三上语文词语表.txt'),'utf8');
const blocks=M.parseBulk(txt);
ok(blocks.length===8,'识别 8 个【单元】（实际 '+blocks.length+'）');
const exp=[['第1组 · 第1周',1,21],['第2组 · 第4周',4,28],['第3组 · 第6周',6,22],['第4组 · 第9周',9,30],
  ['第5组 · 第11周',11,24],['第6组 · 第14周',14,33],['第7组 · 第16周',16,38],['第8组 · 第19周',19,54]];
let total=0;
blocks.forEach((b,i)=>{ ok(b.name===exp[i][0],'第'+(i+1)+'组名="'+exp[i][0]+'"');
  ok(b.weekStart===exp[i][1],'第'+(i+1)+'组周='+exp[i][1]); ok(b.rows.length===exp[i][2],'第'+(i+1)+'组词='+exp[i][2]); total+=b.rows.length; });
ok(total===250,'合计 250 词（实际 '+total+'）');
const junk=blocks.flatMap(b=>b.rows.map(r=>r.text)).filter(t=>/（|）|备注|说明|----|·/.test(t));
ok(junk.length===0,'无注解行混入');
const DB=M.defDB(); const zh=M.newBank('语文','zh-CN'); DB.banks.push(zh);
blocks.forEach(b=>{ const u={id:'u'+Math.random(),name:b.name,weekStart:b.weekStart,words:b.rows.map(r=>M.mkW(zh,r)),_open:false}; zh.units.push(u); });
ok(zh.units.length===8 && zh.units.reduce((a,u)=>a+u.words.length,0)===250,'批量建库 8 单元 / 250 词');
ok(zh.units[2].weekStart===6,'第3组 weekStart=6 对齐进度');
console.log('\n批量导入测试: '+pass+' 通过 / '+fail+' 失败\n'); process.exit(fail?1:0);
