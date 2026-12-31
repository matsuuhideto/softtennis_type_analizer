/* タイプ診断 — core.js（共通の小さな道具と、翻訳のしくみ。選手ノートの core.js と同じ形）
   日付・文字のエスケープ・ID（UUID）、そして画面の文言を i18n.js の辞書から取る T()。画面の組み立てはしない。
   ※ classic script。index.html で決まった順に読みこみ、上の階層の名前を共有します。 */
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};

/* ---- ID（Supabase などのデータベースに移せる形。スコアノートと同じ） ---- */
// 新しい選手・ログに使う、ランダムなUUID
function newId(){try{if(crypto&&crypto.randomUUID)return crypto.randomUUID()}catch(e){}const r=()=>Math.floor(Math.random()*0x10000).toString(16).padStart(4,'0');return r()+r()+'-'+r()+'-4'+r().slice(1)+'-'+((8+Math.floor(Math.random()*4)).toString(16))+r().slice(1)+'-'+r()+r()+r()}
// 文字から、いつも同じUUIDを作る（古いIDの変換に使う。どの端末で変換しても同じ結果）
function detUUID(str){let h1=1779033703,h2=3144134277,h3=1013904242,h4=2773480762;for(let i=0;i<str.length;i++){const k=str.charCodeAt(i);h1=h2^Math.imul(h1^k,597399067);h2=h3^Math.imul(h2^k,2869860233);h3=h4^Math.imul(h3^k,951274213);h4=h1^Math.imul(h4^k,2716044179)}
 h1=Math.imul(h3^(h1>>>18),597399067);h2=Math.imul(h4^(h2>>>22),2869860233);h3=Math.imul(h1^(h3>>>17),951274213);h4=Math.imul(h2^(h4>>>19),2716044179);
 const x=[h1^h2^h3^h4,h2^h1,h3^h1,h4^h1].map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');return x.slice(0,8)+'-'+x.slice(8,12)+'-8'+x.slice(13,16)+'-'+((parseInt(x[16],16)&3)|8).toString(16)+x.slice(17,20)+'-'+x.slice(20,32)}
const isUUID=s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(s||''));
// claude.ai 上で動いているか（アプリ版）。false なら自分で公開した版。
const IS_ART=typeof window!=='undefined'&&!!window.claude;

/* ---- 多言語化：画面の文言はすべて i18n.js の辞書から取る（文言をコードに直接書かない） ---- */
const LANG_KEY='type-shindan-lang';
const DICT=window.I18N||{languages:{ja:'JA'},fallback:'ja',ja:{}};   // 辞書が読めないときの最低限
// 選んだ言語。選んでいなければ、端末の言語に関係なく日本語（辞書の fallback）
function pickLang(){
 try{const s=localStorage.getItem(LANG_KEY);if(s&&DICT[s]&&DICT.languages[s])return s}catch(e){}
 return DICT[DICT.fallback]?DICT.fallback:'ja'}
let LANG=pickLang();const i18nWarned={};
// T('キー',{名前:値}) … 辞書の文言の {名前} に値を差し込んで返す。無いキーは日本語→キー名の順で代わりに出す
function T(key,vars){
 let s=DICT[LANG]&&DICT[LANG][key];
 if(s==null){if(!i18nWarned[key]){i18nWarned[key]=1;console.warn('[i18n] missing:',LANG,key)}s=DICT.ja&&DICT.ja[key];if(s==null)s=key}
 return vars?s.replace(/\{(\w+)\}/g,(m,k)=>vars[k]!=null?String(vars[k]):m):s}
// 選択肢の表示名
const OPT=(g,v)=>T('opt.'+g+'.'+v);
// 日時の表示（端末の時刻で）
const fmtTime=ms=>{const d=new Date(ms);return isNaN(d)?'':d.getFullYear()+'/'+pad(d.getMonth()+1)+'/'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
// HTML の data-i18n（文字）・data-i18n-html（タグ入り）・data-i18n-aria（読み上げ）・data-i18n-ph（入力欄の例）を反映
function applyStatic(){
 document.documentElement.lang=LANG;document.title=T('app.title');
 for(const el of document.querySelectorAll('[data-i18n]'))el.textContent=T(el.dataset.i18n);
 for(const el of document.querySelectorAll('[data-i18n-html]'))el.innerHTML=T(el.dataset.i18nHtml);   // 辞書は自前のファイルなので信頼できる
 for(const el of document.querySelectorAll('[data-i18n-aria]'))el.setAttribute('aria-label',T(el.dataset.i18nAria));
 for(const el of document.querySelectorAll('[data-i18n-ph]'))el.setAttribute('placeholder',T(el.dataset.i18nPh));
 const ls=$('lang');if(ls){ls.innerHTML=Object.keys(DICT.languages).filter(k=>DICT[k]).map(k=>`<option value="${k}" lang="${k}"${k===LANG?' selected':''}>${esc(DICT.languages[k])}</option>`).join('')}}
// 診断の中身（content/<言語>.js）。まだ訳していない言語は日本語の中身を使う
function CT(){const C=window.CONTENT||{};return C[LANG]||C.ja||{}}
function setLang(l){if(!DICT[l])return;LANG=l;try{localStorage.setItem(LANG_KEY,l)}catch(e){}applyStatic();if(typeof onLang==='function')onLang()}
