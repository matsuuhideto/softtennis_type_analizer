/* タイプ診断 — schema.js（データの形と、判定のしかた）
   ・type_code（タイプの英字のコード。決めたら変えない）と、画面の記号（後衛 A〜F・前衛 ①〜⑥）
   ・判定の項目と点数の付け方（版1の画面と同じ計算）
   ・相性表とペアの型
   ・schema.md 版5.3 の表（players・player_evals・type_diagnoses）の行への変換（toRows）
   ※ classic script。index.html で決まった順に読みこみ、上の階層の名前を共有します。 */

const SCHEMA_V=2;          // このアプリのデータ形式の版（版1＝メンバーに b・f・bf・zf を持っていた形）
const ANSWERS_V=2;         // 判定の項目の版（answers のキーと値）。版1＝前衛に mamori・nigate、動き出しに feint があった形
const METHODS=['tap','manual','import'];   // 診断の仕方：特徴をタップ／タイプを直接選んだ／前の版から移した
const APP_ID='type-shindan';

/* ---- タイプ（並びは画面の並び。mark は画面の記号、legacy は版1の内部の番号） ---- */
const BACK_TYPES=[
 {code:'fast_shoot',mark:'A',legacy:'A'},
 {code:'high_power',mark:'B',legacy:'B'},
 {code:'low_power', mark:'C',legacy:'H'},
 {code:'midlob',    mark:'D',legacy:'C'},
 {code:'lob_rally', mark:'E',legacy:'D'},
 {code:'cut',       mark:'F',legacy:'G'}];
const FRONT_TYPES=[
 {code:'poach_forward', mark:'①',legacy:'1'},
 {code:'all_attack',    mark:'②',legacy:'2'},
 {code:'smash',         mark:'③',legacy:'3'},
 {code:'net_hug',       mark:'④',legacy:'4'},
 {code:'defense_follow',mark:'⑤',legacy:'5'},
 {code:'read_lure',     mark:'⑥',legacy:'6'}];
const TYPES={back:BACK_TYPES,front:FRONT_TYPES};
const typeOf=(pos,code)=>(TYPES[pos]||[]).find(t=>t.code===code);

/* ---- 判定の項目（値は英字。表示名は content の factors） ---- */
// 後衛：kyu は割合（スライダー）。重み kyu=2、ほか 1
const BF=[{"id": "daten", "opts": ["low", "mid", "high"]}, {"id": "kyu", "opts": ["shoot", "mid", "lob", "cut"], "ratio": true}, {"id": "deep", "opts": ["rising", "back"]}, {"id": "mawari", "opts": ["round", "bh"]}, {"id": "course", "opts": ["saki", "gyaku"]}, {"id": "fore", "opts": ["tate", "yoko"]}, {"id": "q", "opts": ["drive", "flat", "slice"]}];
const BORD={daten:['low','mid','high'],q:['drive','flat','slice']};
const BW={kyu:2};
const KY=['shoot','mid','lob','cut'];
// 前衛：w は重み（0 は判定に使わない）
const ZF=[{"id": "kyori", "opts": ["near", "mid", "far"], "w": 2}, {"id": "poach", "opts": ["high", "mid", "low"], "w": 2}, {"id": "smash", "opts": ["high", "mid", "low"], "w": 2}, {"id": "ugoki", "opts": ["early", "just", "late"], "w": 2}, {"id": "feint", "opts": ["on", "off"], "w": 1}, {"id": "follow", "opts": ["high", "low"], "w": 1}];
const ZORD={kyori:['near','mid','far'],poach:['high','mid','low'],smash:['high','mid','low'],ugoki:['early','just','late']};
// タイプごとの典型的な特徴（点数の基準）
const SIG={"back": {"fast_shoot": {"daten": "low", "kyu": {"shoot": 70, "mid": 20, "lob": 5, "cut": 5}, "deep": "rising", "fore": "yoko", "course": "saki", "q": "flat"}, "high_power": {"daten": "high", "kyu": {"shoot": 65, "mid": 25, "lob": 5, "cut": 5}, "deep": "back", "fore": "yoko", "mawari": "round", "course": "saki", "q": "drive"}, "low_power": {"daten": "low", "kyu": {"shoot": 65, "mid": 25, "lob": 5, "cut": 5}, "deep": "back", "fore": "tate", "mawari": "bh", "course": "gyaku", "q": "flat"}, "midlob": {"kyu": {"shoot": 25, "mid": 60, "lob": 10, "cut": 5}, "fore": "tate", "course": "gyaku", "mawari": "round", "daten": "mid", "q": "drive"}, "lob_rally": {"kyu": {"shoot": 10, "mid": 25, "lob": 55, "cut": 10}, "deep": "back", "mawari": "bh", "course": "gyaku", "daten": "low"}, "cut": {"kyu": {"shoot": 25, "mid": 20, "lob": 10, "cut": 45}, "daten": "low", "mawari": "bh", "course": "gyaku", "fore": "yoko", "q": "slice"}}, "front": {"poach_forward": {"kyori": "near", "poach": "high", "smash": ["low", "mid"], "ugoki": "early", "follow": "low"}, "all_attack": {"kyori": "mid", "poach": "high", "smash": "high", "ugoki": ["early", "just"], "feint": "off"}, "smash": {"kyori": "far", "poach": ["low", "mid"], "smash": "high", "ugoki": "just"}, "net_hug": {"kyori": "near", "poach": ["low", "mid"], "smash": "low", "ugoki": ["late", "just"]}, "defense_follow": {"kyori": ["mid", "far"], "poach": "low", "smash": "mid", "ugoki": "late", "feint": "off", "follow": "high"}, "read_lure": {"kyori": "mid", "poach": ["mid", "high"], "smash": "mid", "ugoki": "just", "feint": "on"}}};

const norm=o=>{const s=KY.reduce((a,k)=>a+(+o[k]||0),0);const r={};KY.forEach(k=>r[k]=s?(+o[k]||0)/s*100:0);return r};
const kyuSum=o=>o?KY.reduce((a,k)=>a+(+o[k]||0),0):0;
// 後衛の当てはまり度（タイプごと 0〜100）。選んでいない項目は数えない、基準のない項目は 0.4、隣の段階は 0.5
function bScore(sel){
 const keys=Object.keys(sel||{}).filter(k=>BF.some(f=>f.id===k));let tot=0;keys.forEach(k=>tot+=(BW[k]||1));
 return BACK_TYPES.map(t=>{const sg=SIG.back[t.code];let s=0;keys.forEach(k=>{const w=BW[k]||1,sv=sg[k];if(sv===undefined)s+=w*.4;else if(k==='kyu'){const a=norm(sel.kyu),b=norm(sv);s+=w*(1-KY.reduce((d,x)=>d+Math.abs(a[x]-b[x]),0)/200)}else{const vs=[].concat(sv);if(vs.includes(sel[k]))s+=w;else if(BORD[k]){const i=BORD[k].indexOf(sel[k]);if(vs.some(v=>Math.abs(BORD[k].indexOf(v)-i)===1))s+=w*.5}}});return{code:t.code,p:tot?Math.round(s/tot*100):0}}).sort((a,b)=>b.p-a.p);
}
const ZW=k=>(ZF.find(x=>x.id===k)||{}).w||0;
function zScore(sel){
 const keys=Object.keys(sel||{}).filter(k=>ZW(k)>0);let tot=0;keys.forEach(k=>tot+=ZW(k));
 return FRONT_TYPES.map(t=>{const sg=SIG.front[t.code];let s=0;keys.forEach(k=>{const w=ZW(k),sv=sg[k];if(sv===undefined){s+=w*.4;return}const vs=[].concat(sv);if(vs.includes(sel[k]))s+=w;else if(ZORD[k]){const i=ZORD[k].indexOf(sel[k]);if(i>=0&&vs.some(v=>{const j=ZORD[k].indexOf(v);return j>=0&&Math.abs(j-i)===1}))s+=w*.5}});return{code:t.code,p:tot?Math.round(s/tot*100):0}}).sort((a,b)=>b.p-a.p);
}
const zMainCount=sel=>Object.keys(sel||{}).filter(k=>ZW(k)>0).length;
// type_diagnoses.scores に入れる形 {type_code: 当てはまり度}
const scoresObj=list=>Object.fromEntries(list.map(x=>[x.code,x.p]));

/* ---- ペアの相性（表は全アプリ共通の shared/compat.js。ここは画面のコードが使う名前に合わせる薄い窓口） ---- */
const SYM_KEY={'◎':'best','○':'good','△':'weak','×':'bad'};
const sym=(b,f)=>COMPAT.symbol(b,f);
// 手強いペアの型（中身は content の pairTypes）
const PAIR_TYPES=COMPAT.PAIR_STYLES.map(p=>({id:p.id,b:p.back,f:p.front}));
const pairTypeOf=(b,f)=>{const id=COMPAT.pairStyle(b,f);return id?PAIR_TYPES.find(p=>p.id===id):undefined};
const weakKey=(b,f)=>COMPAT.weakness(b,f);     // 弱点（content の weak のキー）
const sourceKey=(b,f)=>COMPAT.source(b,f);     // 得点源（content の source のキー）

/* ---- 決まった値（schema.md 12章） ---- */
const O={pos:['back','front','all'],position:['back','front'],context:['match','team','self'],kind:['own','rival']};

/* ---- 外から来たデータ（共有の保存場所・バックアップ・名簿）を、決まった値だけにする ----
   画面は値をそのまま HTML に入れる箇所があるため、ここで決まった値以外を落とす（よその人が書いた値も信用しない） */
function cleanAnswers(position,a){
 const F=position==='back'?BF:ZF,out={};if(!a||typeof a!=='object')return out;
 for(const f of F){const v=a[f.id];if(v==null)continue;
  if(f.ratio){if(typeof v!=='object')continue;const o={};for(const k of KY){const n=Math.round(+v[k]);if(n>=0&&n<=10)o[k]=n}if(kyuSum(o)>0)out.kyu=o}
  else if(f.opts.includes(v))out[f.id]=v}
 return out;
}
function cleanPlayer(p){
 if(!p||typeof p!=='object'||typeof p.id!=='string'||!p.id)return null;
 const y={...p,name:String(p.name??''),memo:String(p.memo??'')};
 if(!O.pos.includes(y.pos))y.pos='back';
 if(y.kind&&!O.kind.includes(y.kind))y.kind='own';
 y.updated=+y.updated||0;
 return y;
}
// 位置やタイプが分からない診断は取りこまない（null）
function cleanDiag(d){
 if(!d||typeof d!=='object'||typeof d.id!=='string'||!d.id)return null;
 if(!O.position.includes(d.position)||!typeOf(d.position,d.type_code)||typeof d.player_id!=='string')return null;
 const y={...d,answers:cleanAnswers(d.position,d.answers)};
 if(!y.scores||typeof y.scores!=='object')y.scores={};
 y.updated=+y.updated||0;
 if(typeof y.diagnosed_at!=='string'||isNaN(Date.parse(y.diagnosed_at)))y.diagnosed_at=new Date(+y.created||0).toISOString();
 return y;
}

/* ---- 表の行への変換（Supabase に送るとき。schema.md 版5.3 の 4-1） ----
   選手 → players（名簿に出る項目だけ）＋ player_evals（memo だけ）
   診断 → type_diagnoses */
const iso=ms=>ms?new Date(ms).toISOString():null;
function toRows(p,teamId){
 const player={id:p.id,team_id:teamId,kind:p.kind||'own',name:p.name||'',affiliation:p.affiliation||null,grade:p.grade||null,pos:p.pos||null,status:p.status||'active',legacy_id:p.legacy_id||null,updated_at:iso(p.updated),deleted_at:iso(p.deleted_at)};
 const evals=p.memo?{player_id:p.id,team_id:teamId,memo:p.memo}:null;
 return{player,evals};
}
function toDiagRow(d,teamId){
 return{id:d.id,team_id:teamId,player_id:d.player_id,position:d.position,type_code:d.type_code,scores:d.scores||{},answers:d.answers||{},
  context:d.context||'team',visible_to_player:d.visible_to_player!==false,method:d.method||null,answers_v:d.answers_v||ANSWERS_V,diagnosed_at:d.diagnosed_at,deleted_at:iso(d.deleted_at)};   // diagnosed_by はデータベースが入れる
}

/* ---- 選手ノートの「スコアノート用の名簿」（docs/data-mapping.md 6章）を読む ---- */
// 返り値：{ok:true, players:[自チームの選手…], skipped:数} または {ok:false}
function readRoster(json){
 let d;try{d=typeof json==='string'?JSON.parse(json):json}catch(e){return{ok:false}}
 if(!d||d.app!=='player-note'||d.kind!=='roster'||!Array.isArray(d.players))return{ok:false};
 const out=[];let skipped=0;
 for(const r of d.players){
  if(!r||!isUUID(r.id)||!r.name){skipped++;continue}
  if(r.kind!=='own'){skipped++;continue}   // 相手（rival）と未分類（空）は出さない
  out.push({id:r.id,name:String(r.name),affiliation:r.team||'',grade:r.grade||'',pos:O.pos.includes(r.pos)?r.pos:null,hand:r.hand||null});
 }
 return{ok:true,players:out,skipped};
}
