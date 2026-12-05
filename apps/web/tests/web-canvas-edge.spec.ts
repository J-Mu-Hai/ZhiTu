import { expect, test } from '@playwright/test';

test('a labelled edge is drawn, persists after reload and can be deleted', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('连线测试');
  await page.getByLabel('邮箱或手机号').fill(`edge-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasEdge88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('连线空间');
  await page.getByRole('button', { name: '创建并打开' }).click();
  for (const title of ['节点一', '节点二']) {
    await page.getByRole('button', { name: '添加文本节点' }).click();
    await page.getByLabel('节点标题').fill(title);
    await page.getByRole('button', { name: '创建节点' }).click();
    await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();
  }

  await page.getByLabel('连线起点').selectOption({ label: '节点一' });
  await page.getByLabel('连线终点').selectOption({ label: '节点二' });
  await page.getByLabel('连线关系').selectOption('directed');
  await page.getByLabel('连线标签').fill('依赖');
  await page.getByRole('button', { name: '添加连线' }).click();
  await expect(page.getByText('连线已创建')).toBeVisible();
  const edges = page.getByRole('list', { name: '画布连线' });
  await expect(edges.getByText('节点一 → 节点二（依赖）')).toBeVisible();
  await expect(page.locator('.web-canvas-edges line')).toHaveCount(1);

  await page.reload();
  await expect(page.getByRole('list', { name: '画布连线' }).getByText('节点一 → 节点二（依赖）')).toBeVisible();
  await expect(page.locator('.web-canvas-edges line')).toHaveCount(1);

  await page.getByRole('button', { name: '删除连线' }).click();
  await expect(page.getByText('连线已删除')).toBeVisible();
  await expect(page.locator('.web-canvas-edges line')).toHaveCount(0);
});
