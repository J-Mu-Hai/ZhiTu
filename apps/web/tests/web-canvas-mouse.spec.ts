import { expect, test } from '@playwright/test';

import { clickEdgeBetween, groupSelection, renameFromInspector } from './support/canvas';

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
  const viewport = page.getByLabel('画布视野');
  const surface = page.locator('.web-canvas-board');
  const before = await surface.evaluate(el => el.style.transform);
  await viewport.dispatchEvent('wheel', {deltaX: 26, deltaY: 37});
  await expect(surface).toHaveCSS('transform', 'matrix(1, 0, 0, 1, -26, -37)');
  await viewport.dispatchEvent('wheel', {deltaX: -26, deltaY: -37});
  await expect.poll(()=>surface.evaluate(el=>el.style.transform)).toBe(before);

  // A click on empty canvas: the new node uses the clicked board position.
  const firstPoint = { x: board!.x + 200, y: board!.y + 180 };
  await page.mouse.click(firstPoint.x, firstPoint.y);
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  // 直接落「无标题」卡片并进入详情，标题在这里补。
  await renameFromInspector(page, '鼠标节点一');
  const first = page.getByLabel('画布节点 鼠标节点一');
  await expect(first).toBeVisible();
  const firstBox = await first.boundingBox();
  expect(Math.abs(firstBox!.x - firstPoint.x)).toBeLessThan(8);
  expect(Math.abs(firstBox!.y - firstPoint.y)).toBeLessThan(8);

  // 空白点必须真的在卡片外：ZT-034 之后新建卡片是 320×260，原来那个点会落进第一张卡里。
  const secondPoint = { x: board!.x + 640, y: board!.y + 540 };
  await page.getByRole('button', { name: '关闭节点详情' }).click();
  await first.locator('strong').click();
  await page.mouse.click(secondPoint.x, secondPoint.y);
  // 等选中态真的落下来再断言：否则「菜单还没渲染」会被当成「没有菜单」，
  // 下一次点击反而会先把它关掉，调用方就永远等不到那个菜单项。
  await expect(first).toHaveAttribute('data-selected', 'false');
  await expect(page.getByRole('menu', { name: '新建内容' })).toHaveCount(0);
  await page.mouse.click(secondPoint.x, secondPoint.y);
  await expect(page.getByRole('menu', { name: '新建内容' })).toBeVisible();
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  await renameFromInspector(page, '鼠标节点二');
  await expect(page.getByLabel('画布节点 鼠标节点二')).toBeVisible();

  await page.getByRole('button', { name: '关闭节点详情' }).click();
  await first.locator('strong').click({ button: 'right' });
  await page.mouse.move(board!.x + 470, board!.y + 160);
  await expect(page.locator('.web-canvas-connect-draft')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.web-canvas-connect-draft')).toHaveCount(0);
  await first.locator('strong').hover();
  await page.mouse.down({button:'right'});
  await expect(page.getByText(/松开删除节点/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up({button:'right'});
  await expect(first).toBeVisible();
  // 右键按住从一个节点拖到另一个节点：松手就是一条连线。
  const fromBox = (await first.boundingBox())!;
  const toBox = (await page.getByLabel('画布节点 鼠标节点二').boundingBox())!;
  await page.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(toBox.x + toBox.width / 2, toBox.y + toBox.height / 2, { steps: 10 });
  await page.mouse.up({ button: 'right' });
  await expect(page.getByText('连线已创建')).toBeVisible();
  await clickEdgeBetween(page, '鼠标节点一', '鼠标节点二');
  const editor = page.getByRole('dialog', { name: '编辑连线' });
  await editor.getByLabel('连线关系').selectOption('directed');
  await editor.getByLabel('线型').selectOption('dashed');
  await editor.getByLabel('连线标签').fill('鼠标关系');
  await editor.getByRole('button', { name: '保存连线' }).click();
  await expect(page.getByText('连线已更新')).toBeVisible();
  await expect(page.locator('.web-canvas-edges text')).toHaveText('鼠标关系');

  await expect(page.getByRole('group', { name: '画布工具' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '放大', exact: true })).toHaveCount(0);
  await page.mouse.move(board!.x + 120, board!.y + 100);
  await page.mouse.down();
  // 框住两张卡：ZT-034 之后卡片是 320×260，第二张落在 (640,540)，原来的框只罩得住一张。
  await page.mouse.move(board!.x + 1060, board!.y + 830, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText('已选 2 个节点')).toBeVisible();
  await groupSelection(page, '鼠标子空间');
  await expect(page.getByLabel('画布节点 鼠标子空间')).toBeVisible();

  // Double-click enters the subspace; return and refresh, then re-enter.
  await page.getByLabel('画布节点 鼠标子空间').locator('strong').dblclick();
  await expect(page.getByRole('dialog', { name: '子空间画布' })).toBeVisible();
  await expect(page.getByRole('link', { name: '返回上级画布' })).toBeVisible();
  await expect(page.getByLabel('画布节点 鼠标节点一')).toBeVisible();
  await expect(page.getByLabel('画布节点 鼠标节点二')).toBeVisible();
  await expect(page.locator('.web-canvas-edge-line')).toHaveCount(1);
  await expect(page.locator('.web-canvas-edge[data-dashed="true"]')).toHaveCount(1);
  await expect(page.locator('.web-canvas-edges text')).toHaveText('鼠标关系');

  await page.getByRole('link', { name: '返回上级画布' }).click();
  await expect(page.getByLabel('画布节点 鼠标子空间')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('画布节点 鼠标子空间')).toBeVisible();
  await page.getByLabel('画布节点 鼠标子空间').locator('strong').dblclick();
  await expect(page.getByLabel('画布节点 鼠标节点一')).toBeVisible();
  await expect(page.getByLabel('画布节点 鼠标节点二')).toBeVisible();
  await expect(page.locator('.web-canvas-edges text')).toHaveText('鼠标关系');

  // Esc 放弃：轨迹走完也不应有任何写入。
  const guard = (await page.locator('.web-canvas-edge-line').boundingBox())!;
  await page.mouse.move(guard.x + guard.width / 2, guard.y + guard.height / 2 - 18);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(guard.x + guard.width / 2, guard.y + guard.height / 2 + 18, { steps: 8 });
  await page.keyboard.press('Escape');
  await page.mouse.up({ button: 'right' });
  await expect(page.locator('.web-canvas-edge-line')).toHaveCount(1);

  const line = (await page.locator('.web-canvas-edge-line').boundingBox())!;
  await page.mouse.move(line.x + line.width / 2, line.y + line.height / 2 - 18);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(line.x + line.width / 2, line.y + line.height / 2 + 18, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  // 连线在松手时就断开，不再回到「确认切割」对话框。
  await expect(page.getByRole('dialog', { name: '确认切割' })).toHaveCount(0);
  await expect(page.locator('.web-canvas-edge-line')).toHaveCount(0);
  await expect(page.getByText('已断开「鼠标节点一」到「鼠标节点二」')).toBeVisible();

  const target = page.getByLabel('画布节点 鼠标节点二').locator('strong');
  const hit = (await target.boundingBox())!;
  await page.mouse.move(hit.x + 4, hit.y + 4);
  await page.mouse.down({ button: 'right' });
  // Some browsers dispatch contextmenu before release. It must not steal the cut.
  await target.dispatchEvent('contextmenu', {button:2, buttons:2});
  await expect(page.getByText(/松开删除节点/)).toBeVisible();
  await expect(page.locator('.web-canvas-connect-draft')).toHaveCount(0);
  await page.mouse.move(hit.x + 40, hit.y + 4, { steps: 5 });
  await expect(page.locator('.web-canvas-cut-trail')).toBeVisible();
  await page.mouse.up({ button: 'right' });
  // 节点同样当场删除，提示里带上名字。
  await expect(page.getByRole('dialog', { name: '确认切割' })).toHaveCount(0);
  await expect(page.getByLabel('画布节点 鼠标节点二')).toHaveCount(0);
  await expect(page.getByText('已删除「鼠标节点二」')).toBeVisible();

  await page.getByRole('link', { name: '返回上级画布' }).click();
  const subspaceTitle = page.getByLabel('画布节点 鼠标子空间').locator('strong');
  const spaceHit = (await subspaceTitle.boundingBox())!;
  await page.mouse.move(spaceHit.x + 4, spaceHit.y + 4);
  await page.mouse.down({ button: 'right' });
  await expect(page.getByText(/松开解散子空间/)).toBeVisible();
  await page.mouse.up({ button: 'right' });
  // 子空间现在也是松手即解散：不再弹确认框，内容直接回到当前画布。
  await expect(page.getByRole('dialog', { name: '确认切割' })).toHaveCount(0);
  await expect(page.getByText('子空间已解组')).toBeVisible();
  await expect(page.getByLabel('画布节点 鼠标子空间')).toHaveCount(0);
  await expect(page.getByLabel('画布节点 鼠标节点一')).toBeVisible();
  await first.locator('strong').hover();
  await page.mouse.down({button:'right'});
  await expect(page.getByText(/松开删除节点/)).toBeVisible();
  await page.mouse.up({button:'right'});
  await expect(first).toHaveCount(0);
});
