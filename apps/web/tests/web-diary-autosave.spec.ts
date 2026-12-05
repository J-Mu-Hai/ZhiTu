import { expect, test } from '@playwright/test';

function localDate(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

test('editing a saved diary autosaves without pressing the save button', async ({ page }) => {
  const date = localDate();
  await page.goto('/workspace/journal');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('自动保存测试');
  await page.getByLabel('邮箱或手机号').fill(`autosave-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('AutoSave88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '日记', exact: true }).click();
  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('自动保存日记');
  await page.getByLabel('日期', { exact: true }).fill(date);
  await page.getByRole('textbox', { name: '正文', exact: true }).fill('第一段。');
  await page.getByRole('button', { name: '保存日记' }).click();
  await expect(page.getByText('日记已保存')).toBeVisible();

  await page.getByRole('textbox', { name: '正文', exact: true }).fill('第一段。\n自动追加的一段。');
  await expect(page.getByText('已自动保存')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: `自动保存日记 · ${date}` }).click();
  await page.getByRole('button', { name: '编辑正文' }).click();
  await expect(page.getByRole('textbox', { name: '正文', exact: true })).toContainText('自动追加的一段。');
});
