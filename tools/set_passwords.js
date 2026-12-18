#!/usr/bin/env node
/* 비밀번호 설정 도구 — 터미널에서 직접 입력한 비밀번호로 검증값(해시)만 계산해 코드에 넣는다.
 * 비밀번호 자체는 어디에도 저장하지 않는다 (화면에도 보이지 않는다).
 *   node tools/set_passwords.js          두 비밀번호 모두 설정
 *   node tools/set_passwords.js admin    관리자 비밀번호만
 *   node tools/set_passwords.js wk       대진표 비밀번호만
 * 바뀌는 곳: app.js (ADMIN_HASH, WK_PW_HASH), admin.html (ADMIN_HASH), tools/gas-proxy/Code.gs (WK_KEY_SHA).
 * 대진표 비밀번호를 바꾸면 Code.gs 를 Apps Script 에 다시 붙여넣고 새 버전으로 배포해야 한다. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const ADMIN_SALT = 'amtc-v1', WK_VERIFY_SALT = 'amtc-wk-verify', WK_KEY_SALT = 'amtc-wk-key';
const pb = (pw, salt) => crypto.pbkdf2Sync(pw, salt, 120000, 32, 'sha256').toString('hex');
function ask(label) {
  return new Promise((res, rej) => {
    const inp = process.stdin; if (!inp.isTTY) return rej(new Error('터미널에서 직접 실행해 주세요 (비밀번호를 숨겨서 입력받습니다).'));
    process.stdout.write(label); inp.setRawMode(true); inp.resume(); inp.setEncoding('utf8'); let s = '';
    const on = (ch) => { if (ch[0] === '\u001b') return; for (const c of ch) { if (c === '\r' || c === '\n') { inp.setRawMode(false); inp.pause(); inp.removeListener('data', on); process.stdout.write('\n'); return res(s); } if (c === '\u0003') { inp.setRawMode(false); process.stdout.write('\n'); process.exit(1); } if (c === '\u007f' || c === '\b') s = s.slice(0, -1); else if (c >= ' ') s += c; } };
    inp.on('data', on);
  });
}
async function askTwice(name, min) {
  for (;;) {
    const a = await ask(name + ' 비밀번호: '); if (a.length < min) { console.log('  ' + min + '자 이상으로 정해 주세요.'); continue; }
    if (!/^[\x21-\x7e]+$/.test(a)) { console.log('  영문·숫자·기호만 써 주세요 (한글·공백·방향키 없이).'); continue; }
    const b = await ask(name + ' 비밀번호 확인: '); if (a !== b) { console.log('  두 입력이 다릅니다. 다시 입력해 주세요.'); continue; }
    return a;
  }
}
function put(file, re, value) {
  const p = path.join(ROOT, file); const t = fs.readFileSync(p, 'utf8'); const n = (t.match(re) || []).length;
  if (n !== 1) throw new Error(file + ' 에서 바꿀 자리를 찾지 못했습니다 (' + n + '곳).');
  fs.writeFileSync(p, t.replace(re, (m, a) => a + value + "'"));
}
(async () => {
  for (const [f, re] of [['app.js', /const ADMIN_HASH = '[0-9a-f]{64}'/g], ['app.js', /const WK_PW_HASH = '[0-9a-f]{64}'/g], ['admin.html', /const ADMIN_HASH = '[0-9a-f]{64}'/g], ['tools/gas-proxy/Code.gs', /const WK_KEY_SHA = '[0-9a-f]{64}'/g]]) { if ((fs.readFileSync(path.join(ROOT, f), 'utf8').match(re) || []).length !== 1) throw new Error(f + ' 에서 바꿀 자리를 찾지 못했습니다. 아무 파일도 바꾸지 않았습니다.'); }
  const which = process.argv[2] || 'all'; if (!['all', 'admin', 'wk'].includes(which)) { console.log('사용법: node tools/set_passwords.js [admin|wk]'); process.exit(1); }
  if (which !== 'wk') {
    const pw = await askTwice('관리자', 12); const h = pb(pw, ADMIN_SALT + '-verify');
    put('app.js', /(const ADMIN_HASH = ')[0-9a-f]{64}'/g, h); put('admin.html', /(const ADMIN_HASH = ')[0-9a-f]{64}'/g, h);
    console.log('  관리자 검증값을 app.js, admin.html 에 넣었습니다.');
  }
  if (which !== 'admin') {
    const pw = await askTwice('대진표', 6); const key = pb(pw, WK_KEY_SALT);
    put('app.js', /(const WK_PW_HASH = ')[0-9a-f]{64}'/g, pb(pw, WK_VERIFY_SALT));
    put('tools/gas-proxy/Code.gs', /(const WK_KEY_SHA = ')[0-9a-f]{64}'/g, crypto.createHash('sha256').update(key, 'utf8').digest('hex'));
    console.log('  대진표 검증값을 app.js, tools/gas-proxy/Code.gs 에 넣었습니다. Code.gs 를 Apps Script 에 다시 배포해 주세요.');
  }
  console.log('끝. 바뀐 파일을 커밋하고 push 하면 반영됩니다.');
})().catch((e) => { console.error(e.message); process.exit(1); });
