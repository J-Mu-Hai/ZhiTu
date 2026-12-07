import { expect, test } from '@playwright/test';

function localDate(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

test('diary preview and outline follow Markdown headings but skip code fences', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1242, height: 1138 });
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
  await page.getByRole('textbox', { name: '正文', exact: true }).fill([
    '# 知途项目 · 个人思考',
    '## 今天',
    '今天重新梳理了项目方向，希望逐步构建一个适合长期记录的个人成长空间。',
    '### 重复标题',
    '```md',
    '# 代码块里的标题',
    '```',
    '### 重复标题',
    '记录、组织与计划之间应该能自然切换。',
    '## 技术架构',
    '### 数据库设计',
    '不同类型的记录通过清晰的关联保留上下文。',
    '### 页面设计',
    '正文应以阅读为主，并提供随时可用的目录。',
    '## 接下来的安排',
    ...Array.from({ length: 30 }, () => '记录下一个阶段的观察，也保留继续阅读所需的正文长度。\n'),
  ].join('\n'));

  const outline = page.getByRole('complementary', { name: '日记目录' });
  await outline.getByRole('button', { name: '筛选日记' }).click();
  await expect(outline.getByLabel('筛选日期')).toBeVisible();
  await outline.getByRole('button', { name: '目录', exact: true }).click();
  await expect(outline.getByRole('button', { name: '今天', exact: true })).toBeVisible();
  await expect(outline.getByRole('button', { name: '重复标题', exact: true })).toHaveCount(2);
  await expect(outline.getByRole('button', { name: '代码块里的标题', exact: true })).toHaveCount(0);
  await outline.getByRole('button', { name: '收起 今天' }).click();
  await expect(outline.getByRole('button', { name: '重复标题', exact: true })).toHaveCount(0);
  await outline.getByRole('button', { name: '展开 今天' }).click();
  await expect(outline.getByRole('button', { name: '重复标题', exact: true })).toHaveCount(2);

  await page.getByRole('button', { name: '预览正文' }).click();
  const preview = page.getByLabel('日记预览');
  await expect(preview.getByRole('heading', { name: '今天', exact: true })).toBeVisible();
  await expect(preview.getByRole('heading', { name: '重复标题', exact: true })).toHaveCount(2);
  await page.screenshot({ path: testInfo.outputPath('journal-desktop.png') });
  await expect(preview.getByText('代码块里的标题')).toBeVisible();
  await outline.getByRole('button', { name: '重复标题', exact: true }).last().click();
  await expect(preview.getByRole('heading', { name: '重复标题', exact: true }).last()).toBeInViewport();
  await expect(outline.getByRole('button', { name: '重复标题', exact: true }).last())
    .toHaveAttribute('aria-current', 'location');
  await preview.getByRole('heading', { name: '接下来的安排' }).evaluate((heading) => heading.scrollIntoView());
  await expect(outline.getByRole('button', { name: '接下来的安排' })).toHaveAttribute('aria-current', 'location');
  await outline.getByRole('button', { name: '返回文档顶部' }).click();
  await expect.poll(() => page.getByRole('main').evaluate((main) => main.scrollTop)).toBe(0);

  await page.getByRole('button', { name: '编辑正文' }).click();
  const body = page.getByRole('textbox', { name: '正文', exact: true });
  await body.press('Control+End');
  await body.press('Enter');
  await body.pressSequentially('## ');
  await page.keyboard.insertText('新增标题');
  await expect(outline.getByRole('button', { name: '新增标题', exact: true })).toBeVisible();
  await expect(outline.getByRole('button', { name: '今天', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath('journal-mobile.png'), fullPage: true });
});
