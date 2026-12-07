import { expect, test } from '@playwright/test';

test('new workspace uses independent, durable left navigation', async ({ page }, testInfo) => {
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
  await expect(page).toHaveURL(/\/workspace\/settings$/);
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible();
  const themeGroup = page.locator('details').filter({ hasText: '外观与主题' });
  await themeGroup.locator('summary').click();
  await expect(page.getByRole('radio', { name: '浅苔绿' })).toBeHidden();
  await themeGroup.locator('summary').click();
  await page.getByRole('radio', { name: '浅苔绿' }).check();
  await expect(page.locator('.web-workspace')).toHaveAttribute('data-theme', 'moss');
  await page.screenshot({ path: testInfo.outputPath('personal-settings-moss.png') });
  await page.getByLabel('默认首页').selectOption('week');
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByRole('status')).toHaveText('个人设置已保存');
  await page.reload();
  await expect(page.getByRole('radio', { name: '浅苔绿' })).toBeChecked();
  await page.getByRole('link', { name: '返回工作台' }).click();
  await expect(page.locator('.web-workspace')).toHaveAttribute('data-theme', 'moss');
  await expect(page.getByRole('button', { name: '每周' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '日记' }).click();
  await expect(page.getByText('暂无日记')).toBeVisible();

  /*
   * 进入日记不能让主导航“突然变大”。侧栏宽度、导航字号和行距在整站保持一致，
   * 只有日记的正文列与页面侧栏可以按截图变得宽一些。
   */
  const navMetrics = async () => page.locator('.web-workspace-sidebar').evaluate((sidebar) => {
    const nav = sidebar.querySelector('nav')!;
    const firstLink = nav.querySelector('a')!;
    const style = getComputedStyle(firstLink);
    return {
      width: Math.round(sidebar.getBoundingClientRect().width),
      gap: parseFloat(getComputedStyle(nav).rowGap),
      fontSize: style.fontSize,
      linkHeight: Math.round(firstLink.getBoundingClientRect().height),
    };
  });
  const journalNav = await navMetrics();
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '成长空间' }).click();
  await expect(page.getByRole('button', { name: '收起页面侧栏' })).toBeVisible();
  const spacesNav = await navMetrics();
  expect(journalNav).toEqual(spacesNav);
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
  await page.getByRole('link', { name: '个人设置', exact: true }).click();
  await page.getByLabel('收起主导航').uncheck();
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect(page.getByRole('button', { name: '收起主导航' })).toBeVisible();
  await page.getByRole('button', { name: '退出登录' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { name: '登录知途' })).toBeVisible();
  expect(legacyRequests).toEqual([]);
});
