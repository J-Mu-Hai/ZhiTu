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
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: '正文', exact: true }).fill('第一段。\n自动追加的一段。');
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: `自动保存日记 · ${date}` }).click();
  await page.getByRole('button', { name: '编辑正文' }).click();
  const body = page.getByRole('textbox', { name: '正文', exact: true });
  await expect(body).toContainText('自动追加的一段。');
  const title = page.getByLabel('标题', { exact: true });
  await title.focus();
  await expect(title).toHaveCSS('outline-style', 'none');
  await expect(title).toHaveCSS('border-top-width', '0px');
  const bar = page.locator('.web-diary-document-bar');
  const toolbar = page.getByRole('group', { name: '文档工具栏' });
  const before = [(await bar.boundingBox())!.y, (await toolbar.boundingBox())!.y];
  await body.fill(Array.from({ length: 70 }, (_, index) => `正文第 ${index + 1} 行。`).join('\n'));
  await body.press('Control+End');
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect([(await bar.boundingBox())!.y, (await toolbar.boundingBox())!.y]).toEqual(before);
  await page.route('**/api/v1/diaries/*', (route) => route.request().method() === 'PATCH'
    ? route.abort() : route.continue(), { times: 1 });
  await body.fill('验证工具栏');
  await body.press('Control+a');
  await page.getByRole('button', { name: '下划线' }).click();
  await expect(body).toHaveText('++验证工具栏++');
  await expect(page.getByText('保存失败', { exact: true })).toBeVisible();
  await expect(body).toHaveText('++验证工具栏++');
  await page.keyboard.press('Control+s');
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '预览正文' }).click();
  await expect(page.getByLabel('日记预览').locator('u')).toHaveText('验证工具栏');
});
