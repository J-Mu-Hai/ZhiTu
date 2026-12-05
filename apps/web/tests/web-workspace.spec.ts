import { expect, test } from '@playwright/test';

test('new workspace uses independent, durable left navigation', async ({ page }) => {
  const legacyRequests: string[] = [];
  page.on('request', (request) => {
    if (/^\/api\/(?!v1\/)/.test(new URL(request.url()).pathname)) legacyRequests.push(request.url());
  });
  await page.goto('/workspace');
  await expect(page).toHaveURL(/\/account\?next=workspace$/);
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('导航测试');
  await page.getByLabel('邮箱或手机号').fill(`navigation-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('NavigationTest99!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await expect(page).toHaveURL(/\/workspace\/home$/);
  await page.getByRole('link', { name: '个人设置', exact: true }).click();
  await page.getByLabel('默认首页').selectOption('week');
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByRole('status')).toHaveText('个人设置已保存');
  await page.getByRole('link', { name: '进入新版工作台' }).click();
  await expect(page.getByRole('button', { name: '每周' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '日记' }).click();
  await expect(page.getByText('暂无日记')).toBeVisible();
  await page.getByRole('button', { name: '收起主导航' }).click();
  await expect(page.getByRole('button', { name: '展开主导航' })).toBeEnabled();
  await expect(page.getByRole('button', { name: '收起页面侧栏' })).toBeEnabled();
  await page.getByRole('button', { name: '收起页面侧栏' }).click();
  await expect(page.getByRole('button', { name: '展开页面侧栏' })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole('button', { name: '展开主导航' })).toBeVisible();
  await expect(page.getByRole('button', { name: '展开页面侧栏' })).toBeVisible();
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '成长空间' }).click();
  await expect(page.getByRole('button', { name: '收起页面侧栏' })).toBeVisible();
  await page.getByRole('button', { name: '专注模式', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '主导航' })).toHaveCount(0);
  await page.getByRole('button', { name: '退出专注模式' }).click();
  await expect(page.getByRole('button', { name: '展开主导航' })).toBeVisible();
  expect(legacyRequests).toEqual([]);
});
