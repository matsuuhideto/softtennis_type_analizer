/* タイプ診断 — ui.js（画面）
   大会で相手を分析（後衛診断・前衛診断・ペア対策・早見表・観察ガイド）と、
   チーム内タイプ診断（メンバー・後衛診断・前衛診断・ペア相性）。
   保存は Store（store.js）だけを通す。文言は T()（i18n.js）、診断の中身は CT()（content/*.js）。
   ※ classic script。index.html で決まった順に読みこみ、上の階層の名前を共有します。 */

const li=a=>a.map(x=>`<li>${x}</li>`).join('');
const KC={shoot:'var(--acc)',mid:'var(--court)',lob:'#7ea9dd',cut:'#2a9d8f'};
const flash=(el,t,err)=>{if(!el)return;el.textContent=t;el.classList.toggle('err',!!err)};
let toastT;function toast(t){const e=$('toast');if(!e)return;e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2600)}

/* ---- 名前・表示 ---- */
const cType=(pos,code)=>((CT().types||{})[pos]||{})[code];
// 「A 速攻シュート型」の形（記号と名前の並びは言語ごとに辞書で決める）
function tLabel(pos,code){const t=typeOf(pos,code),c=cType(pos,code);return t&&c?T('type.label',{mark:t.mark,name:c.name}):T('type.none')}
const fLabel=(pos,id)=>((CT().factors||{})[pos]||{})[id]||{label:id,hint:'',opts:{}};
const optLabel=(pos,id,v)=>fLabel(pos,id).opts[v]||v;
const tip=(pos,id,v)=>(((CT().tips||{})[pos]||{})[id]||{})[v];
const posName=p=>O.pos.includes(p)?T('opt.pos.'+p):'';   // 決まった値だけ（共有データの値をそのまま出さない）

/* ---- 入力途中の診断（端末だけ） ---- */
// 端末に残っている入力も、決まった値だけにして読む
const readDraft=k=>cleanAnswers(POS_OF[k],lsGet(DRAFT_KEYS[k],{}));
const readPair=()=>{const p=lsGet(DRAFT_KEYS.pair,{})||{};return{b:typeOf('back',p.b)?p.b:'',f:typeOf('front',p.f)?p.f:'',bManual:!!p.bManual&&!!typeOf('back',p.b),fManual:!!p.fManual&&!!typeOf('front',p.f)}};
const POS_OF={b:'back',z:'front'};
let bsel=readDraft('b'),zsel=readDraft('z'),pair=readPair();

/* チームのメンバーを診断しているとき（相手の入力は stash に退避） */
let who=null,stash=null,regMsg='',regErr=false,pendingId;
const lastWho={b:'',z:''};
const teamDraft=new Map();   // 登録していないメンバーの診断の途中（ほかの画面を見て戻ったときのため。開いている間だけ）
const curSel=()=>who.kind==='b'?bsel:zsel;
const keepDraft=()=>{if(!who||!who.id)return;const k=who.kind+'|'+who.id;if(JSON.stringify(curSel())!==who.base)teamDraft.set(k,clone(curSel()));else teamDraft.delete(k)};
const tapped=()=>{if(who)regMsg=''};   // 特徴を変えたら「登録しました」を消す
const whoM=()=>who&&Store.player(who.id);
const saveB=()=>{if(!(who&&who.kind==='b'))lsSet(DRAFT_KEYS.b,bsel)};
const saveZ=()=>{if(!(who&&who.kind==='z'))lsSet(DRAFT_KEYS.z,zsel)};
const memByPos=p=>Store.players().filter(m=>m.pos===p||m.pos==='all');
const typeCodeOf=(m,pos)=>{const d=Store.latest(m.id,pos);return d?d.type_code:''};
const POSN={b:'back',z:'front'};

// 大会の診断で特徴を入れたら、ペア対策は前にボタンで選んだタイプより、いまの診断を使う
const autoPair=k=>{if(who||!pair[k+'Manual'])return;pair[k]='';pair[k+'Manual']=false;lsSet(DRAFT_KEYS.pair,pair)};

/* ================= 後衛診断 ================= */
const ratioBar=o=>{const p=norm(o);return KY.filter(k=>p[k]>0).map(k=>`<i style="width:${p[k]}%;background:${KC[k]}" title="${esc(optLabel('back','kyu',k))}">${p[k]>=14?esc(optLabel('back','kyu',k)):''}</i>`).join('')};
function renderBFacs(){
 $('bfacs').innerHTML=BF.map(f=>{const L=fLabel('back',f.id);return f.ratio?`<div class="fac"><h3>${L.label}<small>${L.hint}</small></h3><div class="rbar" id="rbar"></div>${f.opts.map(o=>`<div class="rg"><label for="r-${o}"><b style="background:${KC[o]}"></b>${L.opts[o]}</label><input type="range" id="r-${o}" data-k="${o}" min="0" max="10" step="1" value="${Math.round(+((bsel.kyu||{})[o])||0)}"><output id="o-${o}"></output></div>`).join('')}<p class="rh">${T('diag.b.ratioHint')}</p></div>`
 :`<div class="fac"><h3>${L.label}<small>${L.hint}</small></h3><div class="seg">${f.opts.map(o=>`<button type="button" data-f="${f.id}" data-v="${o}" aria-pressed="${bsel[f.id]===o}">${L.opts[o]}</button>`).join('')}</div></div>`}).join('');
 updRatio();
}
function updRatio(){const o=bsel.kyu||{},p=norm(o),has=kyuSum(o)>0;$('rbar').innerHTML=has?ratioBar(o):`<span>${T('diag.b.ratioEmpty')}</span>`;KY.forEach(k=>$('o-'+k).textContent=has?T('res.pct',{n:Math.round(p[k])}):'–')}
function resultHTML(pos,r,n,few,closeNote){
 const top=r[0],t=cType(pos,top.code);
 return`<div class="top"><h2>${tLabel(pos,top.code)}</h2><span class="pct">${T('res.pct',{n:top.p})}</span></div><p class="catch">${t.desc}</p>
 <div class="key"><span>${T('res.key')}</span>${t.key}</div>
 <div class="two"><div class="box"><h4>${T('res.ownBack')}</h4><ul>${li(t.k)}</ul></div><div class="box"><h4>${T('res.ownFront')}</h4><ul>${li(t.z)}</ul></div></div>
 <div class="ng"><b>${T('res.ng')}</b>${t.ng}</div>
 <div class="bars">${r.map(x=>`<div class="bar"><span>${tLabel(pos,x.code)}</span><span class="tr"><i style="width:${x.p}%;${x===top?'background:var(--acc)':''}"></i></span><span>${T('res.pct',{n:x.p})}</span></div>`).join('')}</div>
 ${n<3?`<p class="alt">${T(few)}</p>`:(r[1].p>=top.p-10?`<p class="alt">${T('res.close',{name:tLabel(pos,r[1].code)})}${closeNote||''}</p>`:'')}
 ${regBox(pos==='back'?'b':'z',top.code)}`;
}
function tipsHTML(list){return list.length?`<h3>${T('res.tips')}</h3>`+list.map(x=>`<div class="ft"><b>${x.t}</b><p><em>${T('res.tipBack')}</em> ${x.k}</p><p><em>${T('res.tipFront')}</em> ${x.z}</p></div>`).join(''):''}
function renderBRes(){
 const res=$('bres'),ft=$('bftips'),n=Object.keys(bsel).length;
 if(!n){res.innerHTML=`<h2 style="font-size:24px">${T('res.empty.h')}</h2><p class="empty">${T('res.empty.b')}</p>`;ft.innerHTML='';return}
 res.innerHTML=resultHTML('back',bScore(bsel),n,'res.few.b');
 const tips=[];
 Object.entries(bsel).forEach(([k,v])=>{if(k==='kyu'){const p=norm(v);KY.filter(x=>p[x]>=(x==='cut'?20:30)).sort((a,b)=>p[b]-p[a]).forEach(x=>{const t=tip('back','kyu',x);if(t)tips.push({...t,t:T('tip.withPct',{t:t.t,n:Math.round(p[x])})})})}else{const t=tip('back',k,v);if(t)tips.push(t)}});
 ft.innerHTML=tipsHTML(tips);
}
$('bfacs').addEventListener('click',e=>{const b=e.target.closest('button[data-f]');if(!b)return;const f=b.dataset.f,v=b.dataset.v;if(bsel[f]===v)delete bsel[f];else bsel[f]=v;tapped();autoPair('b');saveB();renderBFacs();renderBRes()});
$('bfacs').addEventListener('input',e=>{const r=e.target.closest('input[data-k]');if(!r)return;const o={...(bsel.kyu||{})};o[r.dataset.k]=+r.value;if(kyuSum(o)>0)bsel.kyu=o;else delete bsel.kyu;tapped();autoPair('b');saveB();updRatio();renderBRes()});
$('breset').addEventListener('click',()=>{bsel={};tapped();saveB();renderBFacs();renderBRes()});

/* ================= 前衛診断 ================= */
function renderZFacs(){$('zfacs').innerHTML=ZF.map(f=>{const L=fLabel('front',f.id);return`<div class="fac"><h3>${L.label}<small>${L.hint}</small></h3><div class="seg">${f.opts.map(o=>`<button type="button" data-f="${f.id}" data-v="${o}" aria-pressed="${zsel[f.id]===o}">${L.opts[o]}</button>`).join('')}</div></div>`}).join('')}
function renderZRes(){
 const res=$('zres'),ft=$('zftips'),n=zMainCount(zsel);
 ft.innerHTML=tipsHTML(Object.entries(zsel).map(([k,v])=>tip('front',k,v)).filter(Boolean));
 if(!n){res.innerHTML=`<h2 style="font-size:24px">${T('res.empty.h')}</h2><p class="empty">${T('res.empty.z')}</p>`;return}
 const r=zScore(zsel),a=r[0].code,b=r[1].code;
 const note=(a==='all_attack'&&b==='read_lure')||(a==='read_lure'&&b==='all_attack')?((CT().notes||{}).all_attack_vs_read_lure||''):'';
 res.innerHTML=resultHTML('front',r,n,'res.few.z',note);
}
$('zfacs').addEventListener('click',e=>{const b=e.target.closest('button[data-f]');if(!b)return;const f=b.dataset.f,v=b.dataset.v;if(zsel[f]===v)delete zsel[f];else zsel[f]=v;tapped();autoPair('f');saveZ();renderZFacs();renderZRes()});
$('zreset').addEventListener('click',()=>{zsel={};tapped();saveZ();renderZFacs();renderZRes()});

/* ================= チーム内の診断（メンバーを選んで診断し、記録を残す） ================= */
function enterTeam(kind,id){
 if(who&&who.kind!==kind)endDiag(true);
 if(!who){who={kind,id:''};if(kind==='b'){stash=bsel;bsel={}}else{stash=zsel;zsel={}}id=id??lastWho[kind]}
 if(id!==undefined&&id!==null)pickWho(id);
 rerenderDiag();
}
// いちばん新しい診断でタップした特徴から始める
function pickWho(id){
 keepDraft();who.id=id;lastWho[who.kind]=id;regMsg='';
 const m=whoM(),d=m&&Store.latest(m.id,POSN[who.kind]),a=d&&d.answers?clone(d.answers):{};
 if(who.kind==='b')bsel=cleanAnswers('back',migrateBsel(a));else zsel=cleanAnswers('front',migrateZsel(a));
 who.base=JSON.stringify(curSel());
 const dr=teamDraft.get(who.kind+'|'+id);if(dr){if(who.kind==='b')bsel=clone(dr);else zsel=clone(dr)}
}
function endDiag(quiet){
 if(!who)return;
 keepDraft();
 if(who.kind==='b')bsel=stash||{};else zsel=stash||{};
 who=null;stash=null;if(!quiet)rerenderDiag();
}
function startDiag(kind,id){pendingId=id;const h=kind==='b'?'#tkoue':'#tzenei';if(location.hash===h)route();else location.hash=h}
function rerenderDiag(){renderBFacs();renderBRes();renderZFacs();renderZRes();renderWho()}
function renderWho(){
 ['b','z'].forEach(k=>{
  const on=who&&who.kind===k,m=on&&whoM(),pos=POSN[k];
  if(on){
   const L=memByPos(pos);
   $(k+'who').innerHTML=L.length?`<div class="pick"><label for="who-${k}">${T('who.label')}</label><select id="who-${k}" data-who="${k}"><option value="">${T('common.choose')}</option>${L.map(x=>`<option value="${esc(x.id)}"${x.id===who.id?' selected':''}>${esc(T('who.option',{name:x.name,type:tLabel(pos,typeCodeOf(x,pos))}))}</option>`).join('')}</select></div>`
    :`<div class="pick"><p style="margin:0">${T('who.none.html',{pos:esc(posName(pos))})}</p></div>`;
  }else $(k+'who').innerHTML='';
  $(k+'hd').textContent=on?(m?T('who.heading',{name:m.name}):T('who.headingNone')):T(k==='b'?'diag.b.h':'diag.z.h');
  $(k==='b'?'bnext':'znext').hidden=!!on;
 });
}
document.addEventListener('change',e=>{const s=e.target.closest('select[data-who]');if(!s||!who)return;pickWho(s.value);rerenderDiag()});
function regBox(kind,code){
 if(!who||who.kind!==kind)return'';
 const m=whoM(),pos=POSN[kind];
 if(!m)return`<div class="reg"><h4>${T('reg.h0')}</h4><p style="margin:0">${T('reg.pick')}</p></div>`;
 if(!code)return'';
 return`<div class="reg"><h4>${esc(T('reg.h',{name:m.name}))}</h4><p style="color:inherit;font-size:14px;margin:0 0 8px">${T('reg.note')}</p><div class="row"><button class="btn pri" type="button" data-reg="${kind}" data-type="${code}">${esc(T('reg.btn',{type:tLabel(pos,code)}))}</button></div><p id="regmsg-${kind}" class="msg${regErr?' err':''}">${esc(regMsg)}</p></div>`;
}
// 診断を1回ごとの記録として保存（type_diagnoses の形）
function newDiagnosis(pid,position,code,answers,scores,method){
 const now=Date.now();
 return{id:newId(),sv:SCHEMA_V,player_id:pid,position,type_code:code,scores:scores||{},answers:answers||{},answers_v:ANSWERS_V,method,context:'team',
  visible_to_player:true,diagnosed_by:null,diagnosed_at:new Date(now).toISOString(),created:now,deleted_at:null};
}
const BZ=pos=>pos==='back'?BF:ZF;
function doReg(kind,code){
 const m=whoM();if(!m||who.kind!==kind)return;
 const pos=POSN[kind],ans=clone(kind==='b'?bsel:zsel),sc=scoresObj(kind==='b'?bScore(ans):zScore(ans));
 // 続けて2回押しても、同じ内容の記録を増やさない（10分以内）
 const last=Store.latest(m.id,pos),same=last&&last.type_code===code&&last.method==='tap'&&Date.now()-Date.parse(last.diagnosed_at)<600000&&BZ(pos).every(f=>JSON.stringify(last.answers[f.id])===JSON.stringify(ans[f.id]));
 if(!same)Store.putDiag(newDiagnosis(m.id,pos,code,ans,sc,'tap'));
 who.base=JSON.stringify(curSel());teamDraft.delete(kind+'|'+m.id);
 if(m.pos!==pos&&m.pos!=='all')Store.putPlayer({...m,pos:'all'});
 regMsg=T('reg.done',{name:m.name,type:tLabel(pos,code)});regErr=false;
 const el=$('regmsg-'+kind);if(el)flash(el,regMsg);
 renderWho();
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-reg]');if(b)doReg(b.dataset.reg,b.dataset.type)});

/* ================= ペア対策（大会） ================= */
const curB=()=>pair.bManual?pair.b:(Object.keys(bsel).length&&!(who&&who.kind==='b')?bScore(bsel)[0].code:(pair.b||''));
const curF=()=>pair.fManual?pair.f:(zMainCount(zsel)&&!(who&&who.kind==='z')?zScore(zsel)[0].code:(pair.f||''));
const segBtns=(attr,list,cur)=>list.map(o=>`<button type="button" ${attr}="${o[0]}" aria-pressed="${cur===o[0]}">${o[1]}</button>`).join('');
const bSig=code=>Object.entries(SIG.back[code]).map(([k,v])=>k==='kyu'?`<div class="rbar sm">${ratioBar(v)}</div>`:[].concat(v).map(x=>`<span>${optLabel('back',k,x)}</span>`).join('')).join('');
const zSig=code=>Object.entries(SIG.front[code]).map(([k,v])=>[].concat(v).map(x=>`<span>${T('sig.short',{f:T('fshort.'+k),v:optLabel('front',k,x)})}</span>`).join('')).join('');
const typeRow=(pos,code)=>{const t=cType(pos,code);return`<tr><td>${tLabel(pos,code)}<small>${t.desc}</small></td><td><div class="tags">${pos==='back'?bSig(code):zSig(code)}</div></td><td><b>${t.key}</b></td><td><ul>${li(t.k)}</ul></td><td><ul>${li(t.z)}</ul></td><td>${t.ng}</td></tr>`};
function renderPair(){
 const f=curF(),b=curB();
 $('pb').innerHTML=segBtns('data-pb',BACK_TYPES.map(x=>[x.code,tLabel('back',x.code)]),b);
 $('pf').innerHTML=segBtns('data-pf',FRONT_TYPES.map(x=>[x.code,tLabel('front',x.code)]),f);
 const rows=[b?typeRow('back',b):'',f?typeRow('front',f):''].join('');
 $('ptypewrap').hidden=!rows;document.querySelector('#ptype tbody').innerHTML=rows;
 const el=$('pres');
 if(!b||!f){el.innerHTML=`<h2 style="font-size:24px">${T('pair.empty.h')}</h2><p class="empty">${!b?T('pair.empty.b'):''}${!f?T('pair.empty.f'):''}</p>`;return}
 const s=sym(b,f),pt=pairTypeOf(b,f),pc=pt&&(CT().pairTypes||{})[pt.id],wk=weakKey(b,f),wt=wk&&(CT().weak||{})[wk];
 const own=zMainCount(zsel)&&!(who&&who.kind==='z')&&zScore(zsel)[0].code===f,ug=own&&zsel.ugoki?tip('front','ugoki',zsel.ugoki):null,fe=own&&zsel.feint==='on'?tip('front','feint','on'):null;
 el.innerHTML=`<div class="top"><h2>${pc?pc.name:T('pair.title')}</h2><span class="sym" title="${T('sym.'+SYM_KEY[s])}">${s}</span></div>
 <p class="catch">${T('pair.catch',{b:tLabel('back',b),f:tLabel('front',f),s:T('sym.'+SYM_KEY[s])})}</p>
 <div class="key"><span>${T('res.key')}</span>${pc?pc.key:(wt||T('pair.defaultKey'))}</div>
 ${pc?`<div class="two"><div class="box"><h4>${T('res.ownBack')}</h4><ul>${li(pc.k)}</ul></div><div class="box"><h4>${T('res.ownFront')}</h4><ul>${li(pc.z)}</ul></div></div><div class="ng"><b>${T('res.ng')}</b>${pc.ng}</div>`:''}
 ${wt&&pc?`<div class="note"><b>${T('pair.weak')}</b>${wt}</div>`:''}
 <div class="note"><b>${T('pair.source')}</b>${(CT().source||{})[sourceKey(b,f)]||''}<br><span style="color:var(--mute);font-size:14px">${T('pair.rule')}</span></div>
 ${ug?`<div class="note"><b>${T('pair.tipLabel',{t:ug.t})}</b>${ug.k}</div>`:''}${fe?`<div class="note"><b>${T('pair.tipLabel',{t:fe.t})}</b>${fe.k}</div>`:''}`;
}
$('v-pair').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.pb){if(curB()===b.dataset.pb&&pair.bManual){pair.b='';pair.bManual=false}else{pair.b=b.dataset.pb;pair.bManual=true}}
 else if(b.dataset.pf){if(curF()===b.dataset.pf&&pair.fManual){pair.f='';pair.fManual=false}else{pair.f=b.dataset.pf;pair.fManual=true}}
 else return;
 lsSet(DRAFT_KEYS.pair,pair);renderPair();
});

/* ================= 早見表・観察ガイド ================= */
function renderRef(){
 document.querySelector('#btbl tbody').innerHTML=BACK_TYPES.map(t=>typeRow('back',t.code)).join('');
 document.querySelector('#ztbl tbody').innerHTML=FRONT_TYPES.map(t=>typeRow('front',t.code)).join('');
 const U=(CT().tips||{}).front||{};
 $('utbl').innerHTML=[...Object.values(U.ugoki||{}),(U.feint||{}).on].filter(Boolean).map(x=>`<div class="ft"><b>${x.t}</b><p><em>${T('res.tipBack')}</em> ${x.k}</p><p><em>${T('res.tipFront')}</em> ${x.z}</p></div>`).join('');
 const P=CT().pairTypes||{};
 document.querySelector('#ptbl tbody').innerHTML=PAIR_TYPES.map(p=>{const c=P[p.id];return`<tr><td>${c.name}</td><td>${esc(T('pt.combo',{b:p.b.map(x=>typeOf('back',x).mark).join(T('list.dot')),f:p.f.map(x=>typeOf('front',x).mark).join(T('list.dot'))}))}</td><td><b>${c.key}</b></td><td><ul>${li(c.k)}</ul></td><td><ul>${li(c.z)}</ul></td></tr>`}).join('');
 const steps=S=>(S||[]).map((s,i)=>`<div class="st"><div class="n">${i+1}</div><div><h3>${s.t}</h3><p>${s.d}</p><ul>${li(s.items)}</ul></div></div>`).join('');
 const G=CT().guide||{};$('bsteps').innerHTML=steps(G.back);$('zsteps').innerHTML=steps(G.front);
}
document.querySelector('#v-hayami .jump').addEventListener('click',e=>{const a=e.target.closest('a[data-j]');if(!a)return;e.preventDefault();$(a.getAttribute('href').slice(1)).scrollIntoView({behavior:'smooth'})});

/* ================= チームのペア相性 ================= */
let tsel=null;const tp={b:'',f:''};
function renderAisho(){
 const BM=memByPos('back'),FM=memByPos('front');
 const bm=c=>BM.filter(m=>typeCodeOf(m,'back')===c),fm=c=>FM.filter(m=>typeCodeOf(m,'front')===c);
 const cnt=(b,f)=>{let n=0;bm(b).forEach(x=>fm(f).forEach(y=>{if(x.id!==y.id)n++}));return n};
 if(tp.b&&!BM.some(m=>m.id===tp.b))tp.b='';if(tp.f&&!FM.some(m=>m.id===tp.f))tp.f='';
 $('tp-b').innerHTML=`<option value="">${T('common.choose')}</option>`+BM.map(m=>`<option value="${esc(m.id)}"${m.id===tp.b?' selected':''}>${esc(T('who.option',{name:m.name,type:tLabel('back',typeCodeOf(m,'back'))}))}</option>`).join('');
 $('tp-f').innerHTML=`<option value="">${T('common.choose')}</option>`+FM.map(m=>`<option value="${esc(m.id)}"${m.id===tp.f?' selected':''}>${esc(T('who.option',{name:m.name,type:tLabel('front',typeCodeOf(m,'front'))}))}</option>`).join('');
 const pb=BM.find(m=>m.id===tp.b),pf=FM.find(m=>m.id===tp.f),pbc=pb&&typeCodeOf(pb,'back'),pfc=pf&&typeCodeOf(pf,'front');
 if(pb&&pf&&pbc&&pfc&&pb.id!==pf.id)tsel=[pbc,pfc];
 const names=a=>a.length?`<span class="who">${a.map(m=>m.id===tp.b||m.id===tp.f?`<b>${esc(m.name)}</b>`:esc(m.name)).join(T('list.sep'))}</span>`:'';
 $('tmx').innerHTML=`<thead><tr><th>${T('mx.corner')}</th>${FRONT_TYPES.map(z=>`<th>${tLabel('front',z.code)}${names(fm(z.code))}</th>`).join('')}</tr></thead><tbody>${BACK_TYPES.map(bt=>`<tr><th>${tLabel('back',bt.code)}${names(bm(bt.code))}</th>${FRONT_TYPES.map(z=>{const s=sym(bt.code,z.code),n=cnt(bt.code,z.code),on=tsel&&tsel[0]===bt.code&&tsel[1]===z.code;return`<td><button type="button" data-tb="${bt.code}" data-tf="${z.code}" aria-pressed="${!!on}" class="${s==='◎'?'r-e':s==='×'?'r-x':''}" aria-label="${esc(T('mx.cellAria',{b:tLabel('back',bt.code),f:tLabel('front',z.code),s:T('sym.'+SYM_KEY[s]),n}))}">${s}${n?`<small>${T('mx.pairs',{n})}</small>`:''}</button></td>`}).join('')}</tr>`).join('')}</tbody>`;
 const d=$('tmxd');
 if(!Store.players().length){d.innerHTML=`<p class="empty">${T('aisho.noMembers')}</p>`;return}
 if(pb&&pf){
  let warn='';
  if(pb.id===pf.id)warn=T('aisho.same');
  else if(!pbc&&!pfc)warn=T('aisho.noType2',{b:pb.name,f:pf.name});
  else if(!pbc)warn=T('aisho.noTypeB',{name:pb.name});
  else if(!pfc)warn=T('aisho.noTypeF',{name:pf.name});
  if(warn){d.innerHTML=`<div class="res"><p style="margin:0">${esc(warn)}</p></div>`;return}
 }
 if(!tsel){d.innerHTML='';return}
 const[b,f]=tsel,s=sym(b,f),pt=pairTypeOf(b,f),pc=pt&&(CT().pairTypes||{})[pt.id],wk=weakKey(b,f),wt=wk&&(CT().weak||{})[wk];
 const picked=pb&&pf&&pbc===b&&pfc===f;
 const P=[];bm(b).forEach(x=>fm(f).forEach(y=>{if(x.id!==y.id)P.push(esc(T('aisho.pairName',{b:x.name,f:y.name})))}));
 d.innerHTML=`<div class="res"><div class="top"><h2 style="font-size:22px">${picked?esc(T('aisho.pairTitle',{b:pb.name,f:pf.name})):T('aisho.typeTitle',{b:tLabel('back',b),f:tLabel('front',f)})}</h2><span class="sym">${s}</span></div><p class="catch">${picked?T('aisho.typeTitle',{b:tLabel('back',b),f:tLabel('front',f)})+T('list.dot'):''}${T('aisho.sym',{s:T('sym.'+SYM_KEY[s])})}</p>
 ${picked?'':`<div class="box"><h4>${T('aisho.cellPairs')}</h4>${P.length?`<ul>${li(P)}</ul>`:`<p class="empty" style="margin:0">${T('aisho.cellNone')}</p>`}</div>`}
 <div class="note"><b>${T('pair.source')}</b>${(CT().source||{})[sourceKey(b,f)]||''}</div>
 ${pc?`<div class="note"><b>${T('aisho.seen')}</b>${T('aisho.seenText',{name:pc.name,key:pc.key})}</div>`:''}
 ${wt?`<div class="note"><b>${T('aisho.weak')}</b>${wt}</div>`:''}
 ${picked&&P.length>1?`<p class="alt">${T('aisho.same2',{list:P.join(T('list.sep'))})}</p>`:''}</div>`;
}
$('tmx').addEventListener('click',e=>{const b=e.target.closest('button[data-tb]');if(!b)return;const k=[b.dataset.tb,b.dataset.tf];tp.b=tp.f='';tsel=tsel&&tsel[0]===k[0]&&tsel[1]===k[1]?null:k;renderAisho();$('tmxd').scrollIntoView({behavior:'smooth',block:'nearest'})});
['tp-b','tp-f'].forEach(id=>$(id).addEventListener('change',e=>{tp[id==='tp-b'?'b':'f']=e.target.value;tsel=null;renderAisho()}));

/* ================= メンバー ================= */
function fillMemberTypeSel(){
 const b=$('mem-b').value,f=$('mem-f').value;   // 言語を変えても、選んでいたタイプを残す
 $('mem-b').innerHTML=`<option value="">${T('type.none')}</option>`+BACK_TYPES.map(t=>`<option value="${t.code}">${tLabel('back',t.code)}</option>`).join('');
 $('mem-f').innerHTML=`<option value="">${T('type.none')}</option>`+FRONT_TYPES.map(t=>`<option value="${t.code}">${tLabel('front',t.code)}</option>`).join('');
 $('mem-b').value=b;$('mem-f').value=f;
}
// ポジションに合わないタイプの欄は出さない（選んでも使われないため）
function syncTypeSel(){const p=$('mem-pos').value;for(const[id,no]of[['mem-b','front'],['mem-f','back']]){$(id).hidden=p===no;document.querySelector('label[for='+id+']').hidden=p===no}}
$('mem-pos').addEventListener('change',syncTypeSel);
// フォームの見出しとボタン（登録／編集）
let memOrig={b:'',f:''};   // フォームを開いたときのタイプ
function memHead(){const m=$('mem-id').value&&Store.player($('mem-id').value);$('mem-h').textContent=m?T('mem.h.edit',{name:m.name}):T('mem.h.add');$('mem-save').textContent=T(m?'mem.save.edit':'mem.save.add')}
function distHTML(title,pos){
 const types=TYPES[pos],M=memByPos(pos),max=Math.max(1,...types.map(t=>M.filter(m=>typeCodeOf(m,pos)===t.code).length));
 const un=M.filter(m=>!typeCodeOf(m,pos));
 return`<div class="box"><h4>${T(title,{n:M.length})}</h4>${types.map(t=>{const L=M.filter(m=>typeCodeOf(m,pos)===t.code);return`<div class="drow"><span>${tLabel(pos,t.code)}</span><span class="tr"><i style="width:${L.length/max*100}%"></i></span><b>${L.length}</b>${L.length?`<small>${L.map(m=>esc(m.name)).join(T('list.sep'))}</small>`:''}</div>`}).join('')}${un.length?`<div class="drow"><span style="color:var(--mute)">${T('type.none')}</span><span></span><b>${un.length}</b><small>${un.map(m=>esc(m.name)).join(T('list.sep'))}</small></div>`:''}</div>`;
}
// 1人分の診断の記録（新しい順）。顧問が1件ずつ「本人に見せない」を切りかえる
function histHTML(m){
 const H=Store.diagnosesOf(m.id);if(!H.length)return'';
 const cur={back:Store.latest(m.id,'back'),front:Store.latest(m.id,'front')};
 return`<details class="hist" data-hist="${esc(m.id)}"${openHist.has(m.id)?' open':''}><summary>${T('hist.title',{n:H.length})}</summary><ul>${H.map(d=>`<li><span class="meta">${esc(fmtTime(Date.parse(d.diagnosed_at)))} ${posName(d.position)} ${tLabel(d.position,d.type_code)}${d.method==='manual'||!Object.keys(d.answers||{}).length?T('hist.manual'):''}${cur[d.position]&&cur[d.position].id===d.id?T('hist.current'):''}${d.visible_to_player===false?` <span class="hid">${T('hist.hidden')}</span>`:''}</span><button class="del" type="button" data-vis="${esc(d.id)}">${T(d.visible_to_player===false?'hist.show':'hist.hide')}</button></li>`).join('')}</ul><p class="rosternote">${T('hist.note')}</p></details>`;
}
const openHist=new Set();
function renderMembers(){
 const M=Store.players();
 const nb=M.filter(m=>m.pos!=='front'&&!typeCodeOf(m,'back')).length,nf=M.filter(m=>m.pos!=='back'&&!typeCodeOf(m,'front')).length;
 $('memsum').innerHTML=`<div><b>${M.length}</b>${T('sum.people')}</div><div><b>${memByPos('back').length}</b>${T('opt.pos.back')}</div><div><b>${memByPos('front').length}</b>${T('opt.pos.front')}</div>${nb+nf?`<div><b>${nb+nf}</b>${T('type.none')}</div>`:''}`;
 $('dist').innerHTML=M.length?distHTML('dist.back','back')+distHTML('dist.front','front'):'';
 $('memlist').innerHTML=M.length?M.map(m=>{const b=typeCodeOf(m,'back'),f=typeCodeOf(m,'front');return`<div class="mcard"><div><h4>${esc(m.name)}</h4><div class="meta">${posName(m.pos||'back')}${m.source==='roster'?T('mem.fromRoster'):''}${m.memo?T('list.dot')+esc(m.memo):''}</div></div><div class="acts"><button class="del" type="button" data-edit="${esc(m.id)}">${T('common.edit')}</button><button class="del" type="button" data-mdel="${esc(m.id)}">${T('common.delete')}</button></div><div class="tags">${m.pos!=='front'?`<span class="chip${b?'':' no'}">${T('chip.back',{type:tLabel('back',b)})}</span>`:''}${m.pos!=='back'?`<span class="chip${f?'':' no'}">${T('chip.front',{type:tLabel('front',f)})}</span>`:''}</div><div class="tools" style="grid-column:1/-1;margin-top:4px">${m.pos!=='front'?`<button class="btn sm" type="button" data-diag="b|${esc(m.id)}">${T(b?'mem.diagB.again':'mem.diagB')}</button>`:''}${m.pos!=='back'?`<button class="btn sm" type="button" data-diag="z|${esc(m.id)}">${T(f?'mem.diagZ.again':'mem.diagZ')}</button>`:''}</div>${histHTML(m)}</div>`}).join(''):`<p class="empty">${T('mem.empty')}</p>`;
}
function resetMemForm(){$('mem-id').value='';$('memf').reset();memOrig={b:'',f:''};memHead();syncTypeSel();$('mem-cancel').hidden=true;$('mem-name').disabled=$('mem-pos').disabled=false;$('mem-ro').hidden=true}
// フォームで選んだタイプが、いまの診断と違えば「手入力の診断」を1件足す。未診断にしたら、その位置の診断を消す（記録は deleted_at で残る）
function setTypeByHand(m,pos,code){
 const cur=Store.latest(m.id,pos);
 if(code&&(!cur||cur.type_code!==code))Store.putDiag(newDiagnosis(m.id,pos,code,{},{},'manual'));
 if(!code)for(const d of Store.diagnosesOf(m.id,pos))Store.putDiag({...d,deleted_at:Date.now()});
}
$('memf').addEventListener('submit',e=>{
 e.preventDefault();const id=$('mem-id').value,old=id&&Store.player(id);
 const name=old&&old.source==='roster'?old.name:$('mem-name').value.trim();if(!name){flash($('memmsg'),T('mem.needName'),true);return}
 const pos=old&&old.source==='roster'&&old.pos?old.pos:$('mem-pos').value;
 const p={...(old||{id:newId(),kind:'own',source:'local',status:'active',affiliation:'',grade:'',deleted_at:null}),name,pos,memo:$('mem-note').value.trim()};
 Store.putPlayer(p);
 // タイプは、このフォームで変えたときだけ記録する（開いている間に届いた新しい診断を、古い表示で上書きしない）
 if(pos!=='front'&&$('mem-b').value!==memOrig.b)setTypeByHand(p,'back',$('mem-b').value);
 if(pos!=='back'&&$('mem-f').value!==memOrig.f)setTypeByHand(p,'front',$('mem-f').value);
 flash($('memmsg'),T(old?'mem.updated':'mem.added',{name}));resetMemForm();
});
$('mem-cancel').addEventListener('click',()=>{resetMemForm();flash($('memmsg'),'')});
$('memlist').addEventListener('toggle',e=>{const d=e.target.closest('details[data-hist]');if(d){if(d.open)openHist.add(d.dataset.hist);else openHist.delete(d.dataset.hist)}},true);
$('memlist').addEventListener('click',e=>{
 const dg=e.target.closest('[data-diag]');if(dg){const[k,id]=dg.dataset.diag.split('|');startDiag(k,id);return}
 const vb=e.target.closest('[data-vis]');if(vb){const d=Object.values(DATA.diagnoses).find(x=>x.id===vb.dataset.vis);if(d)Store.putDiag({...d,visible_to_player:d.visible_to_player===false});return}
 const ed=e.target.closest('[data-edit]'),dl=e.target.closest('[data-mdel]');
 if(ed){const m=Store.player(ed.dataset.edit);if(!m)return;$('mem-id').value=m.id;$('mem-name').value=m.name||'';$('mem-pos').value=m.pos||'back';$('mem-b').value=typeCodeOf(m,'back');$('mem-f').value=typeCodeOf(m,'front');$('mem-note').value=m.memo||'';
  const ro=m.source==='roster';$('mem-name').disabled=ro;$('mem-pos').disabled=ro&&!!m.pos;$('mem-ro').hidden=!ro;
  memOrig={b:$('mem-b').value,f:$('mem-f').value};memHead();syncTypeSel();flash($('memmsg'),'');$('mem-cancel').hidden=false;$('mem-note').focus();return}
 if(dl){const m=Store.player(dl.dataset.mdel);if(!m)return;
  if(dl.dataset.sure!=='1'){dl.dataset.sure='1';dl.textContent=T('common.sure');setTimeout(()=>{if(dl.isConnected){dl.dataset.sure='';dl.textContent=T('common.delete')}},3000);return}
  Store.putPlayer({...m,deleted_at:Date.now()});flash($('memmsg'),T('mem.deleted',{name:m.name}))}
});

/* ================= 選手ノートの名簿（段階B） ================= */
// 名簿の選手は、名簿の選手IDをそのまま使う（二重に名簿を持たない）。名前・ポジションは名簿が正
let linkCand=[];
function importRoster(){
 const r=readRoster($('rst').value);
 if(!r.ok){flash($('rsmsg'),T('roster.bad'),true);return}
 let add=0,upd=0;
 for(const x of r.players){const cur=DATA.players[x.id];
  if(cur&&cur.deleted_at)continue;   // チームから外した選手は戻さない
  const p={...(cur||{kind:'own',memo:'',status:'active',deleted_at:null}),id:x.id,source:'roster',name:x.name,affiliation:x.affiliation,grade:x.grade,pos:x.pos||(cur&&cur.pos)||'back'};
  if(!cur){add++;Store.putPlayer(p)}else if(cur.name!==p.name||cur.pos!==p.pos||cur.affiliation!==p.affiliation||cur.grade!==p.grade||cur.source!=='roster'){upd++;Store.putPlayer(p)}}
 lsSet(LSK+'-roster',{imported_at:new Date().toISOString(),count:r.players.length});
 flash($('rsmsg'),T('roster.done',{add,upd,skip:r.skipped}));
 // 同じ名前の、このアプリで登録したメンバーがいれば、名簿の選手に結びつける候補にする
 const R=new Map(r.players.map(x=>[x.name,x]));
 linkCand=Store.players().filter(m=>m.source!=='roster'&&R.has(m.name)&&r.players.filter(x=>x.name===m.name).length===1).map(m=>[m.id,R.get(m.name).id]);
 renderLinks();
}
function renderLinks(){
 const L=linkCand.filter(([a,b])=>Store.player(a)&&Store.player(b));
 $('rslink').innerHTML=L.length?`<p>${T('roster.linkLead')}</p>`+L.map(([a,b])=>`<div class="tools" style="margin:4px 0"><span>${esc(T('roster.linkPair',{name:Store.player(a).name}))}</span><button class="btn sm" type="button" data-link="${esc(a)}|${esc(b)}">${T('roster.link')}</button></div>`).join(''):'';
}
// このアプリのメンバー（a）の診断を、名簿の選手（b）に付け替えて、a はチームから外す
function linkToRoster(a,b){
 const A=Store.player(a),B=Store.player(b);if(!A||!B)return;
 for(const d of Object.values(DATA.diagnoses))if(d.player_id===a)Store.putDiag({...d,player_id:b});
 if(!B.memo&&A.memo)Store.putPlayer({...B,memo:A.memo});
 Store.putPlayer({...A,deleted_at:Date.now(),merged_into:b});
 linkCand=linkCand.filter(x=>x[0]!==a);renderLinks();flash($('rsmsg'),T('roster.linked',{name:B.name}));
}
$('rsi').addEventListener('click',importRoster);
$('rslink').addEventListener('click',e=>{const b=e.target.closest('[data-link]');if(!b)return;const[a,c]=b.dataset.link.split('|');linkToRoster(a,c)});

/* ================= バックアップ ================= */
$('bkc').addEventListener('click',async()=>{const t=Store.backup();$('bkt').value=t;let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch(e){}
 flash($('bkmsg'),ok?T('bk.copied',{n:Store.players().length}):T('bk.manual'));$('bkt').select()});
$('bki').addEventListener('click',()=>{
 const n=Store.restore($('bkt').value);
 if(n===null){flash($('bkmsg'),T('bk.bad'),true);return}
 if(!who){bsel=readDraft('b');zsel=readDraft('z')}pair=readPair();
 rerenderDiag();flash($('bkmsg'),T('bk.done',{n}));
});

/* ================= 保存の状態 ================= */
Store.onStatus=(key,err)=>{document.querySelectorAll('[data-st]').forEach(e=>{e.textContent=T(key,{n:Store.queue.size});e.className='dbst '+(err?'warn':key==='st.shared'?'on':'')})};
let renderTimer;
Store.onChange=()=>{clearTimeout(renderTimer);renderTimer=setTimeout(renderData,30)};
function renderData(){
 const editing=document.activeElement&&$('memf').contains(document.activeElement);
 renderMembers();renderAisho();renderWho();if(who){renderBRes();renderZRes()}renderLinks();
 if(!editing&&$('mem-id').value&&!Store.player($('mem-id').value))resetMemForm();
}

/* ================= ルーティング ================= */
const V=[['koue','nav.koue','t'],['zenei','nav.zenei','t'],['pair','nav.pair','t'],['hayami','nav.hayami','t'],['guide','nav.guide','t'],['members','nav.members','m'],['tkoue','nav.koue','m'],['tzenei','nav.zenei','m'],['aisho','nav.aisho','m']];
const VIEW={tkoue:'koue',tzenei:'zenei'};
const OLD={shindan:'koue',memo:'koue',kyokumen:'koue',sagasu:'aisho',renshu:'members'};
function route(){
 let h=location.hash.slice(1);h=OLD[h]||h;
 if(h.startsWith('hy-'))h='hayami';
 if(!V.some(v=>v[0]===h))h='koue';
 const tk=h==='tkoue'?'b':h==='tzenei'?'z':'';
 if(tk){enterTeam(tk,pendingId);pendingId=undefined}else if(who)endDiag();
 const mode=V.find(v=>v[0]===h)[2];
 $('nav').innerHTML=V.filter(v=>v[2]===mode).map(v=>`<a href="#${v[0]}"${v[0]===h?' aria-current="page"':''}>${T(v[1])}</a>`).join('');
 $('m-taikai').setAttribute('aria-current',mode==='t');$('m-team').setAttribute('aria-current',mode==='m');
 const vid='v-'+(VIEW[h]||h);document.querySelectorAll('section.view').forEach(x=>x.classList.toggle('on',x.id===vid));
 if(h==='pair')renderPair();
 window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
// 言語を切りかえたとき
function onLang(){fillMemberTypeSel();memHead();renderRef();rerenderDiag();renderPair();renderMembers();renderAisho();Store.statusNow();route()}
