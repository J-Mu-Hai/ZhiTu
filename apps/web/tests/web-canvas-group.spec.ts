import { expect, test } from '@playwright/test';

import { createTextNode, groupSelection } from './support/canvas';

test('selected nodes become a persistent subcanvas and can be re-entered', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('分组测试');
  await page.getByLabel('邮箱或手机号').fill(`group-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasGroup88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('递归空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  for (const title of ['节点一', '节点二']) await createTextNode(page, title);

  const directory = page.getByRole('complementary', { name: '空间目录' });
  await directory.getByRole('button', { name: '节点一' }).click();
  await directory.getByRole('button', { name: '节点二' }).click({ modifiers: ['Control'] });
  await expect(page.getByRole('group', { name: '选中节点操作' })).toContainText('已选 2 个节点');
  await groupSelection(page, '研究子空间');
  await expect(page.getByLabel('画布节点 研究子空间')).toBeVisible();

  await page.reload();
  const parentViewport = page.getByLabel('画布视野');
  const parentBox = (await parentViewport.boundingBox())!;
  await expect(page.getByRole('img', { name: '子空间布局预览' })).toBeVisible();
  await page.getByRole('link', { name: '进入子空间' }).first().click();
  const inset = page.getByRole('dialog', { name: '子空间画布' });
  await expect(inset).toBeVisible();
  expect((await inset.boundingBox())!.width).toBeLessThan(parentBox.width);
  await expect(page.getByRole('button', { name: '节点一', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '节点二', exact: true })).toBeVisible();

  await page.reload();
  await expect(inset.getByLabel('画布节点 节点一')).toBeVisible();
  await inset.getByRole('link', { name: '返回上级画布' }).click();
  await expect(inset).toHaveCount(0);
  const restored = (await parentViewport.boundingBox())!;
  expect(restored).toEqual(parentBox);
  await expect(page.getByLabel('画布节点 研究子空间')).toBeVisible();
});
