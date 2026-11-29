(() => {
'use strict';
const FISH = [
 {id:'crucian',name:'鲫鱼',weight:40,min:9,max:31,base:12,speed:.34,turn:1.35,style:'smooth',rare:false},
 {id:'grass',name:'草鱼',weight:27,min:25,max:90,base:24,speed:.32,turn:1.5,style:'smooth',rare:false},
 {id:'carp',name:'鲤鱼',weight:17,min:22,max:75,base:25,speed:.45,turn:1.15,style:'mixed',rare:false},
 {id:'loach',name:'泥鳅',weight:8,min:8,max:26,base:20,speed:.7,turn:.9,style:'dart',rare:false},
 {id:'snakehead',name:'黑鱼',weight:5,min:24,max:72,base:40,speed:.67,turn:.75,style:'deep',rare:false},
 {id:'koi',name:'锦鲤',weight:2.5,min:22,max:68,base:68,speed:.55,turn:.95,style:'mixed',rare:true},
 {id:'absurd',name:'荒诞鱼（暂名）',weight:.5,min:12,max:80,base:95,speed:.73,turn:.7,style:'dart',rare:true}
];
const RODS = {
 branch:{name:'树枝鱼竿',width:.20,dur:null,price:0},
 bamboo:{name:'竹竿',width:.30,dur:10,price:60},
 crafted:{name:'精制鱼竿',width:.45,dur:10,price:160},
 master:{name:'大师竿',width:1,dur:1,price:Infinity}
};
const ENCHANTS = {
 special:{name:'特种率',desc:'极小、极大、异色更容易出现',price:95,uses:5},
 rare:{name:'稀有鱼种',desc:'锦鲤与原创鱼更容易上钩',price:110,uses:5},
 double:{name:'双倍售价',desc:'接下来钓到的鱼出售价值 ×2',price:180,uses:5}
};
const KEY='catch-big-fish-playtest-v2';
const $=s=>document.querySelector(s);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function newGame(){return {coins:500,playtestGrant:1,fish:[],discovered:{},records:{},totalCaught:{},catchHistory:[],pendingCatch:null,rods:[{id:'branch',type:'branch',dur:null,enchants:{}},{id:'master-0',type:'master',dur:1,enchants:{}}],equipped:'branch',masterReturnRod:'branch',nextId:1};}
let state;try{state=JSON.parse(localStorage.getItem(KEY))}catch{};
if(!state||!Array.isArray(state.rods)||!Array.isArray(state.fish))state=newGame();
state.discovered ||= {};state.records ||= {};state.totalCaught ||= {};state.catchHistory ||= [];state.nextId ||= 1;
state.masterReturnRod ||= 'branch';
if(!state.playtestGrant){state.coins=(Number(state.coins)||0)+500;state.playtestGrant=1}
state.rods=state.rods.filter(r=>r.type==='branch'||r.dur===null||r.dur>0);
if(!state.rods.some(r=>r.id===state.equipped))state.equipped=state.rods.some(r=>r.id===state.masterReturnRod)?state.masterReturnRod:'branch';
let pending=state.pendingCatch||null,mode='idle',selected=null,position=.5,target=.5,goal=.5,progress=0,zeroTime=0,firstContact=false,flawless=true,fightPhase='cruise',phaseTime=0,nextSurge=0,lastFrame=0,nextTurn=0,elapsed=0,raf=0,splashTimer=0,pointer=null,toastTimer=0;
const activeRod=()=>state.rods.find(r=>r.id===state.equipped)||state.rods[0];
function equipRod(id){
 const next=state.rods.find(r=>r.id===id);
 if(!next)return false;
 if(next.type==='master'&&activeRod().type!=='master')state.masterReturnRod=state.equipped;
 state.equipped=id;renderAll();draw();return true;
}
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}};
const tags=c=>[c.shiny?'<span class="badge shiny">异色</span>':'',c.tiny?'<span class="badge special">极小</span>':'',c.huge?'<span class="badge special">极大</span>':'',c.perfect?'<span class="badge special">完美追踪</span>':'',c.newRecord?'<span class="badge special">新尺寸纪录</span>':'',c.double?'<span class="badge">售价 ×2</span>':''].join('');
function fishArt(f,individual){
 const name=(individual?.shiny?'异色 ':'')+esc(f.name);
 if(f.id==='grass'&&!individual?.shiny&&!individual?.tiny&&!individual?.huge)return '<img class="fishArt" src="assets/fish/grass/normal.png" alt="草鱼">';
 if(f.id==='carp'&&!individual?.shiny&&!individual?.tiny&&!individual?.huge)return '<img class="fishArt" src="assets/fish/carp/normal.png" alt="鲤鱼">';
 if((f.id==='loach'||f.id==='snakehead'||f.id==='koi'||f.id==='absurd')&&!individual?.shiny&&!individual?.tiny&&!individual?.huge){
   return `<img class="fishArt" src="assets/fish/${f.id}/normal.png" alt="${esc(f.name)}">`;
 }
 if(f.id!=='crucian')return name;
 const category=individual?.shiny?'shiny':individual?.tiny?'tiny':individual?.huge?'huge':'normal';
 const alt=category==='huge'?'极大鲫鱼':category==='tiny'?'极小鲫鱼':name;
 return `<img class="fishArt" src="assets/fish/crucian/${category}.png" alt="${alt}">`;
}
function recordPhoto(f,category,label){
 const image=f.id==='crucian'?fishArt(f,{[category]:true}):'';
 return `<span class="photoSlot">${image}${label}</span>`;
}
const validRecordSize=size=>Number.isFinite(size)&&size>0;
function sizeRecordBreak(size,record){
 if(validRecordSize(record?.min)&&size<record.min)return {direction:'min',previousSize:record.min};
 if(validRecordSize(record?.max)&&size>record.max)return {direction:'max',previousSize:record.max};
 return null;
}
function sizeRecordText(c){
 if(!c.newRecord)return '';
 const {direction,previousSize}=c.sizeRecord||{};
 if(validRecordSize(previousSize)){
   if(direction==='max')return `最大纪录 · 原 ${previousSize}\u00a0cm`;
   if(direction==='min')return `最小纪录 · 原 ${previousSize}\u00a0cm`;
 }
 return '新尺寸纪录';
}
function showCatchResult(f,c){
 $('#resultPhoto').innerHTML=fishArt(f,c);
 $('#resultTags').innerHTML=tags(c);
 $('#resultTitle').textContent=f.name;
 const news=sizeRecordText(c)||(state.totalCaught[f.id]===1?'第一次发现！':'');
 const details=[`${c.size}\u00a0cm`,news].filter(Boolean).join(' · ');
 $('#resultText').textContent=details+(c.perfect?' 完美追踪，售价增加 15%。':'');
 $('#resultPrice').textContent=c.price;
 $('#overlay').classList.add('open');$('.result').classList.add('open');
}
function message(s){const t=$('#toast');t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600)}
function tab(id){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===id));renderAll();if(id==='play')requestAnimationFrame(draw)}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
function renderAll(){
 $('#coins').textContent=state.coins;$('#shopCoins').textContent=state.coins;
 const found=Object.keys(state.discovered).length;$('#count').textContent=`${found}/${FISH.length}`;$('#bookcount').textContent=`已发现 ${found} / ${FISH.length}`;
 $('#stockCount').textContent=state.fish.length;$('#inventoryCount').textContent=`${state.fish.length} 条鱼`;
 const rod=activeRod(),rd=RODS[rod.type];$('#rodName').textContent=rd.name;$('#durability').textContent=rod.dur===null?'无限耐久':`剩余 ${rod.dur} 次`;const rodOptions=state.rods.map(r=>`<option value="${esc(r.id)}">${RODS[r.type].name}${r.dur===null?' · 无限':` · ${r.dur} 次`}</option>`).join('');for(const selector of ['#quickRod','#shopRod']){const chooser=$(selector);chooser.innerHTML=rodOptions;chooser.value=rod.id;chooser.disabled=mode!=='idle'||!!pending;}
 $('#zoneLabel').textContent=mode==='idle'&&!pending?'点按抛竿':mode==='playing'?'拖动追鱼':'拖动鱼竿';
 $('#zone').setAttribute('aria-label',mode==='idle'&&!pending?'点按抛竿，拖动调整鱼竿范围':'拖动鱼竿范围追踪鱼影');
 $('#activeEnchants').innerHTML=Object.entries(rod.enchants||{}).filter(([,v])=>v>0).map(([k,v])=>`<span class="badge">${ENCHANTS[k].name} ${v} 次</span>`).join('');
 $('#cards').innerHTML=FISH.map(f=>{const known=state.discovered[f.id],rec=state.records[f.id]||{},first=rec.first,special=Object.entries({tiny:'极小',huge:'极大',shiny:'异色'}).filter(([k])=>rec[k]).map(([k,label])=>`<span class="badge ${k==='shiny'?'shiny':'special'}">${label} · ${k==='shiny'?rec[k].count+' 条':rec[k].size+' cm'}</span>`).join('');const photos=Object.entries({tiny:'极小照',huge:'极大照',shiny:'异色照'}).filter(([k])=>rec[k]).map(([k,label])=>recordPhoto(f,k,label)).join('');return `<article class="card ${known?'':'locked'}"><div class="art">${known?fishArt(f):'尚未发现'}</div><strong>${known?esc(f.name):'？？？'}</strong><p>${known?`首次照片：${first?.size??'—'} cm${first?.shiny?' · 异色':''}${first?.tiny?' · 极小':''}${first?.huge?' · 极大':''}<br>累计钓获 ${state.totalCaught[f.id]||0} 条 · 完美追踪 ${rec.perfect||0} 次<br>最小 ${rec.min??'—'} cm · 最大 ${rec.max??'—'} cm`:'从小鱼塘中钓起后揭晓'}</p><div class="photoSlots">${photos}</div><div class="badges">${special}</div></article>`}).join('');
 $('#inventoryList').innerHTML=state.fish.length?state.fish.map(c=>{const f=FISH.find(x=>x.id===c.species);return `<article class="stockitem"><div class="art">${fishArt(f,c)}</div><div class="itembody"><strong>${esc(f.name)}</strong><small>${c.size} cm · ◉ ${c.price}</small><div class="badges">${tags(c)}</div></div><button class="itemAction" data-sell="${c.id}">出售</button></article>`}).join(''):'<p class="notice">仓库还没有鱼。钓到鱼后可以选择留下或当场出售。</p>';
 $('#rods').innerHTML=state.rods.map(r=>{const info=RODS[r.type];return `<div class="roditem ${r.id===state.equipped?'equipped':''}"><div class="itembody"><strong>${info.name}</strong><small>${r.dur===null?'无限耐久':`剩余 ${r.dur} 次`} · 捕获范围 ${Math.round(info.width*100)}%</small><div class="badges">${Object.entries(r.enchants||{}).filter(([,v])=>v>0).map(([k,v])=>`<span class="badge">${ENCHANTS[k].name} ${v} 次</span>`).join('')}</div></div><button class="itemAction" data-equip="${esc(r.id)}" ${r.id===state.equipped?'disabled':''}>${r.id===state.equipped?'使用中':'装备'}</button></div>`}).join('');
 $('#shoplist').innerHTML=Object.entries(RODS).map(([type,r])=>`<article class="shopitem"><h3>${r.name}</h3><p>捕获范围 ${Math.round(r.width*100)}% · ${r.dur===null?'无限耐久':r.dur+' 次耐久'}</p><button data-buy="${type}" ${type==='master'||type==='branch'||state.coins<r.price?'disabled':''}>${type==='master'?'价格 ∞ · 不可购买':type==='branch'?'永久持有':`购买 · ◉ ${r.price}`}</button></article>`).join('');
 $('#enchantList').innerHTML=Object.entries(ENCHANTS).map(([key,e])=>{const remaining=rod.enchants?.[key]||0;return `<article class="shopitem"><h3>${e.name}</h3><p>${e.desc} · ${e.uses} 次抛竿</p><button data-enchant="${key}" ${remaining||state.coins<e.price?'disabled':''}>${remaining?`已附魔 · 剩余 ${remaining} 次`:`附魔当前鱼竿 · ◉ ${e.price}`}</button></article>`}).join('');
 persist();
}
function weightedFish(boost){let weights=FISH.map(f=>f.weight*(boost&&f.rare?4:1)),sum=weights.reduce((a,b)=>a+b,0),roll=Math.random()*sum;return FISH.find((_,i)=>(roll-=weights[i])<0)||FISH[0]}
function createCatch(f,ench){const q=Math.random(),size=Math.round((f.min+(f.max-f.min)*q)*10)/10,edge=ench.special?.active ? .07 : .025,tiny=q<edge,huge=q>1-edge,shiny=Math.random()<(ench.special?.active ? .02 : .005);let price=Math.round(f.base*(.65+q*.9));if(tiny)price*=5;if(huge)price*=2;if(shiny)price*=7;if(ench.double?.active)price*=2;return {id:'fish-'+Date.now()+'-'+Math.floor(Math.random()*999999),species:f.id,size,tiny,huge,shiny,double:!!ench.double?.active,price,at:new Date().toISOString()}}
function useRod(){const rod=activeRod();if(rod.dur!==null){rod.dur--;}for(const key of Object.keys(rod.enchants||{})){rod.enchants[key]=Math.max(0,rod.enchants[key]-1)}persist()}
function cast(){if(mode!=='idle'||pending||$('#escapeOverlay').classList.contains('open'))return;let rod=activeRod(),ench={};for(const k of Object.keys(ENCHANTS))ench[k]={active:(rod.enchants?.[k]||0)>0};selected=weightedFish(ench.rare.active);selected.catch=createCatch(selected,ench);selected.width=RODS[rod.type].width;useRod();target=.5;goal=.5;progress=0;zeroTime=0;firstContact=false;flawless=true;fightPhase='cruise';phaseTime=0;nextSurge=3.2+Math.random()*1.7;elapsed=0;lastFrame=0;nextTurn=.6;setFightCue('');mode='splash';$('#status').textContent='水面泛起水花……有鱼来了。';$('#phase').textContent='有鱼来了';$('#ripples').classList.add('visible');$('#target').classList.remove('visible','emerging');draw();renderAll();clearTimeout(splashTimer);splashTimer=setTimeout(()=>{if(mode!=='splash')return;mode='emerging';$('#ripples').classList.remove('visible');$('#target').classList.add('emerging');$('#phase').textContent='鱼影浮现';$('#status').textContent='鱼影正从水里靠近……';splashTimer=setTimeout(()=>{if(mode!=='emerging')return;mode='playing';$('#target').classList.remove('emerging');$('#target').classList.add('visible');$('#phase').textContent='鱼已上钩';$('#status').textContent='拖动水面，让鱼影留在捕获区域。';renderAll();lastFrame=0;raf=requestAnimationFrame(tick)},800)},1250)}
function draw(){
 const track=$('#track'),height=track.clientHeight;
 if(!height)return; // Recompute once the fishing view is visible again.
 position=clamp(position,0,1);
 const width=clamp(selected?.width??RODS[activeRod().type].width,0,1);
 const zoneHeight=height*width,center=position*height;
 $('#zone').style.height=zoneHeight+'px';
 $('#zone').style.top=clamp(center-zoneHeight/2,0,height-zoneHeight)+'px';
 $('#target').style.top=clamp(target,0,1)*height+'px';
 const percent=Math.round(progress*100),stage=percent<34?'low':percent<67?'mid':'high';
 $('#fill').style.width=percent+'%';
 $('#fill').dataset.stage=stage;
 $('#pct').textContent=percent+'%';
 $('.meter').setAttribute('aria-valuenow',percent);
 $('.meter').setAttribute('aria-valuetext',`${percent}% · ${stage==='low'?'红色':stage==='mid'?'橙色':'绿色'}`);
}
let dragStart=0,dragOffset=0,startedOnZone=false,dragged=false,suppressZoneClick=false;
function movePointer(e){
 if(pending)return;
 const rect=$('#track').getBoundingClientRect();
 if(!rect.height)return;
 position=clamp((e.clientY-dragOffset-rect.top)/rect.height,0,1);
 draw();
}
const water=$('#water'),zone=$('#zone');
water.addEventListener('pointerdown',e=>{
 if(pending||e.target.closest('.pondControls')||pointer!==null)return;
 pointer=e.pointerId;startedOnZone=!!e.target.closest('#zone');dragStart=e.clientY;dragged=false;
 const rect=$('#track').getBoundingClientRect();
 dragOffset=startedOnZone&&rect.height?e.clientY-(rect.top+position*rect.height):0;
 water.setPointerCapture(e.pointerId);
 if(!startedOnZone)movePointer(e);
});
water.addEventListener('pointermove',e=>{
 if(pointer!==e.pointerId)return;
 if(Math.abs(e.clientY-dragStart)>6)dragged=true;
 if(dragged||!startedOnZone)movePointer(e);
});
water.addEventListener('pointerup',e=>{
 if(pointer!==e.pointerId)return;
 pointer=null;
 if(startedOnZone){suppressZoneClick=dragged;if(!dragged&&mode==='idle')cast();setTimeout(()=>{suppressZoneClick=false},0)}
});
for(const event of ['pointercancel','lostpointercapture'])water.addEventListener(event,e=>{if(pointer===e.pointerId)pointer=null});
zone.addEventListener('click',()=>{if(suppressZoneClick){suppressZoneClick=false;return}if(mode==='idle')cast()});
function setFightCue(text,kind=''){
 const cue=$('#fightCue');cue.textContent=text;cue.className='fightCue'+(text?' visible':'')+(kind?' '+kind:'');
 water.classList.toggle('fighting',kind==='burst');water.classList.toggle('resting',kind==='rest');
}
function chooseGoal(){
 if(selected.style==='dart'&&Math.random()<.58)return Math.random()<.5?.08:.92;
 if(selected.style==='deep')return .43+Math.random()*.47;
 if(selected.style==='smooth')return clamp(target+(Math.random()-.5)*.65,.08,.92);
 return .07+Math.random()*.86;
}
function tick(now){
 if(mode!=='playing')return;
 if(!$('#play').classList.contains('active')){lastFrame=0;raf=requestAnimationFrame(tick);return}
 if(!lastFrame){lastFrame=now;raf=requestAnimationFrame(tick);return}
 const dt=Math.min((now-lastFrame)/1000,.05);lastFrame=now;elapsed+=dt;phaseTime+=dt;nextTurn-=dt;
 if(fightPhase==='cruise'&&elapsed>=nextSurge){
   fightPhase='warning';phaseTime=0;setFightCue('鱼影正在蓄力…','warning');
 }else if(fightPhase==='warning'&&phaseTime>.65){
   fightPhase='burst';phaseTime=0;goal=target<.5?.9:.1;nextTurn=.4;setFightCue('鱼猛地一挣！','burst');
 }else if(fightPhase==='burst'&&phaseTime>.95){
   fightPhase='rest';phaseTime=0;nextTurn=.3;setFightCue('鱼慢下来了，抓紧！','rest');
 }else if(fightPhase==='rest'&&phaseTime>1.4){
   fightPhase='cruise';phaseTime=0;nextSurge=elapsed+3.1+Math.random()*2;setFightCue('');
 }
 if(nextTurn<=0){
   if(fightPhase==='burst')goal=target<.5?.9:.1;
   else goal=chooseGoal();
   nextTurn=selected.turn*(selected.style==='dart'?.35+Math.random()*.55:.45+Math.random()*.85);
 }
 const speed=selected.speed*1.3*(fightPhase==='burst'?1.9:fightPhase==='rest'?.38:fightPhase==='warning'?.72:1);
 target+=clamp(goal-target,-speed*dt,speed*dt);
 const h=$('#track').clientHeight||430,zh=Math.min(h,h*selected.width),top=clamp(position*h-zh/2,0,h-zh),fy=target*h;
 const inside=fy>=top-8&&fy<=top+zh+8;
 if(inside){progress=clamp(progress+dt*.15*(fightPhase==='rest'?1.35:1),0,1);firstContact=true;if(zeroTime>0){zeroTime=0;$('#status').textContent='重新罩住鱼影，继续收线！'}}
 else{progress=clamp(progress-dt*.38,0,1);if(firstContact){flawless=false;if(progress<=0){if(zeroTime===0)$('#status').textContent='鱼快逃走了！赶紧罩住鱼影！';zeroTime+=dt}else zeroTime=0}}
 draw();
 if(progress>=1){finish(true);return}
 if((firstContact&&zeroTime>=.65)||(elapsed>65&&!firstContact)){finish(false);return}
 raf=requestAnimationFrame(tick);
}
function recordCatch(c){state.catchHistory.push({species:c.species,size:c.size,tiny:c.tiny,huge:c.huge,shiny:c.shiny,perfect:!!c.perfect,at:c.at});state.discovered[c.species]=true;state.totalCaught[c.species]=(state.totalCaught[c.species]||0)+1;let r=state.records[c.species] ||= {};r.first ||= {size:c.size,shiny:c.shiny,tiny:c.tiny,huge:c.huge};if(c.perfect)r.perfect=(r.perfect||0)+1;r.min=r.min===undefined?c.size:Math.min(r.min,c.size);r.max=r.max===undefined?c.size:Math.max(r.max,c.size);if(c.tiny&&(!r.tiny||c.size<r.tiny.size))r.tiny={size:c.size};if(c.huge&&(!r.huge||c.size>r.huge.size))r.huge={size:c.size};if(c.shiny){r.shiny ||= {count:0};r.shiny.count++}persist()}
function finish(success){
 cancelAnimationFrame(raf);setFightCue('');progress=0;zeroTime=0;draw();
 state.rods=state.rods.filter(r=>r.type==='branch'||r.dur===null||r.dur>0);
 if(!state.rods.some(r=>r.id===state.equipped))state.equipped=state.rods.some(r=>r.id===state.masterReturnRod)?state.masterReturnRod:'branch';
 mode='idle';$('#target').classList.remove('visible','emerging');$('#ripples').classList.remove('visible');$('#phase').textContent='等待抛竿';
 if(!success){$('#status').textContent='鱼逃走了。点击继续钓鱼重新抛竿。';selected=null;renderAll();draw();$('#escapeText').textContent=firstContact?'鱼影脱离捕获范围，进度归零后没能及时追回。':'鱼影始终没有进入捕获范围，这次没能钓到鱼。';$('#escapeOverlay').classList.add('open');$('.shell').inert=true;$('#escapeContinue').focus();return}
 pending=selected.catch;
 const sizeRecord=sizeRecordBreak(pending.size,state.records[pending.species]);
 pending.newRecord=!!sizeRecord;
 if(sizeRecord)pending.sizeRecord=sizeRecord;
 pending.perfect=flawless&&selected.width<1;
 if(pending.perfect)pending.price=Math.round(pending.price*1.15);
 state.pendingCatch=pending;recordCatch(pending);
 const f=selected;
 showCatchResult(f,pending);
 $('#status').textContent=`钓上了${f.name}！请选择入仓或出售。`;selected=null;renderAll();draw();
}
function decide(keep){if(!pending)return;const c=pending,f=FISH.find(x=>x.id===c.species);if(keep){state.fish.unshift(c);message(`${f.name}放入仓库`)}else{state.coins+=c.price;message(`${f.name}已出售，获得 ${c.price} 金币`)}pending=null;state.pendingCatch=null;$('#overlay').classList.remove('open');$('.result').classList.remove('open');$('#status').textContent='准备好就再抛一竿。';renderAll()}
for(const selector of ['#quickRod','#shopRod'])$(selector).addEventListener('change',e=>{if(mode!=='idle'||pending)return;equipRod(e.target.value)});$('#keep').addEventListener('click',()=>decide(true));$('#sell').addEventListener('click',()=>decide(false));
$('#escapeContinue').addEventListener('click',()=>{$('#escapeOverlay').classList.remove('open');$('.shell').inert=false;$('#status').textContent='准备好就再抛一竿。';$('#zone').focus()});
$('#inventoryList').addEventListener('click',e=>{const b=e.target.closest('[data-sell]');if(!b)return;const n=state.fish.findIndex(x=>x.id===b.dataset.sell);if(n<0)return;const c=state.fish.splice(n,1)[0];state.coins+=c.price;message(`出售成功，获得 ${c.price} 金币`);renderAll()});
$('#rods').addEventListener('click',e=>{const b=e.target.closest('[data-equip]');if(!b||mode!=='idle'||pending)return;equipRod(b.dataset.equip)});
$('#shoplist').addEventListener('click',e=>{const b=e.target.closest('[data-buy]');if(!b||mode!=='idle'||pending)return;const r=RODS[b.dataset.buy];if(!r||!Number.isFinite(r.price)||!r.price||state.coins<r.price)return;state.coins-=r.price;const id='rod-'+state.nextId++;state.rods.push({id,type:b.dataset.buy,dur:r.dur,enchants:{}});equipRod(id);message(`${r.name}已购买并装备`)});
$('#enchantList').addEventListener('click',e=>{const b=e.target.closest('[data-enchant]');if(!b||mode!=='idle'||pending)return;const k=b.dataset.enchant,info=ENCHANTS[k],r=activeRod();if(!info||state.coins<info.price||(r.enchants?.[k]||0)>0)return;state.coins-=info.price;r.enchants ||= {};r.enchants[k]=info.uses;message(`${RODS[r.type].name}获得${info.name}，增加 ${info.uses} 次`);renderAll()});
window.addEventListener('resize',draw);if(typeof ResizeObserver!=='undefined')new ResizeObserver(draw).observe($('#track'));document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing'){lastFrame=0}});
const context=document.modelContext;
if(context?.registerTool){
 const register=(name,description,properties,required,readOnly,execute)=>{try{void Promise.resolve(context.registerTool({name,title:description,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint:readOnly},execute})).catch(()=>{})}catch{}};
 register('read_fishing_state','查看鱼竿、金币、仓库和钓鱼状态',{},[],true,()=>({coins:state.coins,phase:mode,equipped:activeRod().type,rods:state.rods.map(r=>({id:r.id,type:r.type,durability:r.dur,enchants:r.enchants})),fishInInventory:state.fish.length,discovered:Object.keys(state.discovered).length}));
 register('equip_fishing_rod','装备已有鱼竿',{rodId:{type:'string'}},['rodId'],false,({rodId})=>{if(mode!=='idle'||pending)throw Error('请在钓鱼结束后操作');if(!state.rods.some(r=>r.id===rodId))throw Error('鱼竿不存在');equipRod(rodId);return {equipped:activeRod().type,rodId}});
 register('buy_fishing_rod','用金币购买并装备鱼竿',{type:{type:'string',enum:['bamboo','crafted']}},['type'],false,({type})=>{const b=$(`[data-buy="${type}"]`);if(mode!=='idle'||pending||!b||b.disabled)throw Error('当前不能购买');b.click();return {coins:state.coins,equipped:activeRod().type}});
 register('enchant_fishing_rod','为当前鱼竿购买附魔',{type:{type:'string',enum:['special','rare','double']}},['type'],false,({type})=>{const b=$(`[data-enchant="${type}"]`);if(mode!=='idle'||pending||!b||b.disabled)throw Error('当前不能购买附魔');b.click();return {coins:state.coins,remaining:activeRod().enchants[type]}});
 register('sell_inventory_fish','出售仓库中指定的鱼',{fishId:{type:'string'}},['fishId'],false,({fishId})=>{if(!state.fish.some(c=>c.id===fishId))throw Error('鱼不在仓库');const b=Array.from(document.querySelectorAll('[data-sell]')).find(x=>x.dataset.sell===fishId);b.click();return {coins:state.coins,fishInInventory:state.fish.length}});
}
renderAll();draw();
if(pending){
 const f=FISH.find(x=>x.id===pending.species);
 if(f)showCatchResult(f,pending);
}
})();
