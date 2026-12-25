import { expect, test } from '@playwright/test';

import { createTextNode } from './support/canvas';

test('the canvas owns the viewport and panels do not move it', async ({ page }, testInfo) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('布局测试');
  await page.getByLabel('邮箱或手机号').fill(`layout-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasLayout88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('布局空间');
  await page.getByRole('button', { name: '创建并打开' }).click();
  await createTextNode(page, '布局节点');
  await page.getByRole('button', { name: '放大画布' }).click();
  await expect(page.getByLabel('当前缩放')).toHaveText('125%');
  await page.getByRole('button', { name: '恢复原始比例' }).click();
  await expect(page.getByLabel('当前缩放')).toHaveText('100%');

  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    await page.reload();
    await expect(page.getByLabel('画布节点 布局节点')).toBeVisible();

    // No permanent create, group or edge form sits above the artboard.
    await expect(page.getByLabel('节点标题')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '添加文本节点' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '添加连线' })).toHaveCount(0);

    const canvas = await page.getByLabel('画布视野').boundingBox();
    expect(canvas).not.toBeNull();
    expect(canvas!.y).toBeLessThan(115);
    expect(canvas!.height).toBeGreaterThan(size.height - 125);
    expect(canvas!.width).toBeGreaterThan(size.width * 0.6);

    const inspector = page.getByRole('complementary', { name: '节点详情' });
    await page.getByRole('button', { name: '布局节点', exact: true }).click();
    await expect(inspector).toBeVisible();
    const withPanel = await page.getByLabel('画布视野').boundingBox();
    expect(Math.round(withPanel!.x)).toBe(Math.round(canvas!.x));
    expect(Math.round(withPanel!.y)).toBe(Math.round(canvas!.y));
    expect(Math.round(withPanel!.height)).toBe(Math.round(canvas!.height));
    await page.screenshot({ path: testInfo.outputPath(`canvas-${size.width}.png`) });
    await page.getByRole('button', { name: '关闭节点详情' }).click();
    await expect(inspector).toHaveCount(0);
  }
});
