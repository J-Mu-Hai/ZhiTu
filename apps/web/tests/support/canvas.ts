import { expect, type Page } from '@playwright/test';

/**
 * Shared steps for the canvas-first interaction model.
 *
 * GC-06/GC-07 replaced the permanent forms above the canvas with menus and
 * floating panels. Tests create content through the same mouse path a user
 * takes.
 *
 * 文本节点从 ZT-034 起不再先弹标题：点「文本节点」直接落一张标准尺寸的
 * 「无标题」卡片并进入详情，所以这里接下来的动作变成了在详情里改名。
 */
export async function createTextNode(page: Page, title: string) {
  await openMore(page);
  await page.getByRole('menuitem', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  await renameFromInspector(page, title);
  await expect(page.getByLabel(`画布节点 ${title}`)).toBeVisible();
}

/** 在打开的详情面板里把当前节点改名。 */
export async function renameFromInspector(page: Page, title: string) {
  await page.getByRole('button', { name: '重命名节点' }).click();
  await page.getByLabel('节点新名称').fill(title);
  await page.getByRole('button', { name: '保存名称' }).click();
  await expect(page.getByRole('button', { name: '重命名节点' })).toBeEnabled();
}

export async function createSubspaceNode(page: Page, title: string) {
  await openMore(page);
  await page.getByRole('menuitem', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: '空白子空间' }).click();
  await page.getByLabel('节点标题').fill(title);
  await page.getByRole('button', { name: '创建空白子空间' }).click();
  await expect(page.getByText('空白子空间已创建')).toBeVisible();
  await expect(page.getByLabel(`画布节点 ${title}`)).toBeVisible();
}

export async function createPlanRefNode(page: Page, planTitle: string) {
  await openMore(page);
  await page.getByRole('menuitem', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: '计划引用…' }).click();
  await page.getByLabel('引用计划').selectOption({ label: planTitle });
  await page.getByRole('button', { name: '添加计划引用' }).click();
  await expect(page.getByText('计划引用已添加')).toBeVisible();
}

/** Select nodes in the directory, then merge them through the selection bar. */
export async function groupSelection(page: Page, title: string) {
  await dismissInspector(page);
  const batch = page.getByRole('button', { name: '合并为子空间' });
  if (await batch.isVisible()) {
    await batch.click();
  } else {
    await page.locator('.web-canvas-node[data-selected="true"]').getByRole('button', { name: /更多操作/ }).click();
    await page.getByRole('menuitem', { name: '合并为子空间' }).click();
  }
  await expect(page.getByRole('dialog', { name: '合并为子空间' })).toHaveCount(0);
  await expect(page.getByText('子空间已创建')).toBeVisible();
  await page.getByRole('button', { name: '子空间 更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '重命名' }).click();
  await page.getByLabel('节点新名称').fill(title);
  await page.getByRole('button', { name: '保存名称' }).click();
  await expect(page.getByLabel(`画布节点 ${title}`)).toBeVisible();
  await page.getByRole('button', { name: '关闭节点详情' }).click();
}

export async function openMore(page: Page) {
  await page.getByRole('button', { name: '画布更多操作', exact: true }).click();
}

/** 关掉右侧详情面板：它会盖住画布右侧，被盖住的目标点取不到节点。 */
async function dismissInspector(page: Page) {
  const close = page.getByRole('button', { name: '关闭节点详情' });
  if (await close.isVisible()) await close.click();
}

/** Drag from a node's connection handle onto another node. */
export async function connectNodes(page: Page, sourceTitle: string, targetTitle: string) {
  await dismissInspector(page);
  const handle = page.getByRole('button', { name: `从 ${sourceTitle} 连线` });
  const target = page.getByLabel(`画布节点 ${targetTitle}`);
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  expect(from).not.toBeNull();
  expect(to).not.toBeNull();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
  await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText('连线已创建')).toBeVisible();
}

/**
 * Click the middle of the line drawn between two nodes.
 *
 * 不能拿两张卡中心的中点当点击点：连线会被裁到卡片边框上，卡片尺寸一变（ZT-034 起是
 * 320×260）中点就可能落在空白处或别的卡片上。这里改成在真正画出来的那几条线段里挑
 * 离预期中点最近的一条，点它自己的中点。
 */
export async function clickEdgeBetween(page: Page, firstTitle: string, secondTitle: string) {
  await dismissInspector(page);
  const first = await page.getByLabel(`画布节点 ${firstTitle}`).boundingBox();
  const second = await page.getByLabel(`画布节点 ${secondTitle}`).boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  const mid = {
    x: (first!.x + first!.width / 2 + second!.x + second!.width / 2) / 2,
    y: (first!.y + first!.height / 2 + second!.y + second!.height / 2) / 2,
  };
  const point = await page.evaluate(({ mid }) => {
    const centers = Array.from(document.querySelectorAll('svg.web-canvas-edges .web-canvas-edge-line'))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      })
      .filter((center) => Number.isFinite(center.x) && (center.x || center.y));
    let best: { x: number; y: number } | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const center of centers) {
      const distance = Math.hypot(center.x - mid.x, center.y - mid.y);
      if (distance < bestDistance) { bestDistance = distance; best = center; }
    }
    return best;
  }, { mid });
  expect(point).not.toBeNull();
  await page.mouse.click(point!.x, point!.y);
}
