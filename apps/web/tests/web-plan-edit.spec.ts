import { expect, test } from '@playwright/test';

/** Match the shell: a user-calendar date in the default Asia/Shanghai timezone. */
function shanghaiDate(offsetDays = 0): string {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

test('plan detail edits, version-protected delete and server date filters', async ({ page }, testInfo) => {
  const today = shanghaiDate();
  const tomorrow = shanghaiDate(1);
  await page.goto('/workspace/home');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('计划测试');
  await page.getByLabel('邮箱或手机号').fill(`plan-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('PlanEdit88!');
  await page.getByRole('button', { name: '创建账户' }).click();

  await page.getByRole('button', { name: '每日', exact: true }).click();
  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('今日计划');
  await page.getByLabel('开始日期').fill(today);
  await page.getByLabel('结束日期').fill(today);
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();
  const dayList = page.getByRole('list', { name: '计划列表' });
  await expect(dayList.getByText('今日计划')).toBeVisible();
  await expect(page.getByRole('heading', { name: '我的计划' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('home-desktop.png'), fullPage: true });

  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('未排期计划');
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();
  await page.getByRole('button', { name: '未排期', exact: true }).click();
  await expect(dayList.getByText('未排期计划')).toBeVisible();
  await expect(dayList.getByText('今日计划')).toHaveCount(0);

  await page.getByRole('button', { name: '每日', exact: true }).click();
  await page.getByRole('button', { name: '今日计划' }).click();
  await page.getByLabel('计划标题').fill('改期计划');
  await page.getByLabel('开始日期').fill(tomorrow);
  await page.getByLabel('结束日期').fill(tomorrow);
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已更新')).toBeVisible();
  await expect(dayList.getByText('改期计划')).toHaveCount(0);

  await page.getByRole('button', { name: '总体时间线' }).click();
  const timeline = page.getByRole('list', { name: '计划时间线' });
  await expect(timeline.getByText('改期计划')).toBeVisible();
  await page.getByRole('button', { name: '改期计划' }).click();
  await page.getByRole('button', { name: '删除计划' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('计划已删除')).toBeVisible();
  await expect(timeline.getByText('改期计划')).toHaveCount(0);
});
