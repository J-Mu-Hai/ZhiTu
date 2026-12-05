import { expect, test } from '@playwright/test';

test('rubber-band selection picks intersecting nodes and feeds grouping', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('框选测试');
  await page.getByLabel('邮箱或手机号').fill(`band-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasBand88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('框选空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  for (const title of ['节点一', '节点二']) {
    await page.getByRole('button', { name: '添加文本节点' }).click();
    await page.getByLabel('节点标题').fill(title);
    await page.getByRole('button', { name: '创建节点' }).click();
    await expect(page.getByLabel(`画布节点 ${title}`)).toBeVisible();
  }

  await page.getByRole('button', { name: '框选模式' }).click();
  const board = await page.getByLabel('画布', { exact: true }).boundingBox();
  expect(board).not.toBeNull();
  await page.mouse.move(board!.x + 10, board!.y + 10);
  await page.mouse.down();
  await page.mouse.move(board!.x + 620, board!.y + 300, { steps: 6 });
  await page.mouse.up();

  await expect(page.getByLabel('选择 节点一')).toBeChecked();
  await expect(page.getByLabel('选择 节点二')).toBeChecked();
  await page.getByLabel('子空间名称').fill('框选子空间');
  await page.getByRole('button', { name: /创建子空间（已选 2）/ }).click();
  await expect(page.getByText('子空间已创建')).toBeVisible();
  await expect(page.getByRole('link', { name: '进入子空间' }).first()).toBeVisible();
});
