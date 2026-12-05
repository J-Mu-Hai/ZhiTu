import { expect, test } from '@playwright/test';

test('dragging a canvas node persists its geometry and still opens the editor', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('拖拽测试');
  await page.getByLabel('邮箱或手机号').fill(`drag-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasDrag88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('拖拽空间');
  await page.getByRole('button', { name: '创建并打开' }).click();
  await page.getByRole('button', { name: '添加文本节点' }).click();
  await page.getByLabel('节点标题').fill('拖拽节点');
  await page.getByRole('button', { name: '创建节点' }).click();

  const card = page.locator('[aria-label="画布节点 拖拽节点"]');
  await expect(card).toBeVisible();
  const before = await card.boundingBox();
  expect(before).not.toBeNull();
  await page.mouse.move(before!.x + 18, before!.y + 18);
  await page.mouse.down();
  await page.mouse.move(before!.x + 138, before!.y + 98, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText('布局已保存')).toBeVisible();

  await page.reload();
  const persisted = page.locator('[aria-label="画布节点 拖拽节点"]');
  await expect(persisted).toBeVisible();
  const after = await persisted.boundingBox();
  expect(after).not.toBeNull();
  expect(after!.x - before!.x).toBeGreaterThan(60);
  expect(after!.y - before!.y).toBeGreaterThan(40);

  await persisted.click();
  await expect(page.getByLabel('文本内容')).toBeVisible();
});
