import { expect, test } from '@playwright/test';

function localDate(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

test('diary tags can be created, assigned, listed and used as filters', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1276, height: 1152 });
  const date = localDate();
  await page.goto('/workspace/journal');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('标签测试');
  await page.getByLabel('邮箱或手机号').fill(`diary-tag-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('DiaryTag88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '日记', exact: true }).click();

  await page.getByRole('button', { name: '标签', exact: true }).click();
  const tags = page.getByRole('list', { name: '按标签筛选' });
  await page.getByRole('button', { name: '新建标签' }).click();
  await page.getByRole('textbox', { name: '标签名称' }).fill('学习');
  await page.getByRole('button', { name: '创建标签' }).click();
  await tags.getByRole('button', { name: '学习', exact: true }).click();
  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('带标签日记');
  await page.getByLabel('日期', { exact: true }).fill(date);
  await page.getByRole('textbox', { name: '正文', exact: true }).fill('带标签的正文');
  await page.getByRole('button', { name: '添加标签', exact: true }).click();
  const picker = page.getByRole('form', { name: '选择标签' });
  await expect(picker.getByRole('button', { name: '学习' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('textbox', { name: '正文', exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByRole('button', { name: '移除标签 学习' })).toBeVisible();
  await page.getByRole('button', { name: '添加标签', exact: true }).click();
  await page.getByLabel('搜索或创建标签').fill('项目');
  await picker.getByRole('button', { name: '创建「项目」' }).click();
  await expect(page.getByRole('button', { name: '移除标签 项目' })).toBeVisible();
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();

  await tags.getByRole('button', { name: '全部' }).click();
  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('无标签日记');
  const current = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  current.setUTCMonth(current.getUTCMonth() - 1);
  const previousMonth = current.toISOString().slice(0, 10);
  await page.getByLabel('日期', { exact: true }).fill(previousMonth);
  await page.getByRole('textbox', { name: '正文', exact: true }).fill('另一篇正文');
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();

  const tagged = page.getByRole('button', { name: /带标签日记/ });
  const untagged = page.getByRole('button', { name: /无标签日记/ });
  await expect(tags.getByRole('button', { name: '学习', exact: true })).toHaveText('学习1');
  await expect(tags.getByRole('button', { name: '项目', exact: true })).toHaveText('项目1');
  const learning = tags.getByRole('button', { name: '学习', exact: true });
  await learning.click();
  const learningRow = tags.locator(':scope > li').filter({ has: page.getByRole('button', { name: '学习', exact: true }) });
  const learningEntries = learningRow.getByRole('list', { name: '日记列表' });
  await expect(learning).toHaveAttribute('aria-expanded', 'true');
  await expect(learningEntries.getByRole('button', { name: /带标签日记/ })).toBeVisible();
  expect((await learningEntries.boundingBox())!.y).toBeGreaterThan((await learning.boundingBox())!.y);
  await expect(tagged).toBeVisible();
  await expect(untagged).toHaveCount(0);
  await learning.click();
  await expect(learningEntries).toHaveCount(0);

  await tags.getByRole('button', { name: '全部' }).click();
  await tagged.click();
  await expect(page.getByLabel('日记预览')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('journal-tags.png') });
  await page.getByRole('button', { name: '日期', exact: true }).click();
  const dateList = page.getByRole('list', { name: '日记列表' });
  await expect(dateList).toHaveCount(1);
  await expect(dateList.getByRole('button').first()).toHaveAccessibleName(`带标签日记 · ${date}`);
  await expect(dateList.getByRole('button').last()).toHaveAccessibleName(`无标签日记 · ${previousMonth}`);
  await expect(page.getByLabel('日记预览')).toContainText('带标签的正文');
  await page.screenshot({ path: testInfo.outputPath('journal-date.png') });
  await page.getByRole('button', { name: '筛选日记' }).click();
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
  await page.getByRole('button', { name: '编辑正文' }).click();
  await page.getByRole('button', { name: '标签', exact: true }).click();
  await page.getByRole('button', { name: '管理标签 学习' }).click();
  await page.getByLabel('标签新名称').fill('深度学习');
  await page.getByRole('button', { name: '重命名' }).click();
  await expect(page.getByText('标签已重命名')).toBeVisible();
  await expect(page.getByRole('button', { name: '移除标签 深度学习' })).toBeVisible();
  await page.getByRole('button', { name: '删除标签' }).click();
  await expect(page.getByText('标签已删除，日记正文保留')).toBeVisible();
  await expect(page.getByRole('button', { name: '移除标签 深度学习' })).toHaveCount(0);
  await tags.getByRole('button', { name: '全部' }).click();
  await expect(page.getByRole('button', { name: /带标签日记/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '正文', exact: true })).toHaveText('带标签的正文');
});
