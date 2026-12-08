import { expect, test, type Page } from '@playwright/test';

/**
 * ZT-031 空间目录树。
 *
 * 目录原来是一条「子空间内容」的 `<details>` 重复嵌套，层级只能靠重复的标签读出来。
 * 这一条用例锁住新形状：子空间行是一整行（折叠箭头 + 名字）、叶子行是带类型图标的
 * 按钮、底部有「新建子空间」和内容节点计数，搜索只筛行不改树。
 *
 * 注意：这里刻意走「点画布空白 → 新建内容菜单」这条路，而不是右上角 ⋯ 菜单 ——
 * 后者在数据刷新时会被反复重建（既有缺陷，另记 ZT-035），与本次目录改动无关。
 */
async function createAtBoard(page: Page, kind: 'text' | 'subspace', title: string) {
  const board = await page.getByLabel('画布视野').boundingBox();
  expect(board).not.toBeNull();
  const closeInspector = page.getByRole('button', { name: '关闭节点详情' });
  if (await closeInspector.isVisible()) await closeInspector.click();
  await page.mouse.click(board!.x + 220, board!.y + 200);
  await page.getByRole('menuitem', { name: kind === 'text' ? '文本节点' : '空白子空间' }).click();
  if (kind === 'text') {
    // 文本节点直接落卡，标题在详情里补（ZT-034）。
    await page.getByRole('button', { name: '重命名节点' }).click();
    await page.getByLabel('节点新名称').fill(title);
    await page.getByRole('button', { name: '保存名称' }).click();
  } else {
    await page.getByLabel('节点标题').fill(title);
    await page.getByRole('button', { name: '创建空白子空间' }).click();
  }
  await expect(page.getByLabel(`画布节点 ${title}`)).toBeVisible();
}

async function registerAndOpenSpace(page: Page, name: string, email: string) {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill(name);
  await page.getByLabel('邮箱或手机号').fill(email);
  await page.getByLabel('密码', { exact: true }).fill('CanvasTree88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill(`${name}空间`);
  await page.getByRole('button', { name: '创建并打开' }).click();
}

test('the space directory renders a grouped tree with counts and a create entry', async ({ page }, testInfo) => {
  await registerAndOpenSpace(page, '目录树测试', `tree-ui-${Date.now()}@example.com`);

  await createAtBoard(page, 'subspace', '产品设计');
  await createAtBoard(page, 'text', '主画布笔记');

  const directory = page.getByRole('complementary', { name: '空间目录' });
  // 子空间行是链接，整行一级，不再套一层「子空间内容」。
  await expect(directory.getByRole('link', { name: /产品设计/ })).toBeVisible();
  await expect(directory.getByText('子空间内容')).toHaveCount(0);
  // 叶子行带类型图标，名字就是标题。
  await expect(directory.getByRole('button', { name: '主画布笔记' })).toBeVisible();
  // 底部：新建入口 + 内容节点计数。
  await expect(directory.getByRole('button', { name: '新建子空间' })).toBeVisible();
  await expect(directory.getByText(/\d+ 个内容节点/)).toBeVisible();

  // 搜索只筛行，不把整棵树压平：留下命中的叶子，子空间目录项被过滤掉。
  await directory.getByLabel('搜索空间内容').fill('主画布笔记');
  await expect(directory.getByRole('button', { name: '主画布笔记' })).toBeVisible();
  await expect(directory.getByRole('link', { name: /产品设计/ })).toHaveCount(0);
  await directory.getByLabel('搜索空间内容').fill('没有这个东西');
  await expect(directory.getByText('没有匹配的节点')).toBeVisible();
  await directory.getByLabel('搜索空间内容').fill('');

  // 底部新建入口复用画布自己的创建流程（ZT-034 会把这里换成直接落节点）。
  await directory.getByRole('button', { name: '新建子空间' }).click();
  await expect(page.getByText('新建空白子空间')).toBeVisible();
  await page.getByRole('button', { name: '取消' }).click();

  await page.screenshot({ path: testInfo.outputPath('canvas-tree.png') });
});

test('a directory row selects without a checkbox and marks the row', async ({ page }) => {
  await registerAndOpenSpace(page, '目录选择测试', `tree-pick-${Date.now()}@example.com`);

  await createAtBoard(page, 'text', '资料清单');
  await createAtBoard(page, 'text', '参考资料');

  const directory = page.getByRole('complementary', { name: '空间目录' });
  // 不再有勾选框：点行选中并定位，Ctrl/⌘ 点追加多选，行本身用底色标记选中。
  await expect(directory.getByRole('checkbox')).toHaveCount(0);
  await directory.getByRole('button', { name: '资料清单' }).click();
  await expect(page.getByLabel('画布节点 资料清单')).toHaveAttribute('data-selected', 'true');
  await directory.getByRole('button', { name: '参考资料' }).click({ modifiers: ['Control'] });
  await expect(page.getByRole('group', { name: '选中节点操作' })).toContainText('已选 2 个节点');
  await expect(directory.locator('.web-canvas-tree-row[data-selected="true"]')).toHaveCount(2);
});
