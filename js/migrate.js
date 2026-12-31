/* タイプ診断 — migrate.js（古い形式からの変換）
   版1（メンバーに b・f・bf・zf・note を持っていた形、タイプは内部の番号）→ 版2（schema.md 版5.3 の players・type_diagnoses の形）。
   何度実行しても同じ結果になる（ID は古い ID から決まった UUID を作る）。変換前のデータは store.js が端末に残す。
   ※ このファイルは古いデータを読むためのもの（tools/check-i18n.mjs の「日本語の直書き」チェックの対象外）。
   ※ classic script。index.html で決まった順に読みこみ、上の階層の名前を共有します。 */

// 版1の内部の番号 → type_code（schema.js の legacy から作る）
const LEGACY_TYPE={back:Object.fromEntries(BACK_TYPES.map(t=>[t.legacy,t.code])),front:Object.fromEntries(FRONT_TYPES.map(t=>[t.legacy,t.code]))};
// 番号でもコードでも、いまのコードにする（分からない値は null）
function toCode(position,v){
 if(v==null||v==='')return null;v=String(v);
 if(typeOf(position,v))return v;
 return LEGACY_TYPE[position][v]||null;
}
// 版1のポジション → schema.md の値
const LEGACY_POS={back:'back',front:'front',both:'all',all:'all'};

// 版1の前衛の入力：動き出しの「フェイントが多い」は別の項目へ、使わなくなった項目は外す
function migrateZsel(z){
 const y={...(z||{})};
 if(y.ugoki==='feint'){delete y.ugoki;y.feint='on'}
 delete y.mamori;delete y.nigate;
 return y;
}
// 版1の後衛の入力：球種の割合が1つの値だった頃の形
function migrateBsel(b){
 const y={...(b||{})};
 if(typeof y.kyu==='string')y.kyu={[y.kyu]:7};
 return y;
}

const playerIdOf=oldId=>isUUID(oldId)?oldId:detUUID(APP_ID+'｜'+oldId);
const diagIdOf=(oldId,position)=>detUUID(APP_ID+'-diag｜'+oldId+'｜'+position);

// 版1のメンバー1人 → {player, diagnoses:[…]}
function migrateMember(m){
 if(!m||typeof m!=='object'||!m.id)return null;
 if((m.sv||1)>=SCHEMA_V&&m.kind)return{player:m,diagnoses:[]};   // すでに版2
 const old=String(m.id),pid=playerIdOf(old),created=m.ts||m.upd||Date.now(),updated=m.upd||m.ts||created;
 const player={id:pid,sv:SCHEMA_V,kind:'own',name:String(m.name||''),affiliation:'',grade:'',pos:LEGACY_POS[m.pos]||'back',
  memo:m.note||'',source:'local',status:'active',created,updated,deleted_at:null};
 if(pid!==old)player.legacy_id=old;
 const diagnoses=[];
 const mk=(position,code,answers,scorer)=>{
  const has=answers&&Object.keys(answers).length;
  diagnoses.push({id:diagIdOf(old,position),sv:SCHEMA_V,player_id:pid,position,type_code:code,
   scores:has?scoresObj(scorer(answers)):{},answers:has?answers:{},answers_v:ANSWERS_V,method:'import',context:'team',visible_to_player:true,
   diagnosed_by:null,diagnosed_at:new Date(updated).toISOString(),created:updated,updated,deleted_at:null});
 };
 const b=toCode('back',m.b),f=toCode('front',m.f);
 if(b)mk('back',b,migrateBsel(m.bf),bScore);
 if(f)mk('front',f,migrateZsel(m.zf),zScore);
 return{player,diagnoses};
}

// 診断の仕方（method）と判定の項目の版（answers_v）が無い診断に入れる（v2.0.0 で保存したもの）。何度実行しても同じ結果
function normDiag(d){
 if(!d||typeof d!=='object')return d;
 if(d.method&&d.answers_v&&!('legacy' in d))return d;
 const y={...d};
 if(!y.method)y.method=y.legacy?'import':(Object.keys(y.answers||{}).length?'tap':'manual');
 delete y.legacy;
 if(!y.answers_v)y.answers_v=ANSWERS_V;
 return y;
}

// 大会の「ペア対策」で選んでいたタイプ（版1は内部の番号）
function migratePairSel(p){
 const y={...(p||{})};
 if(y.b)y.b=toCode('back',y.b)||'';
 if(y.f)y.f=toCode('front',y.f)||'';
 return y;
}
