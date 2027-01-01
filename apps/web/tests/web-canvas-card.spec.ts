import { expect, test, type Page } from '@playwright/test';

/**
 * ZT-032 节点卡片统一骨架。
 *
 * 四类节点以前各写一套标题行：文本卡是「图标 + 标题」，子空间卡把 `子空间 · N 项`
 * 直接塞在标题下，图片卡连分类都没有。这里锁住新骨架的共同部分，并核对两类卡片的
 * 圆角、标题字号确实一致——只断言 class 存在，等于没验「看起来一样」。
 */
async function createAtBoard(page: Page, kind: 'text' | 'subspace', title: string, dx = 0, dy = 0) {
  const board = await page.getByLabel('画布视野').boundingBox();
  expect(board).not.toBeNull();
  const closeInspector = page.getByRole('button', { name: '关闭节点详情' });
  if (await closeInspector.isVisible()) await closeInspector.click();
  await page.mouse.click(board!.x + 240 + dx, board!.y + 220 + dy);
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

const cardStyle = (page: Page, title: string) => page.getByLabel(`画布节点 ${title}`).evaluate((element) => {
  const card = element as HTMLElement;
  const titleNode = card.querySelector('.web-canvas-node-title-text') as HTMLElement | null;
  const style = getComputedStyle(card);
  return {
    radius: style.borderRadius,
    titleSize: titleNode ? getComputedStyle(titleNode).fontSize : '',
    titleWeight: titleNode ? getComputedStyle(titleNode).fontWeight : '',
  };
});

async function openBoard(page: Page) {
  await page.goto('/workspace/spaces');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('卡片骨架');
  await page.getByLabel('邮箱或手机号').fill(`card-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('CanvasCard88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '成长空间', exact: true }).click();
  await page.getByRole('button', { name: '新建空间' }).click();
  await page.getByLabel('空间名称').fill('卡片空间');
  await page.getByRole('button', { name: '创建并打开' }).click();
}

test('ZT076 growth canvas color via right click and more actions', async ({page}, info) => {
  await openBoard(page);
  await createAtBoard(page, 'text', '记录');
  await page.getByRole('button', { name: '关闭节点详情' }).click();
  const node = page.getByLabel('画布节点 记录');
  const colors = page.getByRole('group', {name:'颜色', exact:true});
  await node.locator('strong').click({button:'right'});
  await expect(colors).toBeVisible();
  await colors.getByLabel('绿色').click();
  await expect(node).toHaveAttribute('data-node-color','绿');
  await expect(node).not.toHaveCSS('background-color','rgb(255, 255, 255)');
  await expect(page.locator('.web-canvas-connect-draft')).toHaveCount(0);
  await page.reload();
  await expect(node).toHaveAttribute('data-node-color','绿');
  await node.getByRole('button',{name:/更多操作/}).click();
  await expect(colors.getByLabel('绿色')).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:info.outputPath('growth-colors.png')});
  await colors.getByLabel('默认').click();
  await expect(node).not.toHaveAttribute('data-node-color','绿');
  await page.reload();
  await expect(node).toBeVisible();
  await expect(node).not.toHaveAttribute('data-node-color','绿');
});

test.describe('ZT076 growth touch', () => {
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('choose a color from the card menu', async ({page}, info) => {
    await openBoard(page);
    await page.getByLabel('画布视野').tap({position:{x:32,y:80}});
    await page.getByRole('menuitem',{name:'文本节点'}).tap();
    await page.getByRole('button',{name:'关闭节点详情'}).tap();
    const card = page.locator('.web-canvas-node').first();
    await card.getByRole('button',{name:/更多操作/}).tap();
    const colors = page.getByRole('group',{name:'颜色',exact:true});
    await expect(colors.getByLabel('紫色')).toBeInViewport();
    await page.screenshot({path:info.outputPath('growth-touch.png')});
    await colors.getByLabel('橙色').tap();
    await expect(card).toHaveAttribute('data-node-color','橙');
  });
});

test('every node kind shares the same card skeleton and metrics', async ({ page }, testInfo) => {
  await openBoard(page);

  await createAtBoard(page, 'text', '产品设计思路');
  await createAtBoard(page, 'subspace', '产品开发子空间', 340, 240);

  const text = page.getByLabel('画布节点 产品设计思路');
  const space = page.getByLabel('画布节点 产品开发子空间');

  // 骨架：图标 chip → 类型标签 → 标题 → 主体，四类卡片同构。
  for (const [card, kind] of [[text, 'Markdown 笔记'], [space, '子空间']] as const) {
    await expect(card.locator('.web-canvas-node-head .web-canvas-node-chip')).toHaveCount(1);
    await expect(card.locator('.web-canvas-node-kind')).toHaveText(kind);
    await expect(card.locator('.web-canvas-node-heading .web-canvas-node-title-text')).toBeVisible();
    await expect(card.locator('.web-canvas-node-body')).toHaveCount(1);
  }

  // 子空间卡：进入入口在标题行，目标就是子画布路由（不在这里点进去——画布路由是整页切换，
  // 往返会把用例拖进历史记录里，与本用例要锁的骨架无关）。
  const enter = space.locator('.web-canvas-node-heading .web-canvas-node-enter');
  await expect(enter).toBeVisible();
  await expect(enter).toHaveAttribute('href', /\/workspace\/spaces\/[0-9a-f-]{36}/);

  // 指标一致：同一套圆角与标题字号，不是「各写一套 CSS 只是都看得见」。
  const textStyle = await cardStyle(page, '产品设计思路');
  const spaceStyle = await cardStyle(page, '产品开发子空间');
  expect(textStyle.radius).toBe('12px');
  expect(spaceStyle.radius).toBe(textStyle.radius);
  expect(textStyle.titleSize).toBe('18px');
  expect(spaceStyle.titleSize).toBe(textStyle.titleSize);
  expect(spaceStyle.titleWeight).toBe(textStyle.titleWeight);

  // 悬停工具条：鼠标不在卡片上时收起来，悬停才出现。
  await page.mouse.move(24, 24);
  await expect(text.locator('.web-canvas-node-more')).toHaveCSS('opacity', '0');
  await text.hover();
  await expect(text.locator('.web-canvas-node-more')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: testInfo.outputPath('canvas-cards.png') });
});

test('ZT077 growth note emphasis and dragging from the body',async({page})=>{
  await openBoard(page);
  await createAtBoard(page,'text','信道');
  const editor=page.getByLabel('文本内容',{exact:true});
  await editor.fill('信道容量');
  await editor.press('Control+a');
  await editor.press('Control+b');
  await page.getByRole('button',{name:'文字蓝色'}).click();
  await page.getByRole('button',{name:'保存文本'}).click();
  const body=page.locator('.web-canvas-node .zt-ink-blue strong');
  await expect(body).toHaveText('信道容量');
  await page.getByRole('button',{name:'关闭节点详情'}).click();
  const pos=(await body.boundingBox())!;
  await page.mouse.move(pos.x+5,pos.y+5);
  await page.mouse.down();
  await page.mouse.move(pos.x+65,pos.y+5,{steps:6});
  await page.mouse.up();
  await expect.poll(async ()=>(await body.boundingBox())!.x).toBeGreaterThan(pos.x+48);
  await expect(editor).toHaveCount(0);
});

test('ZT078 growth title and multiline formatting are visible while editing',async({page})=>{
  await openBoard(page);
  await createAtBoard(page,'text','模型');
  const title=page.getByLabel('标题（选填）');
  await title.fill('信道模型');
  await title.press('Control+a');
  await page.getByRole('button',{name:'文字绿色'}).click();
  await expect(title.locator('.zt-ink-green')).toHaveText('信道模型');
  const body=page.getByLabel('文本内容',{exact:true});
  await body.fill('离散\n连续');
  await body.press('Control+a');
  await page.getByRole('button',{name:'加粗'}).click();
  await page.getByRole('button',{name:'文字红色'}).click();
  await expect(body.locator('.zt-ink-red')).toHaveCount(2);
  await page.getByRole('button',{name:'保存文本'}).click();
  await expect(page.locator('.web-canvas-node .zt-ink-red strong')).toHaveCount(2);
  await expect(page.locator('.web-canvas-node .zt-ink-green')).toHaveText('信道模型');
});
