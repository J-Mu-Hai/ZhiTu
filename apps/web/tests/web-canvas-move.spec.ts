import { expect, test } from '@playwright/test';

import { createTextNode, groupSelection } from './support/canvas';

test('nodes can move back to the parent canvas and a subspace can be ungrouped', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('移动测试');
  await page.getByLabel('邮箱或手机号').fill(`move-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasMove88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('移动空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  await createTextNode(page, '节点 A');
  // 目录行就是选择器：点行选中并定位，不再有勾选框。
  await page.getByRole('button', { name: '节点 A', exact: true }).click();
  await groupSelection(page, '研究子空间');

  await page.getByRole('link', { name: '进入子空间' }).first().click();
  await page.getByRole('button', { name: '节点 A', exact: true }).click();
  const close = page.getByRole('button', { name: '关闭节点详情' });
  if (await close.isVisible()) await close.click();
  const nodeCard = page.getByLabel('画布节点 节点 A');
  await nodeCard.hover();
  await nodeCard.getByRole('button', { name: '节点 A 更多操作' }).click();
  await page.getByRole('menuitem', { name: '移回上级画布' }).click();
  await expect(page.getByRole('button', { name: '节点 A', exact: true })).toBeVisible();

  const spaceCard = page.getByLabel('画布节点 研究子空间');
  await spaceCard.hover();
  await spaceCard.getByRole('button', { name: '研究子空间 更多操作' }).click();
  await page.getByRole('menuitem', { name: '解组子空间' }).click();
  await expect(page.getByText('子空间已解组')).toBeVisible();
  await expect(page.getByRole('button', { name: '节点 A', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '进入子空间' })).toHaveCount(0);
});
