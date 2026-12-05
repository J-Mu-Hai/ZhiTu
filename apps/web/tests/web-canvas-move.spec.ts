import { expect, test } from '@playwright/test';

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

  await page.getByRole('button', { name: '添加文本节点' }).click();
  await page.getByLabel('节点标题').fill('节点 A');
  await page.getByRole('button', { name: '创建节点' }).click();
  await expect(page.getByRole('button', { name: '节点 A', exact: true })).toBeVisible();
  await page.getByLabel('选择 节点 A').check();
  await page.getByLabel('子空间名称').fill('研究子空间');
  await page.getByRole('button', { name: /创建子空间/ }).click();
  await expect(page.getByText('子空间已创建')).toBeVisible();

  await page.getByRole('link', { name: '进入子空间' }).first().click();
  await page.getByLabel('选择 节点 A').check();
  await page.getByRole('button', { name: /移回上级画布/ }).click();
  await expect(page.getByRole('button', { name: '节点 A', exact: true })).toBeVisible();

  await page.getByLabel('选择 研究子空间').check();
  await page.getByRole('button', { name: '解组选中子空间' }).click();
  await expect(page.getByText('子空间已解组')).toBeVisible();
  await expect(page.getByRole('button', { name: '节点 A', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '进入子空间' })).toHaveCount(0);
});
