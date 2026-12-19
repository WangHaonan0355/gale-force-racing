// Minimal Chrome DevTools Protocol driver (no dependencies). Node 22+ (global WebSocket).
// Usage: node run.js <scenario.js> [args...]
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.setTimeout(2000, () => { req.destroy(new Error('timeout')); });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(opts = {}) {
  const port = opts.port || (9300 + Math.floor(Math.random() * 500));
  const width = opts.width || 1280, height = opts.height || 720;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-prof-'));
  const args = [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-gpu-sandbox',
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--no-first-run',
    '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    '--hide-scrollbars',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--allow-file-access-from-files',
    'about:blank',
  ];
  const proc = spawn(EDGE, args, { stdio: 'ignore', detached: false });
  let target = null;
  for (let i = 0; i < 100; i++) {
    try {
      const list = await httpGet(`http://127.0.0.1:${port}/json/list`);
      target = list.find((t) => t.type === 'page');
      if (target) break;
    } catch (e) { /* not ready */ }
    await sleep(200);
  }
  if (!target) { proc.kill(); throw new Error('Edge did not start'); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  const logs = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message + ' ' + (msg.error.data || '')));
      else resolve(msg.result);
    } else if (msg.method) {
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map((a) => (a.value !== undefined ? (typeof a.value === 'object' ? JSON.stringify(a.value) : String(a.value)) : (a.description || a.type))).join(' ');
        logs.push({ type: msg.params.type, text });
        if (!opts.quiet) console.log(`[console.${msg.params.type}] ${text}`);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        const text = (d.exception && (d.exception.description || d.exception.value)) || d.text;
        logs.push({ type: 'exception', text: String(text) });
        console.log(`[EXCEPTION] ${text}\n  at ${d.url || ''}:${d.lineNumber}:${d.columnNumber}`);
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry;
        logs.push({ type: 'log.' + e.level, text: e.text });
        if (!opts.quiet && e.level !== 'verbose') console.log(`[log.${e.level}] ${e.text} ${e.url || ''}`);
      }
      for (const l of listeners) l(msg);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const waitEvent = (name, timeout = 30000) => new Promise((resolve, reject) => {
    const t = setTimeout(() => { listeners.splice(listeners.indexOf(fn), 1); reject(new Error('timeout waiting ' + name)); }, timeout);
    const fn = (msg) => { if (msg.method === name) { clearTimeout(t); listeners.splice(listeners.indexOf(fn), 1); resolve(msg.params); } };
    listeners.push(fn);
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: opts.dpr || 1, mobile: false });

  const page = {
    send, logs, sleep,
    async goto(url, timeout = 60000) {
      const loaded = waitEvent('Page.loadEventFired', timeout);
      await send('Page.navigate', { url });
      await loaded;
    },
    async eval(expression, timeout = 120000) {
      const r = await send('Runtime.evaluate', { expression: '(async () => { const __r = await eval(' + JSON.stringify(expression) + '); return __r === undefined ? null : __r; })()', awaitPromise: true, returnByValue: true, timeout });
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error('eval failed: ' + ((d.exception && (d.exception.description || d.exception.value)) || d.text));
      }
      return r.result.value;
    },
    async screenshot(file) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    },
    async setSize(w, h) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    },
    async keyDown(key) { await page.key(key, 'keyDown'); },
    async keyUp(key) { await page.key(key, 'keyUp'); },
    async key(key, type = 'keyDown') {
      const map = {
        ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Space: 32, ShiftLeft: 16, ShiftRight: 16,
        Enter: 13, Escape: 27, KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyN: 78, KeyC: 67, KeyR: 82, KeyP: 80,
        KeyM: 77, KeyB: 66, KeyV: 86, KeyE: 69, KeyQ: 81, Tab: 9, ControlLeft: 17, KeyX: 88, KeyZ: 90, KeyF: 70,
      };
      const vk = map[key] || 0;
      const isChar = key.length === 1;
      const base = { key: isChar ? key.toLowerCase() : key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
      if (type === 'keyDown' && isChar) {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: key.toLowerCase() });
      } else {
        await send('Input.dispatchKeyEvent', { type, ...base });
      }
    },
    async tap(key, ms = 60) { await page.keyDown(key); await sleep(ms); await page.keyUp(key); },
    async click(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    },
    async close() {
      try { ws.close(); } catch (e) {}
      try { proc.kill(); } catch (e) {}
      await sleep(300);
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
    },
  };
  return page;
}

module.exports = { launch, sleep };

if (require.main === module) {
  (async () => {
    const scenario = process.argv[2];
    const page = await launch();
    try {
      const fn = require(path.resolve(scenario));
      await fn(page, process.argv.slice(3));
    } catch (e) {
      console.log('SCENARIO ERROR: ' + (e && e.stack || e));
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  })();
}
