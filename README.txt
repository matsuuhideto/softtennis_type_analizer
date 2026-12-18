ソフトテニス タイプ診断（PWA版）

■ 中身
・大会で相手を分析：後衛診断／前衛診断／ペア対策／早見表／観察ガイド
・チーム内タイプ診断：メンバー／後衛診断／前衛診断／ペア相性

■ 公開のしかた
このフォルダの中身をそのまま HTTPS のWebサーバーに置きます。
例：GitHub Pages、Netlify（フォルダをドラッグ＆ドロップ）、Cloudflare Pages など。
※ ホーム画面への追加とオフライン動作は HTTPS でのみ有効です。

■ スマホへのインストール
iPhone：Safariで開く → 共有 → 「ホーム画面に追加」
Android：Chromeで開く → メニュー → 「アプリをインストール」

■ データの保存について（重要）
PWA版では、メンバーや診断結果はその端末のブラウザ内（localStorage）だけに保存されます。
チームで同じメンバー一覧を共有したい場合は、Claude上のArtifact版を使ってください。
ブラウザのデータを消去すると、保存内容も消えます。

■ 更新するとき
index.html を直したら、sw.js の CACHE='st-type-shindan-v1' の数字を上げてください（v2 など）。
端末側のキャッシュが新しい版に入れ替わります。

■ ファイル構成
index.html            アプリ本体
manifest.webmanifest  PWA設定
sw.js                 オフライン用キャッシュ
icon-*.png / apple-touch-icon.png  アイコン
