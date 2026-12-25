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

test('home defaults, cross-period rescheduling and task deletion', async ({ page }, testInfo) => {
  const today = shanghaiDate();
  const tomorrow = shanghaiDate(1);
  await page.goto('/workspace/home');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('计划测试');
  await page.getByLabel('邮箱或手机号').fill(`plan-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('PlanEdit88!');
  await page.getByRole('button', { name: '创建账户' }).click();

  const views = page.locator('.web-workspace-header').getByRole('group', { name: '计划视图' });
  await views.getByRole('button', { name: '每日', exact: true }).click();
  await expect(views.getByRole('button', { pressed: true })).toHaveText('每日');
  const editor = page.getByRole('dialog');
  const schedule = editor.getByRole('combobox', { name: '时间安排' });
  await page.getByRole('button', { name: '新建任务' }).click();
  await expect(schedule).toHaveValue('day');
  await editor.getByLabel('任务名称').fill('今日计划');
  await editor.getByRole('button', { name: '创建任务' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();
  const dayList = page.getByRole('list', { name: '计划列表' });
  await expect(dayList.getByText('今日计划')).toBeVisible();
  await expect(page.getByRole('heading', { name: '我的计划' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('home-desktop.png'), fullPage: true });
  const week = page.getByRole('group', { name: '本周日期' });
  const weekTop = (await week.boundingBox())!.y;
  await expect(page.locator('.plan-landscape')).toHaveCount(0);
  await expect(week.getByRole('button')).toHaveCount(7);
  await week.getByRole('button', { pressed: false }).first().click();
  await expect(dayList.getByText('今日计划')).toHaveCount(0);
  expect((await week.boundingBox())!.y).toBe(weekTop);
  await week.getByRole('button', { name: today }).click();
  await expect(dayList.getByText('今日计划')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('home-phone.png'), fullPage: true, animations: 'disabled' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1440, height: 960 });

  await page.getByRole('button', { name: '时间线', exact: true }).click();
  await page.getByRole('button', { name: '新建任务' }).click();
  await expect(schedule).toHaveValue('unscheduled');
  await editor.getByLabel('任务名称').fill('未排期计划');
  await editor.getByRole('button', { name: '创建任务' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();
  const history = page.getByRole('list', { name: '计划时间线' });
  await expect(history.getByText('未排期计划')).toBeVisible();
  await expect(history.getByText('今日计划')).toBeVisible();
  await page.getByRole('button', { name: '未排期', exact: true }).click();
  await expect(history.getByText('今日计划')).toHaveCount(0);
  await history.getByRole('button', { name: '标记完成' }).click();
  await expect(history.getByRole('listitem').filter({hasText:'未排期计划'})).toHaveAttribute('title', /完成历时/);
  await page.reload();
  await page.getByRole('button',{name:'时间线',exact:true}).click();
  await expect(history.getByRole('listitem').filter({hasText:'未排期计划'})).toHaveAttribute('title', /完成历时/);
  await page.screenshot({path:testInfo.outputPath('home-timeline.png'), animations: 'disabled'});

  await page.getByRole('button', { name: '每日', exact: true }).click();
  await page.getByRole('button', { name: '今日计划' }).click();
  await editor.getByLabel('任务名称').fill('改期计划');
  await schedule.selectOption('custom');
  await editor.getByLabel('开始日期').fill(today);
  await editor.getByLabel('结束日期').fill(tomorrow);
  await editor.getByRole('button', { name: '保存修改' }).click();
  await expect(page.getByText('计划已更新')).toBeVisible();
  await expect(dayList.getByText('改期计划')).toHaveCount(0);

  await expect(page.getByRole('button', { name: '总体时间线' })).toHaveCount(0);
  await page.getByRole('button', { name: '每周', exact: true }).click();
  await expect(dayList.getByText('改期计划')).toBeVisible();
  await expect(dayList.getByText('跨日')).toBeVisible();
  await page.getByRole('button', { name: '每月', exact: true }).click();
  await expect(dayList.getByText('改期计划')).toBeVisible();
  await page.getByRole('button', { name: '改期计划' }).click();
  await page.getByRole('button', { name: '删除任务' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('计划已删除')).toBeVisible();
  await expect(dayList.getByText('改期计划')).toHaveCount(0);

  await page.getByRole('button', { name: '下一段' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '新建任务' }).click();
  await schedule.selectOption('custom');
  const next = new Date(today.slice(0, 7) + '-01T00:00:00Z');
  next.setUTCMonth(next.getUTCMonth()+1);
  await expect(editor.getByLabel('开始日期')).toHaveValue(next.toISOString().slice(0,10));
  next.setUTCMonth(next.getUTCMonth()+1,0);
  await expect(editor.getByLabel('结束日期')).toHaveValue(next.toISOString().slice(0,10));
  const box = (await editor.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath('task-editor-mobile.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '新建任务' })).toBeFocused();
});
