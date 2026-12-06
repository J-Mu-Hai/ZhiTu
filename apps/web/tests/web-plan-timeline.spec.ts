import { expect, test } from '@playwright/test';

test('timeline derives bars from the same plan and supports scale changes', async ({ page }, testInfo) => {
  await page.goto('/workspace/home');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('时间线测试');
  await page.getByLabel('邮箱或手机号').fill(`timeline-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('PlanTime88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('季度研究');
  await page.getByRole('button', { name: '创建并打开' }).click();
  await page.getByRole('button', { name: '计划', exact: true }).click();

  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('季度目标');
  await page.getByLabel('开始日期').fill('2026-12-01');
  await page.getByLabel('结束日期').fill('2026-12-31');
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();

  await page.getByRole('button', { name: '时间线', exact: true }).click();
  const timeline = page.getByRole('list', { name: '计划时间线' });
  await expect(timeline.getByText('季度目标')).toBeVisible();
  await expect(timeline.getByLabel('季度目标 时间条')).toBeVisible();
  await expect(page.getByLabel('时间刻度').locator('time')).toHaveCount(5);
  await page.screenshot({ path: testInfo.outputPath('timeline-desktop.png'), fullPage: true });

  await page.getByRole('button', { name: '6 个月' }).click();
  await expect(timeline.getByLabel('季度目标 时间条')).toBeVisible();
  await page.getByRole('button', { name: '1 年' }).click();
  await expect(timeline.getByLabel('季度目标 时间条')).toBeVisible();
  await page.getByRole('button', { name: '3 个月' }).click();

  await page.getByRole('button', { name: '上一段' }).click();
  await expect(timeline.getByLabel('季度目标 时间条')).toHaveCount(0);
  await page.getByRole('button', { name: '回到今天' }).click();
  await expect(timeline.getByLabel('季度目标 时间条')).toBeVisible();

  // Editing the plan from the timeline immediately re-derives the position.
  await timeline.getByRole('button', { name: '季度目标' }).click();
  await page.getByLabel('开始日期').fill('2026-12-10');
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已更新')).toBeVisible();
  await expect(page.getByRole('list', { name: '计划时间线' }).getByText('季度目标')).toBeVisible();
});
