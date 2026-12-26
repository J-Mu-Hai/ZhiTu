import { expect, test } from '@playwright/test';

test('manual memories keep attributes, sources, filters and status', async ({ page }) => {
  await page.goto('/workspace/home');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('记忆测试');
  await page.getByLabel('邮箱或手机号').fill(`memory-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('MemoryFlow88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('button', { name: '每日', exact: true }).click();
  await page.getByRole('button', { name: '新建任务' }).click();
  await page.getByLabel('任务名称').fill('来源计划');
  await page.getByRole('button', { name: '创建任务' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();

  await page.getByRole('link', { name: '知识库', exact: true }).click();
  await page.getByRole('button', { name: '历史记忆' }).click();
  await page.getByRole('button', { name: '新建记忆' }).click();
  await page.getByLabel('记忆类别').fill('习惯');
  await page.getByLabel('记忆标题').fill('上午更适合写作');
  await page.getByLabel('记忆正文').fill('过去三个月里，上午的专注度更高。');
  await page.getByLabel('认知类型').selectOption('self_report');
  await page.getByLabel('重要程度').selectOption('4');
  await page.getByLabel('置信度').fill('0.7');
  await page.getByRole('button', { name: '保存记忆' }).click();
  await expect(page.getByText('记忆已保存')).toBeVisible();
  await expect(page.getByRole('list', { name: '记忆列表' }).getByText('上午更适合写作')).toBeVisible();

  await page.getByLabel('来源类型').selectOption('plan');
  await page.getByLabel('来源资源').selectOption({ label: '来源计划' });
  await page.getByRole('button', { name: '添加来源' }).click();
  await expect(page.getByText('来源已关联')).toBeVisible();
  const sourceList = page.getByRole('list', { name: '来源列表' });
  await expect(sourceList.getByText('计划：来源计划')).toBeVisible();
  await expect(sourceList.getByRole('link', { name: '查看来源' })).toBeVisible();
  const planHref = await sourceList.getByRole('link', { name: '查看来源' }).getAttribute('href');
  const sourcePage = await page.context().newPage();
  await sourcePage.goto(planHref!);
  await expect(sourcePage.getByLabel('计划标题')).toHaveValue('来源计划');
  await sourcePage.close();

  await page.getByLabel('来源类型').selectOption('manual');
  await page.getByLabel('来源说明').fill('当时口头确认');
  await page.getByRole('button', { name: '添加来源' }).click();
  await expect(sourceList.getByText('手工记录：当时口头确认')).toBeVisible();

  await page.getByLabel('记忆标题').fill('上午更适合深度写作');
  await page.getByRole('button', { name: '保存记忆' }).click();
  await expect(page.getByText('记忆已更新')).toBeVisible();
  await expect(page.getByRole('list', { name: '记忆列表' }).getByText('上午更适合深度写作')).toBeVisible();

  await page.getByRole('button', { name: '停用记忆' }).click();
  await expect(page.getByText('记忆已停用')).toBeVisible();
  await page.getByLabel('按状态筛选').selectOption('inactive');
  await expect(page.getByRole('list', { name: '记忆列表' }).getByText('上午更适合深度写作')).toBeVisible();
  await page.getByLabel('按状态筛选').selectOption({ label: '全部' });
  await page.getByRole('button', { name: '上午更适合深度写作' }).click();
  await page.getByRole('button', { name: '启用记忆' }).click();
  await expect(page.getByText('记忆已启用')).toBeVisible();

  await page.getByRole('button', { name: '移除来源' }).first().click();
  await expect(page.getByText('来源关联已移除')).toBeVisible();
  await expect(sourceList.getByText('计划：来源计划')).toHaveCount(0);

  await page.getByRole('button', { name: '删除记忆' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('记忆已删除')).toBeVisible();
  await expect(page.getByRole('list', { name: '记忆列表' }).getByText('上午更适合深度写作')).toHaveCount(0);
});
