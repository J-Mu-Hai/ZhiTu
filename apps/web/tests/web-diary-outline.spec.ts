import { expect, test } from '@playwright/test';

function localDate(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

test('diary preview and outline follow Markdown headings but skip code fences', async ({ page }, testInfo) => {
  await page.goto('/workspace/journal');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('目录测试');
  await page.getByLabel('邮箱或手机号').fill(`outline-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('OutlineTest88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '日记', exact: true }).click();
  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('目录问题');
  await page.getByLabel('日期', { exact: true }).fill(localDate());
  await page.getByLabel('Markdown 正文').fill([
    '## 今天',
    '第一段。',
    '### 重复标题',
    '```md',
    '# 代码块里的标题',
    '```',
    '### 重复标题',
    '最后一段。',
  ].join('\n'));

  const outline = page.getByRole('complementary', { name: '日记目录' });
  await expect(outline.getByRole('button', { name: '今天', exact: true })).toBeVisible();
  await expect(outline.getByLabel('筛选日期')).toBeVisible();
  await expect(outline.getByRole('button', { name: '重复标题', exact: true })).toHaveCount(2);
  await expect(outline.getByRole('button', { name: '代码块里的标题', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: '预览正文' }).click();
  const preview = page.getByLabel('日记预览');
  await expect(preview.getByRole('heading', { name: '今天', exact: true })).toBeVisible();
  await expect(preview.getByRole('heading', { name: '重复标题', exact: true })).toHaveCount(2);
  await page.screenshot({ path: testInfo.outputPath('journal-desktop.png'), fullPage: true });
  await expect(preview.getByText('代码块里的标题')).toBeVisible();
  await outline.getByRole('button', { name: '重复标题', exact: true }).last().click();
  await expect(preview.getByRole('heading', { name: '重复标题', exact: true }).last()).toBeInViewport();

  await page.getByRole('button', { name: '编辑正文' }).click();
  await page.getByLabel('Markdown 正文').fill([
    '## 今天',
    '第一段。',
    '### 重复标题',
    '### 重复标题',
    '## 新增标题',
  ].join('\n'));
  await expect(outline.getByRole('button', { name: '新增标题', exact: true })).toBeVisible();
  await expect(outline.getByRole('button', { name: '今天', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath('journal-mobile.png'), fullPage: true });
});
