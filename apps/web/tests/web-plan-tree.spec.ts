import { expect, test } from '@playwright/test';

function shanghaiDate(offsetDays = 0): string {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

test('plan hierarchy, state, prerequisites and date navigation', async ({ page }) => {
  const today = shanghaiDate();
  await page.goto('/workspace/home');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('计划树测试');
  await page.getByLabel('邮箱或手机号').fill(`tree-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('PlanTree88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('button', { name: '每日', exact: true }).click();

  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('长期目标');
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();

  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('今日事项');
  await page.getByLabel('开始日期').fill(today);
  await page.getByLabel('结束日期').fill(today);
  await page.getByLabel('上级计划').selectOption({ label: '长期目标' });
  await page.getByLabel('优先级').selectOption('high');
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();

  const list = page.getByRole('list', { name: '计划列表' });
  const childRow = list.getByRole('listitem').filter({ hasText: '今日事项' });
  await expect(childRow).toBeVisible();
  // The ancestor is shown as context, never as a task due today.
  const rootRow = list.getByRole('listitem').filter({ hasText: '长期目标' });
  await expect(rootRow.getByText('层级')).toBeVisible();

  for (const title of ['前置任务', '后续任务']) {
    await page.getByRole('button', { name: '新建计划' }).click();
    await page.getByLabel('计划标题').fill(title);
    await page.getByLabel('开始日期').fill(today);
    await page.getByLabel('结束日期').fill(today);
    await page.getByRole('button', { name: '保存计划' }).click();
    await expect(page.getByText('计划已创建')).toBeVisible();
  }

  await page.getByRole('button', { name: '后续任务' }).click();
  await page.getByLabel('关联计划').selectOption({ label: '前置任务' });
  await page.getByRole('button', { name: '添加前置' }).click();
  await expect(page.getByText('前置依赖已添加')).toBeVisible();
  await page.getByRole('button', { name: '取消编辑' }).click();

  const followRow = page.getByRole('list', { name: '计划列表' })
    .getByRole('listitem').filter({ hasText: '后续任务' });
  await expect(followRow.getByText('前置未完成')).toBeVisible();
  // The derived graph names the direction and the unmet prerequisite.
  await expect(page.getByText('后续任务：前置未完成')).toBeVisible();

  const prerequisiteRow = page.getByRole('list', { name: '计划列表' })
    .getByRole('listitem').filter({ hasText: '前置任务' });
  await prerequisiteRow.getByRole('button', { name: '标记完成' }).click();
  await expect(page.getByText('计划状态已更新')).toBeVisible();
  await expect(followRow.getByText('前置未完成')).toHaveCount(0);
  await expect(page.getByText('后续任务：可并行推进')).toBeVisible();

  await followRow.getByRole('button', { name: '标记完成' }).click();
  await expect(followRow.getByText('已完成')).toBeVisible();
  await followRow.getByRole('button', { name: '重新打开' }).click();
  await expect(followRow.getByText('待执行')).toBeVisible();

  await page.getByRole('button', { name: '每周', exact: true }).click();
  await expect(page.getByRole('button', { name: '下一段' })).toBeVisible();
  await page.getByRole('button', { name: '下一段' }).click();
  await expect(page.getByRole('button', { name: '回到今天' })).toBeVisible();
  await page.getByRole('button', { name: '回到今天' }).click();
  await expect(page.getByRole('list', { name: '计划列表' }).getByText('今日事项')).toBeVisible();

  // A delay propagates to the direct and indirect dependents in the graph.
  await page.getByRole('button', { name: '每月', exact: true }).click();
  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('延期计划');
  await page.getByLabel('开始日期').fill(shanghaiDate(-1));
  await page.getByLabel('结束日期').fill(shanghaiDate(-1));
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();

  await page.getByRole('button', { name: '每日', exact: true }).click();
  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('受影响的后续');
  await page.getByLabel('开始日期').fill(today);
  await page.getByLabel('结束日期').fill(today);
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();
  await page.getByRole('button', { name: '受影响的后续' }).click();
  await page.getByLabel('关联计划').selectOption({ label: '延期计划' });
  await page.getByRole('button', { name: '添加前置' }).click();
  await expect(page.getByText('前置依赖已添加')).toBeVisible();
  await expect(page.getByText('延期计划：已延期')).toBeVisible();
  await expect(page.getByText('受影响的后续：前置未完成，受延期影响')).toBeVisible();
  await expect(page.getByRole('img', { name: '计划依赖箭头' })).toBeVisible();
});
