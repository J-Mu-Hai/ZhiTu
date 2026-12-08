import { expect, test } from '@playwright/test';

import { clickEdgeBetween, createTextNode, groupSelection, openMore } from './support/canvas';

test('a cross-canvas edge shows a remote endpoint and its label can be edited', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('跨层连线');
  await page.getByLabel('邮箱或手机号').fill(`cross-edge-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasCross88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('跨层空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  for (const title of ['节点一', '节点二']) await createTextNode(page, title);

  await page.getByRole('button', { name: '节点二', exact: true }).click();
  await groupSelection(page, '远程子空间');
  await expect(page.getByLabel('画布节点 远程子空间')).toBeVisible();

  // The keyboard-accessible dialog can pick endpoints that live on another canvas.
  await openMore(page);
  await page.getByRole('menuitem', { name: '新建连线…' }).click();
  const dialog = page.getByRole('dialog', { name: '新建连线' });
  await dialog.getByLabel('连线起点').selectOption({ label: '节点一' });
  await dialog.getByLabel('连线终点').selectOption({ label: '节点二' });
  await dialog.getByLabel('连线标签').fill('跨层关联');
  await dialog.getByRole('button', { name: '添加连线' }).click();
  await expect(page.getByText('连线已创建')).toBeVisible();

  // The remote endpoint is projected onto the subspace entry that contains it.
  await clickEdgeBetween(page, '节点一', '远程子空间');
  const editor = page.getByRole('dialog', { name: '编辑连线' });
  await expect(editor).toContainText('其他画布');
  await expect(editor.getByRole('link', { name: '定位' })).toBeVisible();

  await editor.getByLabel('连线标签').fill('改后的关联');
  await editor.getByLabel('连线关系').selectOption('directed');
  await editor.getByRole('button', { name: '保存连线' }).click();
  await expect(page.getByText('连线已更新')).toBeVisible();
  await expect(page.locator('.web-canvas-edges text')).toHaveText('改后的关联');

  // Locating the remote endpoint opens the child canvas that holds it.
  await clickEdgeBetween(page, '节点一', '远程子空间');
  await page.getByRole('dialog', { name: '编辑连线' }).getByRole('link', { name: '定位' }).click();
  await expect(page.getByRole('link', { name: '返回上级画布' })).toBeVisible();
  await expect(page.getByLabel('画布节点 节点二')).toBeVisible();
});
