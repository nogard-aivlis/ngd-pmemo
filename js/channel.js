// 配信先：本番 'prod' ／ テスト用 'beta'（v64〜。ユーザー指定）
// テスト用アプリ「P-Memo β」（…github.io/ngd-pmemo-beta/）は tools/publish-beta.sh がこの値を 'beta' に書き換えて配信する
// 本番とテスト用は同じドメイン（github.io）の上にあるので、端末に保存する場所・名前を分ける（テスト用は本番のデータに書き込まない）
export const CHANNEL = 'prod';
export const IS_BETA = CHANNEL === 'beta';
// テスト用に配信した日時（tools/publish-beta.sh が書き込む。同じバージョンで何度も配信するので、どの配信かを見分ける）
export const BUILD = '';

// IndexedDB の名前（本番の名前は変えない）
export const PROD_DB_NAME = 'poker-memo';
export const DB_NAME = IS_BETA ? 'poker-memo-beta' : PROD_DB_NAME;

/** localStorage のキー（テスト用は頭に beta: を付ける） */
export const lsKey = (k) => (IS_BETA ? `beta:${k}` : k);
