import { expect, test } from '@playwright/test';

import { clickEdgeBetween, connectNodes, createTextNode } from './support/canvas';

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
  for (const title of ['节点一', '节点二']) await createTextNode(page, title);

  const directory = page.getByRole('complementary', { name: '空间目录' });
  const child = directory.locator('li[data-depth="1"]').getByRole('button', { name: '节点二', exact: true });
  await expect(child).toHaveCount(0);
  await connectNodes(page, '节点一', '节点二');
  await expect(child).toBeVisible();
  await expect(page.locator('.web-canvas-edges .web-canvas-edge-line')).toHaveCount(1);

  await clickEdgeBetween(page, '节点一', '节点二');
  const editor = page.getByRole('dialog', { name: '编辑连线' });
  await expect(editor).toBeVisible();
  await editor.getByLabel('连线关系').selectOption('directed');
  await editor.getByLabel('连线标签').fill('依赖');
  await editor.getByRole('button', { name: '保存连线' }).click();
  await expect(page.getByText('连线已更新')).toBeVisible();
  await expect(page.locator('.web-canvas-edges text')).toHaveText('依赖');

  await page.reload();
  await expect(page.locator('.web-canvas-edges line')).toHaveCount(2);
  await clickEdgeBetween(page, '节点一', '节点二');
  await expect(page.getByRole('dialog', { name: '编辑连线' }).getByLabel('连线标签')).toHaveValue('依赖');
  await page.getByRole('dialog', { name: '编辑连线' }).getByRole('button', { name: '关闭' }).click();
  await expect(page.getByRole('dialog', { name: '编辑连线' })).toHaveCount(0);

  await clickEdgeBetween(page, '节点一', '节点二');
  await page.getByRole('dialog', { name: '编辑连线' }).getByRole('button', { name: '删除连线' }).click();
  await expect(page.getByText('连线已删除')).toBeVisible();
  await expect(page.locator('.web-canvas-edges .web-canvas-edge-line')).toHaveCount(0);
  await expect(child).toHaveCount(0);
  await expect(directory.locator('li[data-depth="0"]').getByRole('button', { name: '节点二', exact: true })).toBeVisible();
});
