import { expect, test } from '@playwright/test';

import { createTextNode, groupSelection } from './support/canvas';

test('rubber-band selection picks intersecting nodes and feeds grouping', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('框选测试');
  await page.getByLabel('邮箱或手机号').fill(`band-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasBand88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('框选空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  for (const title of ['节点一', '节点二']) await createTextNode(page, title);

  await page.getByRole('button', { name: '关闭节点详情' }).click();
  const first = await page.getByLabel('画布节点 节点一').boundingBox();
  const second = await page.getByLabel('画布节点 节点二').boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  await page.mouse.move(Math.min(first!.x, second!.x) - 24, Math.min(first!.y, second!.y) - 24);
  await page.mouse.down();
  await page.mouse.move(
    Math.max(first!.x + first!.width, second!.x + second!.width) + 24,
    Math.max(first!.y + first!.height, second!.y + second!.height) + 24,
    { steps: 6 },
  );
  await page.mouse.up();

  await expect(page.getByRole('group', { name: '选中节点操作' })).toContainText('已选 2 个节点');
  await expect(page.locator('.web-canvas-tree-row[data-selected="true"]')).toHaveCount(2);
  await groupSelection(page, '框选子空间');
  await expect(page.getByRole('link', { name: '进入子空间' }).first()).toBeVisible();
});
