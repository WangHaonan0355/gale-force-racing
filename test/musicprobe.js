const path = require('path');
const ws = path.resolve(__dirname, '..');
module.exports = async function (page) {
  const wait = async (expr, ms) => { for (let i = 0; i < ms / 250; i++) { if (await page.eval('!!(' + expr + ')')) return true; await page.sleep(250); } return false; };
  await page.setSize(800, 450);
  await page.goto('file:///' + path.join(ws, '_single_test', '疾风赛车.html').replace(/\\/g, '/'));
  await wait("window.G && G.app && G.app.state === 'menu'", 120000);
  console.log(await page.eval("JSON.stringify({ hasEl: !!G.app.audio.musicEl, kind: G.app.audio.musicKind, want: G.app.audio.want, ctx: !!G.app.audio.ctx, testURL: (() => { try { const u = G.A.audioURL('music_cool_highway.ogg'); return u.slice(0, 30); } catch (e) { return 'ERR ' + e.message; } })() })"));
  console.log(await page.eval("(async () => { try { G.app.audio.resume(); G.app.audio.startMusic('race'); await new Promise((r) => setTimeout(r, 800)); return JSON.stringify({ el: !!G.app.audio.musicEl, src: G.app.audio.musicEl && G.app.audio.musicEl.src.slice(0, 24), paused: G.app.audio.musicEl && G.app.audio.musicEl.paused, err: G.app.audio.musicEl && G.app.audio.musicEl.error && G.app.audio.musicEl.error.code }); } catch (e) { return 'ERR ' + e.message; } })()"));
};
