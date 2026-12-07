import { expect, test } from '@playwright/test';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nE8AAAAASUVORK5CYII=',
  'base64',
);

function localDate(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

test('an uploaded diary image is inserted as Markdown and renders after reload', async ({ page }) => {
  await page.goto('/workspace/journal');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('图片测试');
  await page.getByLabel('邮箱或手机号').fill(`diary-image-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('DiaryImage88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '日记', exact: true }).click();
  await page.getByRole('button', { name: '新建日记' }).click();
  await page.getByLabel('标题', { exact: true }).fill('图片日记');
  await page.getByLabel('日期', { exact: true }).fill(localDate());
  await page.getByRole('textbox', { name: '正文', exact: true }).fill('图片：');
  const editorTop = page.locator('.web-diary-document-bar');
  const initialTop = (await editorTop.boundingBox())!.y;

  await page.getByLabel('上传图片').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText('图片已插入')).toBeVisible();
  expect((await editorTop.boundingBox())!.y).toBe(initialTop);
  await expect(page.getByRole('textbox', { name: '正文', exact: true })).toHaveText(/!\[dot\.png\]\(\/api\/v1\/assets\/[^)]+\/download\)/);

  await expect(page.getByText('已保存', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '预览正文' }).click();
  const preview = page.getByLabel('日记预览');
  const image = preview.locator('img');
  await expect(image).toHaveAttribute('src', /\/api\/v1\/assets\/.+\/download/);
  await expect.poll(async () => image.evaluate((node) => (node as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  await page.reload();
  await page.getByRole('button', { name: /图片日记/ }).click();
  await expect(page.getByLabel('日记预览').locator('img')).toBeVisible();
});
