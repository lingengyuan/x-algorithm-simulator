import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export async function runP2Checks(page, baseUrl = 'http://127.0.0.1:4173') {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const output = resolve(root, 'artifacts/p2-regression');
  await mkdir(output, { recursive: true });
  const report = { status: 'running', browser: 'ego-browser', baseUrl, startedAt: new Date().toISOString(), checks: [], screenshots: [] };
  const pass = (name, detail) => {
    report.checks.push({ name, status: 'passed', detail });
    console.log(`PASS ${name}`);
  };
  const button = (name) => `loc=role:button[name="${name}"]`;
  const favorite = '[data-weight="favoriteWeight"] [role="slider"]';
  const value = () => page.evaluate((selector) => Number(document.querySelector(selector).getAttribute('aria-valuenow')), favorite);
  const healthy = async () => {
    assert.equal(await page.evaluate(() => Boolean(document.querySelector('[data-testid="app-error"]'))), false);
    assert(await page.evaluate(() => document.querySelector('h1')?.textContent.trim()));
  };
  const shot = async (name) => {
    await page.screenshot({ path: resolve(output, name) });
    report.screenshots.push(name);
  };

  try {
    await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
    for (const lang of ['en', 'zh']) {
      const zh = lang === 'zh';
      await page.goto(baseUrl + '/weights');
      await page.waitForSelector('h1');
      if (await page.evaluate(() => Boolean(document.querySelector('button[aria-label="Switch to English"]'))) !== zh) {
        await page.click(button(zh ? '切换到中文' : 'Switch to English'));
      }
      await page.waitForFunction((zh) => Boolean(document.querySelector('button[aria-label="Switch to English"]')) === zh, zh);

      const routes = [];
      const routeTargets = [
        ['', zh ? '排序模拟器' : 'For You Simulator', ['']],
        ['simulator', zh ? '排序模拟器' : 'For You Simulator', ['', '/']],
        ['analyzer', zh ? '发帖测试' : 'Post Lab', ['', '/']],
        ['weights', zh ? '权重实验室' : 'Weight Laboratory', ['', '/']],
        ['history', zh ? '分析历史' : 'Analysis History', ['', '/']],
      ];
      for (const [path, heading, suffixes] of routeTargets) {
        for (const suffix of suffixes) {
          const fullPath = '/' + path + suffix;
          const url = baseUrl + fullPath;
          await page.goto(url);
          await page.waitForFunction((expected) => document.querySelector('h1')?.textContent.trim() === expected, heading);
          if (suffix) {
            await page.reload();
            await page.waitForFunction((expected) => document.querySelector('h1')?.textContent.trim() === expected, heading);
            await shot(`deep-link-${path || 'root'}-${lang}.png`);
          }
          await healthy();
          const assets = await page.evaluate(() => [...document.querySelectorAll('script[type="module"][src]')].map((node) => node.getAttribute('src')));
          assert(assets.length > 0 && assets.every((src) => src.startsWith('/assets/')), 'Production assets must resolve from the deployment root');
          routes.push({ path: fullPath, assets, reloaded: Boolean(suffix) });
        }
      }
      await page.goto(baseUrl + '/nonexistent-route-e2e');
      await page.waitForFunction((expected) => document.querySelector('h1')?.textContent.trim() === expected, zh ? '页面未找到' : 'Page not found');
      assert.equal(await page.evaluate(() => document.querySelector('.not-found-code')?.textContent.trim()), '404');
      await healthy();
      const notFoundAssets = await page.evaluate(() => [...document.querySelectorAll('script[type="module"][src]')].map((node) => node.getAttribute('src')));
      assert(notFoundAssets.length > 0 && notFoundAssets.every((src) => src.startsWith('/assets/')), 'Production assets must resolve from the deployment root');
      routes.push({ path: '/nonexistent-route-e2e', status: 404, assets: notFoundAssets });
      pass(`deep-links-${lang}`, routes);

      await page.goto(baseUrl + '/weights');
      await page.waitForSelector(favorite);
      await page.click(button(zh ? '恢复默认' : 'Reset to Default'));
      assert.equal(await value(), 0.708);
      const preset = `P2-reload-${lang}-${Date.now()}`;
      try {
        await page.click(button(zh ? '保存预设' : 'Save Preset'));
        await page.fill(`input[aria-label="${zh ? '预设名称' : 'Preset Name'}"]`, preset);
        await page.click(button(zh ? '保存' : 'Save'));
        await page.waitForFunction((name) => document.querySelector('[role="combobox"]')?.textContent.includes(name), preset);
        await page.press(favorite, 'End');
        assert.equal(await value(), 5);
        await page.waitForSelector('[role="combobox"][data-placeholder]');
        await page.click('[role="combobox"]');
        await page.click(`loc=role:listboxoption[name="${preset}"]`);
        await page.waitForFunction((selector) => Number(document.querySelector(selector)?.getAttribute('aria-valuenow')) === 0.708, favorite);
        await healthy();
        await shot(`same-preset-reload-${lang}.png`);
        pass(`same-preset-reload-${lang}`, { saved: 0.708, edited: 5, reloaded: await value() });
        await page.click(button(zh ? '删除预设' : 'Delete preset'));
      } finally {
        await page.evaluate((name) => {
          const key = 'x-simulator-weights';
          const presets = JSON.parse(localStorage.getItem(key) || '{}');
          delete presets[name];
          if (Object.keys(presets).length) localStorage.setItem(key, JSON.stringify(presets));
          else localStorage.removeItem(key);
        }, preset);
      }

      const inactive = await page.evaluate(() => {
        const slider = document.querySelector('[data-weight="topicOonWeightFactor"] [role="slider"]');
        return {
          disabled: slider.closest('[aria-disabled="true"]')?.getAttribute('aria-disabled'), tabIndex: slider.tabIndex,
          describedBy: slider.getAttribute('aria-describedby'),
          help: document.querySelector('#topic-oon-help')?.textContent.trim(),
        };
      });
      assert.equal(inactive.disabled, 'true');
      assert.equal(inactive.tabIndex, -1);
      assert.equal(inactive.describedBy, 'topic-oon-help');
      assert(inactive.help.includes(zh ? '当前为普通推荐预览' : 'This standard feed preview'));
      await page.focus('xpath=//div[@data-weight="topicOonWeightFactor"]/preceding-sibling::div[1]//*[@role="slider"]');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), zh ? 'VMRanker 服务可用' : 'VMRanker service available');
      const topicSwitch = `[role="switch"][aria-label="${zh ? '话题请求预览' : 'Topic request preview'}"]`;
      await page.click(topicSwitch);
      await page.waitForFunction(() => {
        const slider = document.querySelector('[data-weight="topicOonWeightFactor"] [role="slider"]');
        return slider && slider.tabIndex === 0 && !slider.closest('[aria-disabled="true"]');
      });
      const activeTopic = await page.evaluate(() => {
        const slider = document.querySelector('[data-weight="topicOonWeightFactor"] [role="slider"]');
        const input = document.querySelector('#input-topic-oon');
        return {
          disabled: slider.closest('[aria-disabled="true"]')?.getAttribute('aria-disabled') ?? null,
          tabIndex: slider.tabIndex,
          describedBy: slider.getAttribute('aria-describedby'),
          inputDisabled: Boolean(input?.disabled),
          help: document.querySelector('#topic-oon-help')?.textContent.trim(),
        };
      });
      assert.equal(activeTopic.disabled, null);
      assert.equal(activeTopic.tabIndex, 0);
      assert.equal(activeTopic.describedBy, 'topic-oon-help');
      assert.equal(activeTopic.inputDisabled, false);
      assert(activeTopic.help.includes(zh ? '已开启话题请求预览' : 'Topic request preview is active'));
      await page.click(topicSwitch);
      await page.waitForFunction(() => {
        const slider = document.querySelector('[data-weight="topicOonWeightFactor"] [role="slider"]');
        return Boolean(slider?.closest('[aria-disabled="true"]'));
      });
      await shot(`inactive-topic-factor-${lang}.png`);
      pass(`inactive-topic-factor-${lang}`, { ...inactive, keyboardSkipsControl: true, activeTopicToggled: true });
    }
    report.status = 'passed';
    report.completedAt = new Date().toISOString();
    return report.checks;
  } catch (error) {
    report.status = 'failed';
    report.error = String(error.stack || error);
    throw error;
  } finally {
    await writeFile(resolve(output, 'report.json'), JSON.stringify(report, null, 2));
  }
}

const options = new URL(import.meta.url).searchParams;
if (options.has('standalone')) {
  const task = await taskSpace(options.has('space') ? Number(options.get('space')) : `P2 regression ${Date.now()}`);
  console.log(`TaskSpace ${task.spaceId}`);
  await runP2Checks(task.page('p1'));
  if (!options.has('keep-space')) await task.finish({ keep: [] });
}
