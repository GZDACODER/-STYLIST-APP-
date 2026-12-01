// Retakes the homepage pictures (public/home/*.webp) from the live demo:
//   node scripts/capture-homepage-shots.cjs [public|dash]
// "public": phone shots of the booking page, each trade and the public profile.
// "dash": the redesigned dashboard at desktop size (Home, Today, Clients,
// Money, Insights) plus phone versions of Today, Money, Clients and Insights. For realistic numbers, add the
// temporary month in scripts/homepage-demo-seed.sql first and remove it after
// (see docs/BUILD_LOG.md).
//
// "stone": the two app screens on the Stone homepage (public/home/app/),
// from a LOCAL production build only, never the live site:
//   BASE=http://localhost:3311 node scripts/capture-homepage-shots.cjs stone
// Run it against `next build && next start` pointed at a local fake Supabase
// on 127.0.0.1 holding made-up sample data for one set-up account (no admin
// email, so no Admin group in the nav). It signs in with an unsigned
// local session cookie that only such a fake accepts. CLOCK_OFFSET_DAYS
// moves the browser's clock to match a shifted server clock (optional).
// Takes, light, at deviceScaleFactor 2: Home on an iPad Pro 11 in
// landscape, and Today on an iPhone 15. Saves compressed webp in two widths.
const { chromium, devices } = require('playwright'); const sharp = require('sharp'); const S = 'https://www.clientelesuite.com';
const OUT = require('path').join(__dirname, '..', 'public', 'home') + '/'; const which = process.argv[2] || 'all';
const HIDE = `[aria-label^="Show tips"],.demo-banner,.gd-layer,.gd-help-title,[data-guide-layer],.bk-demo-note,.as-fab,[class*="assistant-fab"],nextjs-portal,.aw-launch,.aw-fab,[class^="aw-"],.sh-fab{display:none!important}`;
const esc = async (p) => { await p.waitForTimeout(1200); for (let i = 0; i < 6; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } };
async function phone(p, name, { y = 0, h = 700 } = {}) {
  await p.addStyleTag({ content: HIDE }); await p.waitForTimeout(600);
  const buf = await p.screenshot({ clip: { x: 0, y, width: 390, height: h } });
  await sharp(buf).resize({ width: 620 }).webp({ quality: 78 }).toFile(OUT + name + '.webp'); console.log('saved', name);
}
async function desk(p, name, { scrollSel = null, off = 0 } = {}) {
  await p.addStyleTag({ content: HIDE });
  if (scrollSel) await p.locator(scrollSel).first().evaluate((el, o) => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - o), off);
  await p.waitForTimeout(700);
  const buf = await p.screenshot();
  await sharp(buf).resize({ width: 1600 }).webp({ quality: 80 }).toFile(OUT + name + '.webp'); console.log('saved', name);
}
async function stone(b) {
  const base = process.env.BASE || '';
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('stone: set BASE to a local server, e.g. http://localhost:3311');
  const dir = OUT + 'app/'; require('fs').mkdirSync(dir, { recursive: true });
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const uid = process.env.FAKE_UID || '11111111-2222-4333-8444-555555555555';
  const exp = Math.floor(Date.now() / 1000) + 86400;
  const user = { id: uid, email: 'pro@example.com', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
  const session = { access_token: `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: uid, role: 'authenticated', aud: 'authenticated', exp })}.sig`, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
  const cookie = { name: process.env.SB_COOKIE || 'sb-127-auth-token', value: 'base64-' + enc(session), domain: new URL(base).hostname, path: '/' };
  const offset = Number(process.env.CLOCK_OFFSET_DAYS || 0) * 86400000;
  const shoot = async (device, path, file, widths) => {
    const ctx = await b.newContext({ ...device, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' });
    await ctx.addCookies([cookie]);
    const p = await ctx.newPage();
    if (offset) await p.clock.setFixedTime(new Date(Date.now() + offset));
    await p.goto(base + path, { waitUntil: 'load' });
    await p.addStyleTag({ content: HIDE + '.aw{display:none!important}' }); await p.waitForTimeout(1500);
    const buf = await p.screenshot();
    for (const w of widths) await sharp(buf).resize({ width: w }).webp({ quality: 80, effort: 6 }).toFile(`${dir}${file}-${w}.webp`);
    console.log('saved', file, widths.join(', '));
    await ctx.close();
  };
  await shoot({ viewport: { width: 1194, height: 834 }, isMobile: true, hasTouch: true }, '/dashboard', 'home-ipad', [1200, 2000]);
  await shoot({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }, '/dashboard/today', 'today-iphone', [480, 786]);
}
(async () => {
  const b = await chromium.launch();
  if (which === 'stone') { await stone(b); await b.close(); return; }
  if (which === 'all' || which === 'public') {
    const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
    const scrollTo = async (sel, off = 12) => { await p.locator(sel).first().evaluate((el, o) => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - o), off); await p.waitForTimeout(400); };
    await p.goto(S + '/book/maison-demo-1f355e', { waitUntil: 'load' }); await esc(p);
    await p.click('.choice:has-text("Silk press")'); await p.waitForTimeout(900); await p.locator('.date-choice').nth(1).click(); await p.waitForTimeout(900);
    await scrollTo('.bk-flow .card:has-text("Date & time")', -10); await phone(p, 'booking');
    for (const [k, slug] of [['stylist', 'maison-demo-1f355e'], ['barber', 'demo-barber-7d5224'], ['tattoo', 'demo-tattoo-f0647d'], ['tutor', 'demo-tutor-49395e']]) {
      await p.goto(S + '/book/' + slug, { waitUntil: 'load' }); await esc(p); await scrollTo('.bk-flow .card:has(h2:text("Service")), .bk-flow .card:has(h2:text("Subject"))', -10); await phone(p, 'trade-' + k);
    }
    await p.goto(S + '/p/maison-demo', { waitUntil: 'load' }); await esc(p); await phone(p, 'found');
  }
  if (which === 'all' || which === 'dash') {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(S + '/demo', { waitUntil: 'load' }); await esc(p);
    const go = async (path) => { await p.goto(S + path, { waitUntil: 'networkidle' }); await esc(p); };
    await go('/dashboard'); await desk(p, 'dash-home');
    await go('/dashboard/today'); await desk(p, 'dash-today');
    await go('/dashboard/clients'); await desk(p, 'dash-clients');
    await go('/dashboard/money?view=month'); await desk(p, 'dash-money');
    await go('/dashboard/reports?tab=clients'); await desk(p, 'dash-insights');
    // Today on a phone (the hero's small screen on narrow layouts).
    const m = await (await b.newContext({ ...devices['iPhone 13'], storageState: await ctx.storageState() })).newPage();
    await m.goto(S + '/dashboard/today', { waitUntil: 'networkidle' }); await esc(m); await phone(m, 'dash-today-phone', { h: 760 });
    // Phone versions of the feature-tab screens (the landing page shows these on phones).
    const scrollM = async (sel, off) => { await m.locator(sel).first().evaluate((el, o) => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - o), off); await m.waitForTimeout(400); };
    await m.goto(S + '/dashboard/money?view=month', { waitUntil: 'networkidle' }); await esc(m); await scrollM('.stat-row', 90); await phone(m, 'dash-money-phone', { h: 760 });
    await m.goto(S + '/dashboard/clients', { waitUntil: 'networkidle' }); await esc(m); await phone(m, 'dash-clients-phone', { h: 760 });
    await m.goto(S + '/dashboard/reports?tab=clients', { waitUntil: 'networkidle' }); await esc(m); await scrollM('.page-tabs', 70); await phone(m, 'dash-insights-phone', { h: 760 });
  }
  await b.close();
})();
