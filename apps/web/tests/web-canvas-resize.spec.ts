import { expect, test } from '@playwright/test';

import { createTextNode, openMore } from './support/canvas';

test('canvas nodes can be resized and the board can be zoomed and reset', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('缩放测试');
  await page.getByLabel('邮箱或手机号').fill(`resize-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasZoom88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('缩放空间');
  await page.getByRole('button', { name: '创建并打开' }).click();
  await createTextNode(page, '节点 A');

  const node = page.getByLabel('画布节点 节点 A');
  const before = await node.boundingBox();
  expect(before).not.toBeNull();
  const handle = page.getByLabel('调整 节点 A 大小');
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  await page.mouse.move(handleBox!.x + 7, handleBox!.y + 7);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + 107, handleBox!.y + 57, { steps: 6 });
  const saveSize = page.waitForResponse((response) => response.url().endsWith('/layout') && response.ok());
  await page.mouse.up();
  await saveSize;
  await openMore(page);
  const undoSize = page.waitForResponse((response) => response.url().endsWith('/layout') && response.ok());
  await page.getByRole('menuitem', { name: '撤销布局' }).click();
  await undoSize;
  await expect.poll(async () => Math.round((await node.boundingBox())!.width)).toBe(Math.round(before!.width));
  await openMore(page);
  const redoSize = page.waitForResponse((response) => response.url().endsWith('/layout') && response.ok());
  await page.getByRole('menuitem', { name: '重做布局' }).click();
  await redoSize;

  await page.reload();
  const after = await page.getByLabel('画布节点 节点 A').boundingBox();
  expect(after!.width).toBeGreaterThan(before!.width + 50);
  expect(after!.height).toBeGreaterThan(before!.height + 20);

  const viewport = page.getByLabel('画布视野');
  const area = (await viewport.boundingBox())!;
  await page.mouse.move(area.x + 10, area.y + 10);
  await page.mouse.wheel(0, -100);
  await expect(page.getByLabel('当前缩放')).toHaveText('122%');
  await openMore(page);
  await page.getByRole('menuitem', { name: '复位视图' }).click();
  await expect(page.getByLabel('当前缩放')).toHaveText('100%');
  await page.mouse.move(area.x + 10, area.y + 10);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(area.x + 250, area.y + 80, { steps: 5 });
  await page.mouse.up({ button: 'middle' });
  expect((await node.boundingBox())!.x).toBeGreaterThan(after!.x + 200);
  await openMore(page);
  await page.getByRole('menuitem', { name: '适配内容' }).click();
  await expect(node).toBeInViewport();
  await expect(page.getByRole('img', { name: '画布小地图' })).toBeVisible();
  const centered = (await node.boundingBox())!;
  await page.mouse.move(centered.x, centered.y);
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await node.boundingBox())!.width).toBeGreaterThan(centered.width);
  expect(Math.abs((await node.boundingBox())!.x - centered.x)).toBeLessThan(4);
});
