// Build script: assembles the single-file game (and a world-only test page).
const fs = require('fs');
const path = require('path');
const ws = path.resolve(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(ws, 'src', f), 'utf8');
const libFile = fs.existsSync(path.join(ws, 'vendor', 'three.bundle.js')) ? 'three.bundle.js' : 'three.min.js';
const three = fs.readFileSync(path.join(ws, 'vendor', libFile), 'utf8').replace(/^console\.warn\([^)]*\),[\s\S]*?\*\//, '!');
const outDir = process.argv[2] || path.join(ws, 'build');
fs.mkdirSync(outDir, { recursive: true });
const wrap = (name, code) => `\n// ===== ${name} =====\n${code}\n`;

function page(head, files, boot) {
  let h = head.replace('/*__THREE__*/', () => three);
  for (const f of files) h += wrap(f, src(f));
  h += wrap('boot', boot || src('13_main.js'));
  return h + '</script></body></html>';
}

// ---- test pages: test/<name>.js boot + the modules it needs (via ?mods= in the boot file's first line)
const TEST_HEAD = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{width:100%;height:100%;display:block}</style></head><body><canvas id="gl"></canvas><script>/*__THREE__*/';
for (const f of fs.readdirSync(path.join(ws, 'src')).filter((n) => /^test_.*\.js$/.test(n))) {
  const boot = src(f), want = (boot.match(/^\/\/\s*mods:\s*(.*)$/m) || [])[1];
  const files = want ? want.split(',').map((x) => x.trim()) : fs.readdirSync(path.join(ws, 'src')).filter((n) => /\.js$/.test(n) && /^(0\d|1[0-3])/.test(n) && !/^test_/.test(n) && n !== '13_main.js');
  fs.writeFileSync(path.join(outDir, f.replace(/\.js$/, '.html')), page(TEST_HEAD, files, boot));
}
// ---- full game
if (fs.existsSync(path.join(ws, 'src', '00_head.html')) && fs.existsSync(path.join(ws, 'src', '13_main.js'))) {
  const all = ['02_core.js', '00b_assets.js', '03_audio.js', '04_input.js', '05_trackgen.js', '05b_textures.js', '05c_pbr.js', '06_world.js', '06b_scenery.js', '07_cars.js', '08_physics.js', '09_fx.js', '09b_post.js', '10_race.js', '11_hud.js', '12_ui.js'];
  const present = all.filter((f) => fs.existsSync(path.join(ws, 'src', f)));
  const html = page(src('00_head.html'), present);
  fs.writeFileSync(path.join(outDir, 'game.html'), html);
  console.log('game.html', (html.length / 1024).toFixed(0) + ' KB, modules:', present.length);
}

