import { expect, test } from '@playwright/test';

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
  await page.getByRole('button', { name: '添加文本节点' }).click();
  await page.getByLabel('节点标题').fill('节点 A');
  await page.getByRole('button', { name: '创建节点' }).click();

  const node = page.getByLabel('画布节点 节点 A');
  const before = await node.boundingBox();
  expect(before).not.toBeNull();
  const handle = page.getByLabel('调整 节点 A 大小');
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  await page.mouse.move(handleBox!.x + 7, handleBox!.y + 7);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + 107, handleBox!.y + 57, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText('节点大小已保存')).toBeVisible();

  await page.reload();
  const after = await page.getByLabel('画布节点 节点 A').boundingBox();
  expect(after!.width).toBeGreaterThan(before!.width + 50);
  expect(after!.height).toBeGreaterThan(before!.height + 20);

  await page.getByRole('button', { name: '放大' }).click();
  await expect(page.getByText('110%')).toBeVisible();
  await page.getByRole('button', { name: '缩小' }).click();
  await expect(page.getByText('100%')).toBeVisible();
  await page.getByRole('button', { name: '放大' }).click();
  await page.getByRole('button', { name: '复位视图' }).click();
  await expect(page.getByText('100%')).toBeVisible();
});
