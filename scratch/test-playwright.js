const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

async function run() {
    const outDir = path.join(__dirname, 'screenshots');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

    const browser = await chromium.launch({ headless: true });

    const viewports = [
        { name: 'desktop-1366', width: 1366, height: 768 },
        { name: 'desktop-1920', width: 1920, height: 1080 },
        { name: 'tablet-768', width: 768, height: 1024 },
        { name: 'mobile-390', width: 390, height: 844 }
    ];

    for (const vp of viewports) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        await page.goto('http://localhost:8080/index.html', { waitUntil: 'networkidle' });
        await page.waitForTimeout(1000);

        // Top screenshot
        await page.screenshot({ path: path.join(outDir, `${vp.name}-top.png`) });

        // Evaluate top metrics (at scroll 0)
        const topMetrics = await page.evaluate(() => {
            const getBox = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
            };
            return {
                nav: getBox('.navbar'),
                social: getBox('.social-links-top'),
                hero: getBox('.hero--pro'),
                heroText: getBox('.hero-text'),
                heroVisual: getBox('.hero-visual'),
                heroArch: getBox('.hero-arch'),
                heroProof: getBox('.hero-proof'),
                portal: getBox('.pro-curtain-portal'),
                marquee: getBox('.pro-marquee'),
                about: getBox('#about')
            };
        });
        console.log(`=== TOP METRICS (Scroll 0) [${vp.name}] ===`, JSON.stringify(topMetrics, null, 2));

        // Scroll 350px
        await page.evaluate(() => window.scrollTo(0, 350));
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(outDir, `${vp.name}-scroll-350.png`) });

        // Scroll 800px
        await page.evaluate(() => window.scrollTo(0, 800));
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(outDir, `${vp.name}-scroll-800.png`) });

        const scroll800Metrics = await page.evaluate(() => {
            const getBox = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
            };
            return {
                portal: getBox('.pro-curtain-portal'),
                marquee: getBox('.pro-marquee'),
                about: getBox('#about')
            };
        });
        console.log(`=== SCROLL 800 METRICS [${vp.name}] ===`, JSON.stringify(scroll800Metrics, null, 2));

        await page.close();
    }

    await browser.close();
    console.log('Playwright test completed. Screenshots saved in', outDir);
}

run().catch(console.error);

