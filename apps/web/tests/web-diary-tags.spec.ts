import { expect, test } from '@playwright/test';

function localDate(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

test('diary tags can be created, assigned, listed and used as filters', async ({ page }) => {
  const date = localDate();
  await page.goto('/workspace/journal');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('标签测试');
  await page.getByLabel('邮箱或手机号').fill(`diary-tag-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('DiaryTag88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '日记', exact: true }).click();

  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('带标签日记');
  await page.getByLabel('日期', { exact: true }).fill(date);
  await page.getByLabel('Markdown 正文').fill('带标签的正文');
  await page.getByLabel('新标签').fill('学习');
  await page.getByRole('button', { name: '添加标签' }).click();
  await expect(page.getByLabel('学习')).toBeChecked();
  await page.getByRole('button', { name: '保存日记' }).click();
  await expect(page.getByText('日记已保存')).toBeVisible();
  await expect(page.getByText('#学习')).toBeVisible();

  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('无标签日记');
  await page.getByLabel('日期', { exact: true }).fill(date);
  await page.getByLabel('Markdown 正文').fill('另一篇正文');
  await page.getByRole('button', { name: '保存日记' }).click();
  await expect(page.getByText('日记已保存')).toBeVisible();

  const tagged = page.getByRole('button', { name: /带标签日记/ });
  const untagged = page.getByRole('button', { name: /无标签日记/ });
  await page.getByLabel('按标签筛选').selectOption({ label: '学习' });
  await expect(tagged).toBeVisible();
  await expect(untagged).toHaveCount(0);

  await page.getByLabel('按标签筛选').selectOption({ label: '全部标签' });
  await page.getByLabel('搜索日记').fill('带标签');
  await page.getByRole('button', { name: '搜索' }).click();
  await expect(tagged).toBeVisible();
  await expect(untagged).toHaveCount(0);

  await page.getByLabel('搜索日记').fill('不存在的词');
  await page.getByRole('button', { name: '搜索' }).click();
  await expect(tagged).toHaveCount(0);
  await expect(untagged).toHaveCount(0);

  // Tag management: rename, then delete while keeping the diary text.
  await page.getByLabel('搜索日记').fill('带标签');
  await page.getByRole('button', { name: '搜索' }).click();
  await page.getByRole('button', { name: /带标签日记/ }).click();
  await page.getByLabel('管理标签').selectOption({ label: '学习' });
  await page.getByLabel('标签新名称').fill('深度学习');
  await page.getByRole('button', { name: '重命名' }).click();
  await expect(page.getByText('标签已重命名')).toBeVisible();
  await expect(page.getByLabel('深度学习')).toBeChecked();
  await page.getByRole('button', { name: '删除标签' }).click();
  await expect(page.getByText('标签已删除，日记正文保留')).toBeVisible();
  await expect(page.getByText('#深度学习')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /带标签日记/ })).toBeVisible();
  await expect(page.getByLabel('Markdown 正文')).toHaveValue('带标签的正文');
});
