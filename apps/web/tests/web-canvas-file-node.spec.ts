import { expect, test } from '@playwright/test';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nE8AAAAASUVORK5CYII=',
  'base64',
);
const PDF = Buffer.from('%PDF-1.4\n%%EOF\n');

test('image and file nodes reference private assets and render on the canvas', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('文件节点测试');
  await page.getByLabel('邮箱或手机号').fill(`file-node-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('FileNode88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('文件空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  await page.getByRole('button', { name: '画布更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '新建节点' }).click();
  await expect(page.getByRole('menuitem', { name: '图片…' })).toBeVisible();
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: '图片…' }).click();
  await (await picker).setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText('文件节点已添加')).toBeVisible();
  const imageCard = page.locator('[aria-label="画布节点 dot.png"]');
  await expect(imageCard.locator('img')).toBeVisible();
  await expect.poll(async () => imageCard.locator('img').evaluate((node) => (node as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  /*
   * 图片卡的饱满度：卡片按标准尺寸落位，画面铺满头部以下的整块区域（cover），
   * 不再像旧版那样在 220×160 的小卡里留一圈白边。
   */
  const cardBox = (await imageCard.boundingBox())!;
  const imageBox = (await imageCard.locator('img').boundingBox())!;
  expect(cardBox.width).toBeGreaterThanOrEqual(300);
  expect(imageBox.width / cardBox.width).toBeGreaterThan(0.9);
  expect(imageBox.height / cardBox.height).toBeGreaterThan(0.75);
  await expect(imageCard.locator('img')).toHaveCSS('object-fit', 'cover');
  await imageCard.dblclick();
  await expect(page.getByRole('dialog', { name: '图片预览' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: '图片预览' }).locator('img')).toBeVisible();
  await page.getByRole('button', { name: '关闭预览' }).click();
  await expect(page.getByRole('dialog', { name: '图片预览' })).toHaveCount(0);

  await page.getByLabel('上传节点文件').setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: PDF });
  await expect(page.getByText('文件节点已添加')).toBeVisible();
  const fileCard = page.locator('[aria-label="画布节点 doc.pdf"]');
  await expect(fileCard.getByText('下载文件')).toBeVisible();

  const viewport = page.getByLabel('画布视野');
  await viewport.hover({ position: { x: 8, y: 8 } });
  await page.mouse.wheel(0, 1600);
  await expect(viewport).toHaveAttribute('data-overview', 'true');
  await expect(imageCard.locator('img')).toBeVisible();
  await expect(fileCard.getByText('文件', { exact: true })).toBeVisible();
});
