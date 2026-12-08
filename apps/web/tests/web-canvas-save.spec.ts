import { expect, test } from '@playwright/test';

import { createTextNode } from './support/canvas';

/**
 * 画布使用文档 §4：拖动 / 调整尺寸 / 内容保存。
 *
 * 这里故意把布局接口压慢 700ms，确认鼠标松开后卡片停在释放位置而不是先回到旧坐标，
 * 并在成功保存时不再弹出画布中央的「已保存」通知。最后注入一次失败，确认位置保留、
 * 可以重试且重试后刷新能读回。
 */
test('drag and resize stay put while the layout write is pending, and a failure can be retried', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('保存连续性');
  await page.getByLabel('邮箱或手机号').fill(`save-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasSave88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('保存空间');
  await page.getByRole('button', { name: '创建并打开' }).click();
  await createTextNode(page, '保存节点');
  const closeInspector = page.getByRole('button', { name: '关闭节点详情' });
  if (await closeInspector.isVisible()) await closeInspector.click();

  const card = page.getByLabel('画布节点 保存节点');
  const before = (await card.boundingBox())!;

  // ---- 拖动：接口慢 700ms，松手后位置不回弹 ----
  await page.route('**/api/v1/canvases/*/layout', async (route) => {
    if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  const layoutDone = page.waitForResponse((response) =>
    response.url().includes('/layout') && response.request().method() === 'POST');
  await page.mouse.move(before.x + 40, before.y + 40);
  await page.mouse.down();
  await page.mouse.move(before.x + 220, before.y + 160, { steps: 8 });
  await page.mouse.up();
  const released = (await card.boundingBox())!;
  expect(released.x - before.x).toBeGreaterThan(120);
  await page.waitForTimeout(150);
  const pendingDrag = (await card.boundingBox())!;
  expect(Math.abs(pendingDrag.x - released.x)).toBeLessThan(2);
  expect(Math.abs(pendingDrag.y - released.y)).toBeLessThan(2);
  await expect(page.getByText('布局已保存')).toHaveCount(0);
  await layoutDone;
  await page.waitForTimeout(300);
  const settled = (await card.boundingBox())!;
  expect(Math.abs(settled.x - released.x)).toBeLessThan(2);

  await page.reload();
  const reloaded = (await page.getByLabel('画布节点 保存节点').boundingBox())!;
  expect(Math.abs(reloaded.x - released.x)).toBeLessThan(6);
  await page.unroute('**/api/v1/canvases/*/layout');

  // ---- 调整尺寸：同样在响应前保持新尺寸 ----
  const resizeHandle = page.getByLabel('调整 保存节点 大小');
  const handle = (await resizeHandle.boundingBox())!;
  const sizeBefore = (await page.getByLabel('画布节点 保存节点').boundingBox())!;
  await page.route('**/api/v1/canvases/*/layout', async (route) => {
    if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  const resizeDone = page.waitForResponse((response) =>
    response.url().includes('/layout') && response.request().method() === 'POST');
  await page.mouse.move(handle.x + 6, handle.y + 6);
  await page.mouse.down();
  await page.mouse.move(handle.x + 86, handle.y + 56, { steps: 6 });
  await page.mouse.up();
  const resized = (await page.getByLabel('画布节点 保存节点').boundingBox())!;
  expect(resized.width).toBeGreaterThan(sizeBefore.width + 50);
  await page.waitForTimeout(150);
  const pendingResize = (await page.getByLabel('画布节点 保存节点').boundingBox())!;
  expect(Math.abs(pendingResize.width - resized.width)).toBeLessThan(2);
  await resizeDone;
  await page.waitForTimeout(400);
  await page.unroute('**/api/v1/canvases/*/layout');

  // ---- 失败：位置保留、提示可重试 ----
  let failNext = true;
  await page.route('**/api/v1/canvases/*/layout', async (route) => {
    if (!failNext || route.request().method() !== 'POST') return route.continue();
    failNext = false;
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'INJECTED_LAYOUT', message: '注入的布局保存失败' } }),
    });
  });
  const current = (await page.getByLabel('画布节点 保存节点').boundingBox())!;
  await page.mouse.move(current.x + 40, current.y + 40);
  await page.mouse.down();
  await page.mouse.move(current.x + 140, current.y + 120, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.web-canvas-layout-error')).toContainText('注入的布局保存失败');
  const afterFailure = (await page.getByLabel('画布节点 保存节点').boundingBox())!;
  expect(Math.abs(afterFailure.x - (current.x + 100))).toBeLessThan(3);
  const retryDone = page.waitForResponse((response) =>
    response.url().includes('/layout') && response.request().method() === 'POST');
  await page.getByRole('button', { name: '重试布局保存' }).click();
  await retryDone;
  await expect(page.locator('.web-canvas-layout-error')).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.unroute('**/api/v1/canvases/*/layout');
  await page.reload();
  const retried = (await page.getByLabel('画布节点 保存节点').boundingBox())!;
  expect(Math.abs(retried.x - (current.x + 100))).toBeLessThan(6);
});



