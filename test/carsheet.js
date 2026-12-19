// Close-ups of every model: node cdp.js carsheet.js [azimuth]
const path = require('path');
const ws = path.resolve(__dirname, '..');
const models = ['gale', 'blaze', 'rally', 'leopard', 'arrow', 'night', 'thunder', 'phantom', 'interceptor', 'valkyrie'];
module.exports = async function (page, args) {
  const az = args[0] || '35';
  await page.setSize(800, 450);
  const base = 'file:///' + path.join(ws, 'build', 'test_cars.html').replace(/\\/g, '/');
  for (const id of models) {
    await page.goto(base + '?track=coast&car=' + id + '&az=' + az);
    for (let i = 0; i < 60; i++) { if ((await page.eval('window.__frames || 0')) >= 6) break; await page.sleep(250); }
    await page.screenshot(path.join(ws, 'shots', 'car2_' + id + '.png'));
  }
  console.log('done');
};
