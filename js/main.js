/* タイプ診断 — main.js（起動）
   端末から読む → 古い形式を変換 → 画面を描く → クラウドにつなぐ。
   ※ classic script。index.html で決まった順に読みこみ、上の階層の名前を共有します。 */
applyStatic();
Store.loadLocal();Store.migrateLocal();
// 変換したあとの入力途中の診断を読み直す
bsel=readDraft('b');zsel=readDraft('z');pair=readPair();
fillMemberTypeSel();syncTypeSel();renderRef();rerenderDiag();renderMembers();renderAisho();route();
Store.start();
$('lang').addEventListener('change',e=>setLang(e.target.value));
// Web で公開した版（PWA）だけ、オフライン用のキャッシュを使う。claude.ai の表示や、ほかの画面の枠の中では登録しない
if('serviceWorker' in navigator&&!window.claude&&window.self===window.top&&/^https?:$/.test(location.protocol))addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
