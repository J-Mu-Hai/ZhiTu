import { expect, test } from '@playwright/test';

import { createPlanRefNode } from './support/canvas';

test('a canvas plan reference opens the live plan and protects it from deletion', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('引用测试');
  await page.getByLabel('邮箱或手机号').fill(`ref-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('PlanRef88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('引用空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  await page.getByRole('button', { name: '计划', exact: true }).click();
  await page.getByRole('button', { name: '新建计划' }).click();
  await page.getByLabel('计划标题').fill('被引用计划');
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已创建')).toBeVisible();

  await page.getByRole('button', { name: '画布', exact: true }).click();
  await createPlanRefNode(page, '被引用计划');
  await expect(page.getByText('计划引用 · 待执行')).toBeVisible();

  await page.getByLabel('画布节点 被引用计划').dblclick();
  await expect(page.getByLabel('计划标题')).toHaveValue('被引用计划');
  await page.getByLabel('状态').selectOption('in_progress');
  await page.getByRole('button', { name: '保存计划' }).click();
  await expect(page.getByText('计划已更新')).toBeVisible();

  await page.getByRole('button', { name: '画布', exact: true }).click();
  // 计划引用状态在卡片与详情里各有一处，这里只核对卡片上的那一行。
  await expect(page.getByLabel('画布节点 被引用计划').getByText('计划引用 · 进行中')).toBeVisible();

  // Deleting the referenced plan is refused while the node still points at it.
  await page.getByRole('button', { name: '计划', exact: true }).click();
  await page.getByRole('button', { name: '被引用计划' }).click();
  await page.getByRole('button', { name: '删除计划' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText('画布引用');

  await page.getByRole('button', { name: '画布', exact: true }).click();
  await page.getByRole('button', { name: '被引用计划 更多操作' }).click();
  await page.getByRole('menuitem', { name: '删除' }).click();
  await page.getByRole('button', { name: '确认删除所选' }).click();
  await expect(page.getByText('选中节点已删除')).toBeVisible();
  await expect(page.getByText('计划引用 · 进行中')).toHaveCount(0);

  await page.getByRole('button', { name: '计划', exact: true }).click();
  await page.getByRole('button', { name: '被引用计划' }).click();
  await page.getByRole('button', { name: '删除计划' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('计划已删除')).toBeVisible();
});
