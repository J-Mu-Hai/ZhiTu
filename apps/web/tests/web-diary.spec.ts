import { expect, test } from '@playwright/test';

test('a Markdown diary can be created, restored, edited and deleted', async ({ page }) => {
  await page.goto('/workspace/journal');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('日记测试');
  await page.getByLabel('邮箱或手机号').fill(`diary-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('DiaryTest88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '日记', exact: true }).click();
  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('第一篇日记');
  await page.getByLabel('日期', { exact: true }).fill('2026-12-03');
  await page.getByLabel('Markdown 正文').fill('## 今天\n开始记录。');
  await page.getByRole('button', { name: '保存日记' }).click();
  await expect(page.getByText('日记已保存')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '第一篇日记 · 2026-12-03' }).click();
  await expect(page.getByLabel('Markdown 正文')).toHaveValue('## 今天\n开始记录。');
  await page.getByLabel('标题', { exact: true }).fill('更新后的日记');
  await page.getByRole('button', { name: '保存日记' }).click();
  await expect(page.getByRole('button', { name: '更新后的日记 · 2026-12-03' })).toBeVisible();
  await page.getByRole('button', { name: '删除日记' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('日记已删除')).toBeVisible();
  await page.reload();
  await expect(page.getByText('暂无日记')).toBeVisible();
});
