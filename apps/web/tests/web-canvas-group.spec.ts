import { expect, test } from '@playwright/test';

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

  for (const title of ['节点一', '节点二']) {
    await page.getByRole('button', { name: '添加文本节点' }).click();
    await page.getByLabel('节点标题').fill(title);
    await page.getByRole('button', { name: '创建节点' }).click();
    await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();
  }

  await page.getByLabel('选择 节点一').check();
  await page.getByLabel('选择 节点二').check();
  await page.getByLabel('子空间名称').fill('研究子空间');
  await page.getByRole('button', { name: /创建子空间/ }).click();
  await expect(page.getByText('子空间已创建')).toBeVisible();
  await expect(page.getByLabel('画布节点 研究子空间')).toBeVisible();

  await page.reload();
  await page.getByRole('link', { name: '进入子空间' }).first().click();
  await expect(page.getByRole('button', { name: '节点一', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '节点二', exact: true })).toBeVisible();

  await page.getByRole('link', { name: '返回上级画布' }).click();
  await expect(page.getByLabel('画布节点 研究子空间')).toBeVisible();
});
