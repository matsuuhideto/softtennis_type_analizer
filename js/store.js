/* タイプ診断 — store.js（保存の窓口。選手ノートの store.js と同じ形）
   データの読み書きは、すべてここを通す。保存先は「端末（いつも）」＋「クラウド（使えるときだけ）」。
   クラウドは差しかえられる：claude.ai 上ではチームで共有する保存場所、公開版では将来 Supabase（いまは未接続）。
   電波がないときは「送信待ち」にためて、つながったら送る（端末を閉じても待ちは残る）。
   古い形式（版1）は読みこむときに版2へ変換し、変換前のデータは端末に残す（migrate.js）。
   ※ classic script。index.html で決まった順に読みこみ、上の階層の名前を共有します。 */

// 端末の保存場所。キー名は変えない（変えると今までのデータが読めなくなる）
const LSK='type-shindan-v2',LSQ=LSK+'-queue',LS_BEFORE=LSK+'-before',LS_BROKEN=LSK+'-broken';
const LEGACY_LS='stt-members';   // 版1のメンバー（読むだけ、消さない）
// 入力途中の診断（端末だけ。キー名は版1のまま、中身の値も版1と同じ英字）
const DRAFT_KEYS={b:'stb-sel-v1',z:'stz-sel-v1',pair:'stz-pair-v1'};
const COLS=['players','diagnoses'];
let DATA={players:{},diagnoses:{}};
const withTimeout=(p,ms)=>{let to;return Promise.race([p,new Promise(r=>to=setTimeout(()=>r(null),ms))]).finally(()=>clearTimeout(to))};
const lsGet=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
const clone=o=>JSON.parse(JSON.stringify(o));
// 外から来た1行を取りこめる形にする（決まった値だけ。分からない診断は null）
const ingest=(col,r)=>col==='players'?cleanPlayer(r):cleanDiag(normDiag(r));
// 診断の並び（新しい順）
const byNewest=(a,b)=>String(b.diagnosed_at).localeCompare(String(a.diagnosed_at))||(b.created||0)-(a.created||0);

/* ---- クラウドの保存先（アダプター） ----
   どのアダプターも同じ関数を持つ：
   init() → 使えれば true / list() → {players:[…], diagnoses:[…], complete:true|false} / put(表の名前, 行)
   listen(届いたら呼ぶ関数)（あれば） / legacy()（版1の保存場所。読むだけ） */

// claude.ai の保存場所（チームで共有）。players/<選手ID>・diagnoses/<診断ID>。版1は members/<ID>（読むだけ）
const TeamDb={
 async init(){if(!window.claude||!window.claude.use)return false;const d=await withTimeout(window.claude.use('db'),10000);if(!d)return false;this.d=d;return true},
 async list(){const out={complete:true};for(const c of COLS){const s=await this.d.collection(c).get();out[c]=s.docs.map(x=>({...x.data(),id:x.id}));if(s.metadata&&s.metadata.fromCache)out.complete=false}return out},
 async legacy(){const s=await this.d.collection('members').get();if(s.metadata&&s.metadata.fromCache)throw new Error('cache');return s.docs.map(x=>({...x.data(),id:x.id}))},
 async put(col,row){const{id,...body}=clone(row);await this.d.collection(col).doc(id).set(body)},
 listen(cb,onErr){for(const c of COLS)this.d.collection(c).onSnapshot(s=>cb(c,s.docs.map(x=>({...x.data(),id:x.id})),!(s.metadata&&s.metadata.fromCache)),onErr)}};

// Supabase（公開版で将来使う）。いまは未接続。
// つなぐときは SUPABASE に URL と「公開用キー（anon key）」とチームIDを入れ、ログイン（auth）を用意する。
// ※ service_role キーは絶対にここに書かない。表は schema.md 版5.3 の players・player_evals・type_diagnoses。
const SUPABASE=null; // 例：{url:'https://xxxx.supabase.co',anonKey:'…',teamId:'…'}
const SupabaseDb={
 async init(){if(window.claude||!SUPABASE||!this.token)return false;return true},   // token はログイン後に入れる
 h(){return{apikey:SUPABASE.anonKey,Authorization:'Bearer '+this.token,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'}},
 async list(){throw new Error('not implemented: read players(kind=own) + player_evals.memo + type_diagnoses(context=team)')},
 async legacy(){return[]},
 async post(t,rows){const x=await fetch(SUPABASE.url+'/rest/v1/'+t,{method:'POST',headers:this.h(),body:JSON.stringify(rows)});if(!x.ok)throw new Error(x.status)},
 async put(col,row){
  if(col==='players'){if(row.source==='roster')return;   // 名簿の選手は選手ノートが持つ（二重に書かない）
   const r=toRows(row,SUPABASE.teamId);await this.post('players',[r.player]);if(r.evals)await this.post('player_evals',[r.evals]);return}
  if(col==='diagnoses')await this.post('type_diagnoses',[toDiagRow(row,SUPABASE.teamId)])}};

const Store={mode:'loading',remote:null,queue:new Map(),busy:false,timer:null,onChange:null,onStatus:null,rev:0,ixRev:-1,ix:null,localErr:false,loaded:false,listening:false,
 // データが変わったら必ず呼ぶ（最新の診断の索引を作り直す合図）
 touch(){this.rev++},
 // 選手ごと・位置ごとの診断（新しい順）。描くたびに全件を探さないように、データが変わったときだけ作り直す
 index(){if(this.ixRev===this.rev)return this.ix;const ix=new Map();
  for(const d of Object.values(DATA.diagnoses)){if(!d||d.deleted_at)continue;let e=ix.get(d.player_id);if(!e){e={back:[],front:[]};ix.set(d.player_id,e)}if(e[d.position])e[d.position].push(d)}
  for(const e of ix.values()){e.back.sort(byNewest);e.front.sort(byNewest)}
  this.ix=ix;this.ixRev=this.rev;return ix},
 /* ---- 読む ---- */
 players(){return Object.values(DATA.players).filter(p=>p&&!p.deleted_at&&(p.kind||'own')==='own')},
 player(id){const p=DATA.players[id];return p&&!p.deleted_at?p:null},
 diagnosesOf(pid,position){const e=this.index().get(pid);if(!e)return[];return position?e[position].slice():[...e.back,...e.front].sort(byNewest)},
 latest(pid,position){const e=this.index().get(pid);return e&&e[position]&&e[position][0]||null},
 /* ---- 端末 ---- */
 loadLocal(){DATA={players:{},diagnoses:{}};
  // 読めないデータは、上書きする前に控えを残す
  let raw=null;try{raw=localStorage.getItem(LSK);if(raw)JSON.parse(raw)}catch(e){if(raw)try{localStorage.setItem(LS_BROKEN,raw)}catch(e2){}}
  this.pull();
  lsGet(LSQ,[]).forEach(e=>{if(Array.isArray(e)&&typeof e[0]==='string'&&e[0].split('|').length===2)this.queue.set(e[0],e[1])})},
 // 端末に保存してある内容から、この画面より新しいものを取りこむ（同じ端末の別の画面で直した分を消さない）
 pull(){const d=lsGet(LSK,null);let n=0;if(d&&typeof d==='object')for(const col of COLS)for(const[k,v]of Object.entries(d[col]||{})){const cur=DATA[col][k];if(cur&&!((v&&+v.updated||0)>(cur.updated||0)))continue;const r=ingest(col,v);if(r){DATA[col][k]=r;n++}}
  if(n)this.touch();return n},
 // 保存できない間は localErr を立て、statusNow() がエラーを出し続ける
 saveLocal(){this.pull();this.localErr=!lsSet(LSK,DATA);if(this.localErr)this.status('st.noLocal',true);return!this.localErr},
 saveQueue(){lsSet(LSQ,[...this.queue])},
 // 変換前のデータを残す（1件につき最初の1回だけ）
 keepBefore(group,key,obj){const b=lsGet(LS_BEFORE,{});b[group]=b[group]||{};if(!(key in b[group])){b[group][key]=clone(obj);lsSet(LS_BEFORE,b)}},
 // 版1→版2。まだ無いものだけ足す（何度実行しても同じ結果。あとで直したデータは上書きしない）。
 // クラウドへは、つないだときに「クラウドに無ければ送る」で送る（start の pending）
 addMigrated(list,from){let n=0;
  for(const m of list){const r=migrateMember(m);if(!r||!cleanPlayer(r.player))continue;r.player=cleanPlayer(r.player);r.diagnoses=r.diagnoses.map(cleanDiag).filter(Boolean);if(r.player.legacy_id||r.diagnoses.length)this.keepBefore(from,m.id,m);
   if(!DATA.players[r.player.id]){DATA.players[r.player.id]=r.player;n++}
   for(const d of r.diagnoses)if(!DATA.diagnoses[d.id])DATA.diagnoses[d.id]=d}
  this.touch();return n},
 migrateLocal(){
  const old=lsGet(LEGACY_LS,[]);if(Array.isArray(old)&&old.length)this.addMigrated(old,'stt-members');
  // 入力途中の診断（値は同じ英字。前衛の項目と、ペア対策のタイプの番号だけ直す）
  const z=lsGet(DRAFT_KEYS.z,null);if(z){const y=migrateZsel(z);if(JSON.stringify(y)!==JSON.stringify(z)){this.keepBefore('drafts',DRAFT_KEYS.z,z);lsSet(DRAFT_KEYS.z,y)}}
  const b=lsGet(DRAFT_KEYS.b,null);if(b){const y=migrateBsel(b);if(JSON.stringify(y)!==JSON.stringify(b)){this.keepBefore('drafts',DRAFT_KEYS.b,b);lsSet(DRAFT_KEYS.b,y)}}
  const p=lsGet(DRAFT_KEYS.pair,null);if(p){const y=migratePairSel(p);if(JSON.stringify(y)!==JSON.stringify(p)){this.keepBefore('drafts',DRAFT_KEYS.pair,p);lsSet(DRAFT_KEYS.pair,y)}}
  this.saveLocal()},
 /* ---- 書く（端末にすぐ、クラウドには送信待ちを経由して） ---- */
 put(col,row){row.updated=Date.now();row.sv=SCHEMA_V;if(!row.created)row.created=row.updated;DATA[col][row.id]=row;this.touch();const bad=this.localErr;this.saveLocal();this.enqueue(col,row.id);if(bad&&!this.localErr)this.statusNow();this.changed()},
 putPlayer(p){this.put('players',p)},
 putDiag(d){this.put('diagnoses',d)},
 enqueue(col,id){if(this.mode==='local')return;this.queue.set(col+'|'+id,'put');this.saveQueue();clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),600)},
 changed(){if(this.onChange)this.onChange()},
 status(key,err){if(this.onStatus)this.onStatus(key,err)},
 statusNow(){if(this.localErr&&(this.mode!=='cloud'||this.queue.size))return this.status('st.noLocal',true);if(this.mode==='loading')return this.status('st.loading');if(this.mode!=='cloud')return this.status(navigator.onLine===false?'st.offlineLocal':'st.local');
  const n=this.queue.size;if(n)this.status(navigator.onLine===false?'st.queueOffline':'st.queue');else this.status('st.shared')},
 // 送信待ちを順に送る。1件が断られても、ほかの分は送る
 async flush(){if(this.mode!=='cloud'||!this.remote){this.statusNow();return}if(this.busy||!this.loaded)return;this.busy=true;clearTimeout(this.timer);
  let refused=0,wait=0;
  try{for(const k of[...this.queue.keys()]){const[col,id]=k.split('|'),row=DATA[col]&&DATA[col][id];
    if(row){const at=row.updated;
     // 返事が来ないまま止まらないように、20秒で打ち切ってやり直す
     try{const ok=await withTimeout(this.remote.put(col,row).then(()=>true),20000);if(ok!==true)throw new Error('timeout')}
     catch(e){if(e&&e.code==='invalid_argument'){refused++;continue}throw e}
     const now=DATA[col][id];if(now!==row||now.updated!==at){wait=600;continue}}   // 送っている間に直された：もう一度送る
    this.queue.delete(k);this.saveQueue()}
   if(!wait&&this.queue.size>refused)wait=600}   // 送っている間に増えた分
  catch(e){wait=navigator.onLine===false?30000:3000}
  this.busy=false;if(wait)this.timer=setTimeout(()=>this.flush(),wait);
  if(refused)this.status('st.readOnly',true);else this.statusNow()},
 // クラウドから届いた行を端末に取りこむ（新しい方を残す。届いた方が新しければ、古い送信待ちは取り消す）
 merge(col,list){for(const r0 of list){const r=ingest(col,r0);if(!r)continue;const cur=DATA[col][r.id];
  if(!cur||(r.updated||0)>(cur.updated||0)){DATA[col][r.id]=r;this.queue.delete(col+'|'+r.id)}}this.touch()},
 // バックアップの1行を取りこむか：無い・こちらが古い・こちらで消した（名簿に結びつけて外したものは戻さない）
 fromBackup(col,r){const cur=DATA[col][r.id],back=cur&&cur.deleted_at&&!r.deleted_at&&!cur.merged_into;
  if(cur&&!back&&(r.updated||0)<=(cur.updated||0))return false;
  DATA[col][r.id]=back?{...r,updated:Date.now()}:r;this.enqueue(col,r.id);return true},
 /* ---- バックアップ ---- */
 backup(){const local={};Object.values(DRAFT_KEYS).forEach(k=>local[k]=lsGet(k,null));
  return JSON.stringify({app:APP_ID,kind:'backup',v:SCHEMA_V,exported_at:new Date().toISOString(),players:Object.values(DATA.players),diagnoses:Object.values(DATA.diagnoses),local},null,1)},
 // 版1（段階0で書き出した形）と版2の両方を読む。返り値：取りこんだ人数、または null（読めない）
 restore(text){let d;try{d=JSON.parse(text)}catch(e){return null}
  if(!d||d.app!==APP_ID||d.kind!=='backup')return null;
  let n=0;
  if((d.v||1)<2){
   // 版1：members（共有の保存場所）と、端末の stt-members
   const list=[...(Array.isArray(d.members)?d.members:[]),...(d.local&&Array.isArray(d.local['stt-members'])?d.local['stt-members']:[])];
   for(const m of list){const r=migrateMember(m);if(!r||!cleanPlayer(r.player))continue;r.player=cleanPlayer(r.player);r.diagnoses=r.diagnoses.map(cleanDiag).filter(Boolean);if(this.fromBackup('players',r.player))n++;for(const x of r.diagnoses)this.fromBackup('diagnoses',x)}
  }else{
   for(const col of COLS)for(const r0 of(Array.isArray(d[col])?d[col]:[])){const r=ingest(col,r0);if(r&&this.fromBackup(col,r)&&col==='players')n++}
  }
  const L=d.local||{};
  if(L[DRAFT_KEYS.b]&&!Object.keys(lsGet(DRAFT_KEYS.b,{})).length)lsSet(DRAFT_KEYS.b,cleanAnswers('back',migrateBsel(L[DRAFT_KEYS.b])));
  if(L[DRAFT_KEYS.z]&&!Object.keys(lsGet(DRAFT_KEYS.z,{})).length)lsSet(DRAFT_KEYS.z,cleanAnswers('front',migrateZsel(L[DRAFT_KEYS.z])));
  if(L[DRAFT_KEYS.pair]&&!Object.keys(lsGet(DRAFT_KEYS.pair,{})).length)lsSet(DRAFT_KEYS.pair,migratePairSel(L[DRAFT_KEYS.pair]));
  this.touch();this.saveLocal();this.changed();return n},
 /* ---- 起動 ---- */
 async start(){
  this.statusNow();
  try{for(const a of[TeamDb,SupabaseDb])if(await a.init()){this.remote=a;break}}catch(e){}
  if(!this.remote){this.mode='local';this.saveLocal();this.statusNow();this.changed();return}
  this.mode='cloud';await this.sync()},
 // クラウドの一覧を読んで、端末と新しい方どうしでそろえる。読めなければ30秒後にやり直す（その間の編集は端末と送信待ちに残る）
 async sync(){clearTimeout(this.timer);this.loaded=false;
  const later=()=>{clearTimeout(this.timer);this.timer=setTimeout(()=>this.sync(),30000)};
  const tm=setTimeout(()=>{if(!this.loaded)this.status('st.slow',true)},10000);this.status('st.loading');
  try{const got=await withTimeout(this.remote.list(),20000);if(!got)throw new Error('timeout');clearTimeout(tm);
   const rem={};for(const col of COLS){rem[col]=new Map(got[col].map(x=>[x.id,+x.updated||0]));this.merge(col,got[col])}
   // 版1の共有の保存場所（members）から、まだ移していないメンバーをコピー（元のデータは消さない）
   try{const old=await withTimeout(this.remote.legacy(),20000);for(const m of old||[]){const r=migrateMember(m);if(!r||rem.players.has(r.player.id)||!cleanPlayer(r.player))continue;r.player=cleanPlayer(r.player);r.diagnoses=r.diagnoses.map(cleanDiag).filter(Boolean);
     if(!DATA.players[r.player.id]){DATA.players[r.player.id]=r.player;this.keepBefore('members',m.id,m)}
     for(const x of r.diagnoses)if(!DATA.diagnoses[x.id])DATA.diagnoses[x.id]=x}}catch(e){}
   // 端末だけにあるもの・端末の方が新しいもの（つながらなかった間の編集）を送る。クラウドを最後まで読めたときだけ
   if(got.complete)for(const col of COLS)for(const[id,r]of Object.entries(DATA[col]))if(!rem[col].has(id)||(r.updated||0)>rem[col].get(id))this.queue.set(col+'|'+id,'put');
   this.touch();this.saveLocal();this.saveQueue();this.loaded=true;
   if(this.remote.listen&&!this.listening){this.listening=true;this.remote.listen((col,list,fresh)=>{this.merge(col,list);this.saveLocal();this.saveQueue();this.changed();if(fresh&&this.loaded&&!this.queue.size)this.statusNow()},()=>{this.listening=false;this.status('st.loadErr',true);later()})}
   this.changed();await this.flush();if(!got.complete)later()}
  catch(e){clearTimeout(tm);this.status('st.later',true);this.changed();later()}}
};
// 同じ端末の別の画面（タブ）で直したとき、こちらにも反映する
addEventListener('storage',e=>{if(e.key===LSK&&Store.pull())Store.changed()});
addEventListener('online',()=>{Store.statusNow();Store.flush()});addEventListener('offline',()=>Store.statusNow());
