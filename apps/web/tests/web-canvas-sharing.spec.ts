import { expect, test } from '@playwright/test';

import { createTextNode } from './support/canvas';

test('shared content stays in sync while a copy is independent, and nodes can be deleted', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('共享内容测试');
  await page.getByLabel('邮箱或手机号').fill(`share-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasShare88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('共享空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  await createTextNode(page, '原节点');
  await page.getByLabel('文本内容').fill('共享正文');
  await page.getByRole('button', { name: '保存文本' }).click();
  await expect(page.getByText('文本节点已保存')).toBeVisible();

  await page.getByRole('button', { name: '引用同一内容' }).click();
  await expect(page.getByText('已创建共享同一内容的节点')).toBeVisible();
  await page.getByRole('button', { name: '原节点 引用', exact: true }).click();
  await expect(page.getByLabel('文本内容')).toHaveText('共享正文');
  await page.getByLabel('文本内容').fill('改后正文');
  await page.getByRole('button', { name: '保存文本' }).click();
  await page.getByRole('button', { name: '原节点', exact: true }).click();
  await expect(page.getByLabel('文本内容')).toHaveText('改后正文');

  await page.getByRole('button', { name: '复制为新节点' }).click();
  await expect(page.getByText('内容已复制为新节点')).toBeVisible();
  await page.getByRole('button', { name: '原节点 副本', exact: true }).click();
  await page.getByLabel('文本内容').fill('副本正文');
  await page.getByRole('button', { name: '保存文本' }).click();
  await page.getByRole('button', { name: '原节点', exact: true }).click();
  await expect(page.getByLabel('文本内容')).toHaveText('改后正文');

  await page.getByRole('button', { name: '原节点 副本', exact: true }).click();
  await page.getByRole('button', { name: '删除节点' }).click();
  await page.getByRole('button', { name: '确认删除节点' }).click();
  await expect(page.getByText('节点已删除')).toBeVisible();
  await expect(page.getByRole('button', { name: '原节点 副本', exact: true })).toHaveCount(0);

  // 画布使用文档 §5：共享同一份正文的两个节点，标题仍各自独立。
  await page.getByRole('button', { name: '原节点 引用', exact: true }).click();
  await page.getByRole('button', { name: '重命名节点' }).click();
  await page.getByLabel('节点新名称').fill('共享节点乙');
  await page.getByRole('button', { name: '保存名称' }).click();
  await expect(page.getByLabel('画布节点 共享节点乙')).toBeVisible();
  await expect(page.getByLabel('画布节点 原节点')).toBeVisible();
  await page.getByRole('button', { name: '原节点', exact: true }).click();
  await expect(page.getByLabel('文本内容')).toHaveText('改后正文');
});
