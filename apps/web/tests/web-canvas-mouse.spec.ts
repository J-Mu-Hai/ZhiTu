import { expect, test } from '@playwright/test';

import { clickEdgeBetween, connectNodes, groupSelection } from './support/canvas';

test('a mouse-only loop creates, connects, groups and reopens canvas content', async ({ page }) => {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('鼠标画布');
  await page.getByLabel('邮箱或手机号').fill(`mouse-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasMouse88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('鼠标空间');
  await page.getByRole('button', { name: '创建并打开' }).click();

  const board = await page.getByLabel('画布视野').boundingBox();
  expect(board).not.toBeNull();

  // Right-click on empty canvas: the new node uses the clicked board position.
  const firstPoint = { x: board!.x + 200, y: board!.y + 180 };
  await page.mouse.click(firstPoint.x, firstPoint.y, { button: 'right' });
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  await page.getByLabel('节点标题').fill('鼠标节点一');
  await page.getByRole('button', { name: '创建节点' }).click();
  const first = page.getByLabel('画布节点 鼠标节点一');
  await expect(first).toBeVisible();
  const firstBox = await first.boundingBox();
  expect(Math.abs(firstBox!.x - firstPoint.x)).toBeLessThan(8);
  expect(Math.abs(firstBox!.y - firstPoint.y)).toBeLessThan(8);

  const secondPoint = { x: board!.x + 480, y: board!.y + 380 };
  await page.mouse.click(secondPoint.x, secondPoint.y, { button: 'right' });
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  await page.getByLabel('节点标题').fill('鼠标节点二');
  await page.getByRole('button', { name: '创建节点' }).click();
  await expect(page.getByLabel('画布节点 鼠标节点二')).toBeVisible();

  // Drag from the connection handle to the other node.
  await connectNodes(page, '鼠标节点一', '鼠标节点二');
  await clickEdgeBetween(page, '鼠标节点一', '鼠标节点二');
  const editor = page.getByRole('dialog', { name: '编辑连线' });
  await editor.getByLabel('连线关系').selectOption('directed');
  await editor.getByLabel('连线标签').fill('鼠标关系');
  await editor.getByRole('button', { name: '保存连线' }).click();
  await expect(page.getByText('连线已更新')).toBeVisible();
  await expect(page.locator('.web-canvas-edges text')).toHaveText('鼠标关系');

  // Rubber-band selection with the visible selection tool, then group.
  await page.getByRole('button', { name: '框选模式' }).click();
  await page.mouse.move(board!.x + 120, board!.y + 100);
  await page.mouse.down();
  await page.mouse.move(board!.x + 860, board!.y + 460, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText('已选 2 个节点')).toBeVisible();
  await groupSelection(page, '鼠标子空间');
  await expect(page.getByLabel('画布节点 鼠标子空间')).toBeVisible();

  // Double-click enters the subspace; return and refresh, then re-enter.
  await page.getByLabel('画布节点 鼠标子空间').dblclick();
  await expect(page.getByRole('link', { name: '返回上级画布' })).toBeVisible();
  await expect(page.getByLabel('画布节点 鼠标节点一')).toBeVisible();
  await expect(page.getByLabel('画布节点 鼠标节点二')).toBeVisible();
  await expect(page.locator('.web-canvas-edge-line')).toHaveCount(1);
  await expect(page.locator('.web-canvas-edges text')).toHaveText('鼠标关系');

  await page.getByRole('link', { name: '返回上级画布' }).click();
  await expect(page.getByLabel('画布节点 鼠标子空间')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('画布节点 鼠标子空间')).toBeVisible();
  await page.getByLabel('画布节点 鼠标子空间').dblclick();
  await expect(page.getByLabel('画布节点 鼠标节点一')).toBeVisible();
  await expect(page.getByLabel('画布节点 鼠标节点二')).toBeVisible();
  await expect(page.locator('.web-canvas-edges text')).toHaveText('鼠标关系');
});
