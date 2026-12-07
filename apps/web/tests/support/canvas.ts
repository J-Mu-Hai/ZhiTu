import { expect, type Page } from '@playwright/test';

/**
 * Shared steps for the canvas-first interaction model.
 *
 * GC-06/GC-07 replaced the permanent forms above the canvas with menus and
 * floating panels. Tests create content through the same mouse path a user
 * takes: 「新建」菜单 → 类型 → 标题 → 创建。
 */
export async function createTextNode(page: Page, title: string) {
  await openMore(page);
  await page.getByRole('menuitem', { name: '新建节点' }).click();
  await page.getByRole('menuitem', { name: '文本节点' }).click();
  await page.getByLabel('节点标题').fill(title);
  await page.getByRole('button', { name: '创建节点' }).click();
  await expect(page.getByLabel(`画布节点 ${title}`)).toBeVisible();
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
  const batch = page.getByRole('button', { name: '合并为子空间' });
  if (await batch.isVisible()) {
    await batch.click();
  } else {
    await page.locator('.web-canvas-node[data-selected="true"]').getByRole('button', { name: /更多操作/ }).click();
    await page.getByRole('menuitem', { name: '合并为子空间' }).click();
  }
  await page.getByLabel('子空间名称').fill(title);
  await page.getByRole('button', { name: /创建子空间（已选/ }).click();
  await expect(page.getByText('子空间已创建')).toBeVisible();
}

export async function openMore(page: Page) {
  await page.getByRole('button', { name: '画布更多操作', exact: true }).click();
}

/** Drag from a node's connection handle onto another node. */
export async function connectNodes(page: Page, sourceTitle: string, targetTitle: string) {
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

/** Click the middle of the line drawn between two nodes. */
export async function clickEdgeBetween(page: Page, firstTitle: string, secondTitle: string) {
  const first = await page.getByLabel(`画布节点 ${firstTitle}`).boundingBox();
  const second = await page.getByLabel(`画布节点 ${secondTitle}`).boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  await page.mouse.click(
    (first!.x + first!.width / 2 + second!.x + second!.width / 2) / 2,
    (first!.y + first!.height / 2 + second!.y + second!.height / 2) / 2,
  );
}
