import { expect, test } from '@playwright/test';

test('spaces can be archived, restored and deleted only when empty', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('空间管理测试');
  await page.getByLabel('邮箱或手机号').fill(`space-manage-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('SpaceManage88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();

  async function createSpace(name: string) {
    await page.getByRole('button', { name: '新建空间' }).click();
    await page.getByLabel('空间名称').fill(name);
    await page.getByRole('button', { name: '创建并打开' }).click();
    await page.getByRole('link', { name: '返回成长空间' }).click();
  }

  const spaceList = page.getByRole('list', { name: '空间列表' });
  await createSpace('可归档空间');
  const archivable = spaceList.getByRole('listitem').filter({ hasText: '可归档空间' });
  await archivable.getByRole('button', { name: '归档' }).click();
  await expect(archivable).toHaveCount(0);

  await page.getByLabel('空间状态').selectOption({ label: '已归档' });
  await expect(spaceList.getByRole('listitem').filter({ hasText: '可归档空间' })).toBeVisible();
  await spaceList.getByRole('listitem').filter({ hasText: '可归档空间' })
    .getByRole('button', { name: '恢复' }).click();
  await expect(spaceList.getByRole('listitem').filter({ hasText: '可归档空间' })).toHaveCount(0);

  await page.getByLabel('空间状态').selectOption({ label: '活跃' });
  const emptySpace = spaceList.getByRole('listitem').filter({ hasText: '可归档空间' });
  await emptySpace.getByRole('button', { name: '删除' }).click();
  await emptySpace.getByRole('button', { name: '确认删除' }).click();
  await expect(emptySpace).toHaveCount(0);

  await createSpace('非空空间');
  await page.getByRole('link', { name: '非空空间', exact: true }).click();
  await page.getByRole('button', { name: '添加文本节点' }).click();
  await page.getByLabel('节点标题').fill('保留节点');
  await page.getByRole('button', { name: '创建节点' }).click();
  await expect(page.getByRole('button', { name: '保留节点', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '返回成长空间' }).click();
  const nonEmpty = spaceList.getByRole('listitem').filter({ hasText: '非空空间' });
  await nonEmpty.getByRole('button', { name: '删除' }).click();
  await nonEmpty.getByRole('button', { name: '确认删除' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText('空间里仍有节点或计划');
  await expect(nonEmpty).toBeVisible();
});
