import { expect, test } from '@playwright/test';

/**
 * ZT-034 新建即落节点。
 *
 * 以前点「文本节点」先弹一个必填标题的表单，用户得先想名字才能看到卡片。
 * 现在点完直接落一张标准尺寸的「无标题」卡片并进入详情，正文写出来后标题自动取首行。
 */
test('a new text node lands immediately and takes its title from the first line', async ({ page }, testInfo) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('新建流程');
  await page.getByLabel('邮箱或手机号').fill(`quick-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasQuick88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('新建流程空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  const board = (await page.getByLabel('画布视野').boundingBox())!;
  await page.mouse.click(board.x + 260, board.y + 240);
  await page.getByRole('menuitem', { name: '文本节点' }).click();

  // 不弹标题表单：卡片当场出现，详情编辑器同时打开。
  await expect(page.getByLabel('节点标题')).toHaveCount(0);
  const card = page.getByLabel('画布节点 无标题');
  await expect(card).toBeVisible();
  const detail = page.getByRole('complementary', { name: '节点详情' });
  await expect(detail).toBeVisible();
  await expect(detail.getByRole('textbox', { name: '文本内容' })).toBeVisible();

  // 标准尺寸：写死一个下限即可，重点是「不随标题长短变形」。
  const box = (await card.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(240);
  expect(box.height).toBeGreaterThanOrEqual(160);

  // 未命名文档的目录摘要来自正文，显式标题独立保存。
  const body = detail.getByRole('textbox', { name: '文本内容' });
  await body.pressSequentially('## 产品构想');
  await expect(page.getByText('文本节点已保存')).toBeVisible();
  await expect(page.getByLabel('画布节点 产品构想')).toBeVisible();
  await expect(page.getByLabel('画布节点 无标题')).toHaveCount(0);
  const title = detail.getByRole('textbox', { name: '标题（选填）' });
  await expect(title).toHaveValue('');
  await title.fill('独立标题');
  await expect(page.getByLabel('画布节点 独立标题')).toBeVisible();
  await title.fill('');
  await expect(page.getByLabel('画布节点 产品构想')).toBeVisible();

  // 关掉详情后，双击卡片回到详情编辑；单击仍只负责选中（多选与连线靠它）。
  await page.getByRole('button', { name: '关闭节点详情' }).click();
  await expect(detail).toHaveCount(0);
  await page.getByLabel('画布节点 产品构想').locator('strong').dblclick();
  await expect(page.getByRole('complementary', { name: '节点详情' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '文本内容' })).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath('quick-create.png') });
});
