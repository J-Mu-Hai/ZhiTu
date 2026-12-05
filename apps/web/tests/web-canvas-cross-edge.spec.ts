import { expect, test } from '@playwright/test';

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

  for (const title of ['节点一', '节点二']) {
    await page.getByRole('button', { name: '添加文本节点' }).click();
    await page.getByLabel('节点标题').fill(title);
    await page.getByRole('button', { name: '创建节点' }).click();
    await expect(page.getByLabel(`画布节点 ${title}`)).toBeVisible();
  }

  await page.getByLabel('选择 节点二').check();
  await page.getByLabel('子空间名称').fill('远程子空间');
  await page.getByRole('button', { name: /创建子空间/ }).click();
  await expect(page.getByText('子空间已创建')).toBeVisible();

  await page.getByLabel('连线起点').selectOption({ label: '节点一' });
  await page.getByLabel('连线终点').selectOption({ label: '节点二' });
  await page.getByLabel('连线标签').fill('跨层关联');
  await page.getByRole('button', { name: '添加连线' }).click();

  const edgeList = page.getByRole('list', { name: '画布连线' });
  await expect(edgeList.getByText('跨层关联')).toBeVisible();
  await expect(edgeList.getByText('其他画布')).toBeVisible();
  await expect(edgeList.getByRole('link', { name: '定位' })).toBeVisible();

  await page.getByLabel('连线标签 节点一 → 节点二').fill('改后的关联');
  await page.getByLabel('连线关系 节点一 → 节点二').selectOption('directed');
  await page.getByRole('button', { name: '保存连线' }).click();
  await expect(page.getByText('连线已更新')).toBeVisible();
  await expect(edgeList.getByText('改后的关联')).toBeVisible();

  // Locating the remote endpoint opens the child canvas that holds it.
  await edgeList.getByRole('link', { name: '定位' }).click();
  await expect(page.getByRole('link', { name: '返回上级画布' })).toBeVisible();
  await expect(page.getByLabel('画布节点 节点二')).toBeVisible();
});
