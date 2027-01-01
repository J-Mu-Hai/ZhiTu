import { expect, test, type Page } from '@playwright/test';

const sample = `<!-- zt:page root -->
# 知途的知识库
<!-- zt:canvas layout -->
<!-- zt:page layout root -->
# 同一份内容的两种布局
<!-- zt:block question -->
拖动卡片后，正文顺序会改变吗？
<!-- zt:block rule -->
卡片位置和阅读顺序分别保存。
<!-- zt:link question 引出 rule -->`;

const button = (page: Page,name:string) => page.getByRole('button',{name,exact:true});
async function enter(page: Page) {
  await page.goto('/workspace/home');
  await button(page,'还没有账户？注册').click();
  await page.getByLabel('显示名').fill('知识测试');
  await page.getByLabel('邮箱或手机号').fill('kb-'+Date.now()+'@example.com');
  await page.getByLabel('密码',{exact:true}).fill('LibraryEdit88!');
  await button(page,'创建账户').click();
  await page.getByRole('link',{name:'知识库',exact:true}).click();
  await expect(page.getByLabel('页面标题')).toBeVisible();
}

test('structured Markdown, independent windows and persistent canvas zoom',async ({page},info)=>{
  test.slow();
  await enter(page);
  await button(page,'导入').click();
  const raw = page.getByLabel('Markdown 原文');
  await raw.fill(sample.replace('引出 rule','引出 missing'));
  await expect(page.getByText(/第 10 行/)).toBeVisible();
  await expect(button(page,'确认导入')).toBeDisabled();
  await raw.fill(sample);
  await expect(page.getByText(/2 页 · 1 个窗口 · 1 条关系/)).toBeVisible();
  await button(page,'确认导入').click();
  await expect(page.locator('.kb-card')).toHaveCount(2);
  await page.screenshot({path:info.outputPath('import.png')});
  await button(page,'添加内容').click();
  await page.getByLabel('Markdown 正文').fill('/');
  await page.getByRole('menuitem',{name:'嵌入已有画布'}).click();
  await page.getByRole('dialog').getByText('同一份内容的两种布局').click();
  await expect(page.locator('.kb-embed')).toHaveCount(2);
  const embeds = page.locator('.kb-embed');
  const viewport = (index: number) => embeds.nth(index).locator('.react-flow__viewport')
    .evaluate(el => (el as HTMLElement).style.transform);
  const beforeFirst = await viewport(0);
  const beforeSecond = await viewport(1);
  await embeds.first().scrollIntoViewIfNeeded();
  const embedBox = (await embeds.first().boundingBox())!;
  await page.mouse.move(embedBox.x + embedBox.width / 2, embedBox.y + embedBox.height / 2);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => viewport(0)).not.toBe(beforeFirst);
  await page.waitForTimeout(500);
  expect(await viewport(1)).toBe(beforeSecond);
  const zoomedFirst = await viewport(0);
  const untouchedSecond = await viewport(1);
  await page.locator('.kb-entry').first().click();
  await button(page,'自由画布').click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await page.locator('.kb-card').last().dblclick();
  await expect(page.locator('.kb-detail .kb-paper-text')).toBeEditable();
  await page.getByLabel('节点正文').fill('布局独立保存');
  await expect(page.locator('.kb-live-preview')).toHaveCount(0);
  await button(page,'关闭').click();
  await button(page,'文档').click();
  await expect(page.locator('.kb-readable').last()).toHaveText('布局独立保存');
  await button(page,'自由画布').click();
  const boardBox = (await page.locator('.kb-board').boundingBox())!;
  await page.mouse.move(boardBox.x + boardBox.width / 2, boardBox.y + boardBox.height / 2);
  await page.mouse.wheel(0, 320);
  await expect(page.getByLabel('关系范围')).toBeVisible();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(page.locator('.kb-card').last()).toContainText('布局独立保存');
  await page.locator('.kb-crumb').getByText('知途的知识库').click();
  await expect(page.locator('.kb-card').filter({hasText:'布局独立保存'})).toHaveCount(2);
  await expect(embeds).toHaveCount(2);
  expect(await viewport(0)).toBe(zoomedFirst);
  expect(await viewport(1)).toBe(untouchedSecond);
});

test('Markdown headings, canvas and restore',async ({page},info)=>{
  await enter(page);
  await page.getByLabel('页面标题').fill('认识运动的过程');
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 感性认识\n感觉、知觉、表象\n## 理性认识\n从材料中提炼规律\n## 回到实践\n用新的观察检验结论');
  await page.getByLabel('页面标题').click();
  await expect(page.locator('.kb-row')).toHaveCount(3);
  await button(page,'大纲与搜索').click();
  await page.screenshot({path:info.outputPath('document.png')});
  await button(page,'大纲与搜索').click();
  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card')).toHaveCount(3);
  const card = page.locator('.react-flow__node').last();
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x+30,box.y+30);
  await page.mouse.down();
  await page.mouse.move(box.x+132,box.y+49,{steps:8});
  await page.mouse.up();
  const moved = (await card.boundingBox())!;
  expect(moved.x).toBeGreaterThan(box.x + 85);
  const position = await card.evaluate(el => (el as HTMLElement).style.transform);
  await button(page,'文档').click();
  await expect(page.locator('.kb-row').last()).toContainText('回到实践');
  await button(page,'自由画布').click();
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(card).toBeVisible();
  await expect.poll(() => card.evaluate(el => (el as HTMLElement).style.transform)).toBe(position);
});

test('subcanvas preserves document order and real link endpoints',async ({page},info)=>{
  test.slow();
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(`<!-- zt:page stages -->
# 认识的过程
<!-- zt:block a -->
观察
<!-- zt:block b -->
提出假设
<!-- zt:block c -->
实验
<!-- zt:block d -->
结论
<!-- zt:link a 递进 b -->
<!-- zt:link b 递进 c -->
<!-- zt:link c 递进 d -->
<!-- zt:link d 反馈 a -->`);
  await button(page,'确认导入').click();
  await page.locator('.kb-readable').filter({hasText:'提出假设'}).click({modifiers:['Control']});
  await page.locator('.kb-readable').filter({hasText:'实验'}).click({modifiers:['Control']});
  await button(page,'删除所选').click();
  await expect(page.getByRole('dialog')).toContainText('2 个内容节点');
  await button(page,'确认删除').click();
  await expect(page.locator('.kb-readable')).toHaveText(['结论','观察']); // remaining arrow points from 结论 to 观察
  await button(page,'撤销').click();
  await page.locator('.kb-readable').filter({hasText:'提出假设'}).click({modifiers:['Control']});
  await page.locator('.kb-readable').filter({hasText:'实验'}).click({modifiers:['Control']});
  await button(page,'创建画布').click();
  await page.getByLabel('空间名称').fill('假设与实验');
  await button(page,'确认创建画布').click();
  await expect(page.locator('.kb-readable')).toHaveText(['观察','结论']);
  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card')).toHaveCount(3);
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);

  const wrapper = page.locator('.kb-card').filter({hasText:'假设与实验'});
  await wrapper.hover();
  await wrapper.getByLabel('节点操作').click();
  await button(page,'展开为区域').click();
  await button(page,'确认展开为区域').click();
  await button(page,'文档').click();
  await expect(page.locator('.kb-readable')).toHaveText(['观察','提出假设','实验','结论']);
  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card')).toHaveCount(4);
  await expect(page.locator('.react-flow__edge')).toHaveCount(4);
  await button(page,'自由画布').click();
  const boardBox = (await page.locator('.kb-board').boundingBox())!;
  await page.mouse.move(boardBox.x + boardBox.width / 2, boardBox.y + boardBox.height / 2);
  await page.mouse.wheel(0, 320);
  await expect(page.getByLabel('关系范围')).toBeVisible();
  await page.getByLabel('关系范围').selectOption('文档主干');
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);
  await page.screenshot({path:info.outputPath('logic.png')});
  await page.getByLabel('关系范围').selectOption('全部关系');
  await expect(page.locator('.react-flow__edge')).toHaveCount(4);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
});

test('cycle checks, plain split and invalid directives',async () => {
  const {parseImport} = await import('../src/features/knowledge/markdown');
  const {connect,move} = await import('../src/features/knowledge/model');
  const split = parseImport('# 根页\n## 前提\n正文\n### 证据\n段落\n## 应用', 'course', true);
  expect(split.pages.map(p => p.title)).toEqual(['根页','前提','证据','应用']);
  expect(split.pages[2].parent).toBe(split.pages[1].id);
  expect(()=>move(split.pages,split.pages[1].id,split.pages[2].id,true)).toThrow(/后代/);
  const doc = parseImport(sample,'course',false);
  const [a,b] = doc.blocks.slice(1);
  connect(doc,a.id,b.id,'例子',false);
  expect(()=>connect(structuredClone(doc),b.id,a.id,'递进',false)).toThrow(/成环/);
  connect(doc,b.id,a.id,'反馈');
  expect(doc.blocks).toHaveLength(3);
  expect(()=>parseImport(sample.replace('layout root','layout'),'course',false)).toThrow('第 3 行');
  expect(()=>parseImport(sample.replace('block rule','block question'),'course',false)).toThrow('第 8 行');
  expect(()=>parseImport(sample.replace('page layout root','page root root'),'course',false)).toThrow('第 4 行');
  expect(parseImport('```md\n'+sample+'\n```','course',false).pages).toHaveLength(1);
});

test('long formula and private image survive a compact card and reload',async ({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  const body = page.getByLabel('Markdown 正文');
  await body.fill('## 长推导\n$$\nx^2+y^2=z^2\n$$\n' + '逐行验证。\n'.repeat(30) + '/');
  await page.getByRole('menuitem',{name:'图片'}).click();
  await page.getByLabel('上传附件').setInputFiles({
    name:'proof.png',mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nE8AAAAASUVORK5CYII=','base64'),
  });
  await expect(page.locator('.kb-row img')).toHaveCount(1);
  await expect(page.locator('.katex')).toHaveCount(1);
  await button(page,'自由画布').click();
  const card = page.locator('.kb-card');
  await card.click();
  const before = (await card.boundingBox())!;
  expect(before.height).toBeLessThan(210);
  const corner = page.locator('.react-flow__resize-control.handle.bottom.right');
  await expect(corner).toBeVisible();
  const box = (await corner.boundingBox())!;
  await page.mouse.move(box.x+3,box.y+3);
  await page.mouse.down();
  await page.mouse.move(box.x-44,box.y-58,{steps:6});
  await page.mouse.up();
  await expect.poll(async () => (await card.boundingBox())!.height).toBeLessThan(before.height - 30);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(card).toBeVisible();
  expect((await card.boundingBox())!.height).toBeLessThan(before.height - 30);
  await button(page,'文档').click();
  await expect(page.locator('.katex')).toHaveCount(1);
  await expect.poll(() => page.locator('.kb-row img').evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test('one original, two chapter references and an ordinary link', async ({page})=>{
  await enter(page);
  await page.getByLabel('页面标题').fill('信号');
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 傅里叶变换\n频域描述');
  await page.getByLabel('页面标题').click();
  for (const title of ['通信原理','图像处理']) {
    await button(page,'新建画布').click();
    await page.getByLabel('页面标题').fill(title);
    await button(page,'引用知识').click();
    await page.getByRole('dialog').getByText(/信号 .*傅里叶变换/).click();
    await expect(page.locator('.kb-entry')).toContainText('傅里叶变换');
  }
  await page.locator('.kb-entry').click();
  await expect(page.getByLabel('页面标题')).toHaveValue('信号');
  await page.locator('.kb-readable').click();
  await page.getByLabel('Markdown 正文').fill('## 傅里叶变换定义\n频域描述');
  await page.getByLabel('页面标题').click();
  await button(page,'自由画布').click();
  await page.locator('.kb-card').first().click();
  await button(page,'节点设置').click();
  await button(page,'建立关系').click();
  await page.getByLabel('关系目标').selectOption({index:1});
  await button(page,'保存关系').click();
  await button(page,'文档').click();
  for (const title of ['图像处理','通信原理']) {
    await button(page,title).click();
    await expect(page.locator('.kb-entry')).toHaveText('傅里叶变换定义');
  }
  await expect(page.locator('.kb-tab')).toHaveCount(3);
  await page.locator('.kb-entry').click();
  await button(page,'删除此节点').first().click();
  await expect(page.getByRole('dialog')).toContainText('2 个引用和 1 条连线');
  await button(page,'确认删除').click();
  await button(page,'通信原理').click();
  await expect(page.locator('.kb-entry')).toHaveCount(0);
  await button(page,'撤销').click();
  await button(page,'图像处理').click();
  await expect(page.locator('.kb-entry')).toHaveText('傅里叶变换定义');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
});

test('collect a growth note and edit the original from the library',async ({page})=>{
  const {createTextNode} = await import('./support/canvas');
  await enter(page);
  await page.getByRole('link',{name:'成长空间',exact:true}).click();
  await button(page,'新建空间').click();
  await page.getByLabel('空间名称').fill('课程草稿');
  await button(page,'创建并打开').click();
  await createTextNode(page,'实验笔记');
  await page.getByLabel('文本内容').fill('初步观察');
  await button(page,'保存文本').click();
  await expect(page.getByText('文本节点已保存')).toBeVisible();
  await page.getByRole('link',{name:'收录到知识库'}).click();
  await button(page,'收录整篇，共享原文').click();
  await expect(page.locator('.kb-readable')).toHaveText('初步观察');
  await page.locator('.kb-readable').click();
  await page.getByLabel('Markdown 正文').fill('验证后的观察');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.locator('.kb-source').click();
  await expect(page.getByLabel('画布节点 实验笔记')).toContainText('验证后的观察');
});

test('manual title view survives zoom, Delete confirms and undo restores',async ({page},info)=>{
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 学习方法\n如何巩固新知识\n### 主动回忆\n合上书复述要点');
  await page.getByLabel('页面标题').click();
  await expect(page.locator('.kb-row')).toHaveCount(2);
  await expect(button(page,'逻辑网络')).toHaveCount(0);
  await button(page,'自由画布').click();
  const first = page.locator('.react-flow__node').first();
  const geometry = () => first.evaluate(el=>[(el as HTMLElement).style.transform,(el as HTMLElement).style.width,(el as HTMLElement).style.height]);
  const before = await geometry();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  const board = page.locator('.kb-board');
  const boardBox = (await board.boundingBox())!;
  await page.mouse.move(boardBox.x + boardBox.width / 2, boardBox.y + boardBox.height / 2);
  const viewport = board.locator('.react-flow__viewport');
  const viewTransform = () => viewport.evaluate(el => (el as HTMLElement).style.transform);
  const initialView = await viewTransform();
  await page.mouse.wheel(0, 250);
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await expect.poll(viewTransform).not.toBe(initialView);
  await expect(first.locator('.kb-card')).toHaveAttribute('data-mode','全文');
  expect(await geometry()).toEqual(before);
  await page.screenshot({path:info.outputPath('zoom.png')});
  await page.mouse.wheel(0, 600);
  await expect.poll(viewTransform).toMatch(/scale\(0\.[123]/);
  await expect(first.locator('.kb-card')).toHaveAttribute('data-mode','全文');
  expect(await geometry()).toEqual(before);
  await button(page,'仅标题').click();
  await expect(first.locator('.kb-card')).toHaveAttribute('data-mode','仅标题');
  expect(await geometry()).not.toEqual(before);
  await board.focus();
  await page.keyboard.press('0');
  await expect.poll(viewTransform).toMatch(/scale\(1\)$/);
  await expect(first.locator('.kb-card')).toHaveAttribute('data-mode','仅标题');
  await button(page,'全文').click();
  expect(await geometry()).toEqual(before);
  await first.click();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('dialog')).toContainText('保留 1 个直属子节点');
  await button(page,'取消').click();
  await button(page,'删除所选').click();
  await button(page,'确认删除').click();
  await expect(page.locator('.kb-card')).toHaveCount(1);
  await button(page,'撤销').click();
  await expect(page.locator('.kb-card')).toHaveCount(2);
  await page.locator('.kb-crumb button').last().click();
  await button(page,'删除页面和画布').click();
  await button(page,'确认删除').click();
  await expect(page.getByText('知识库为空')).toBeVisible();
  await button(page,'撤销').click();
  await expect(page.locator('.kb-card')).toHaveCount(2);
});

test('window removal keeps original, page deletion cleans all entrances',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(sample);
  await button(page,'确认导入').click();
  await page.locator('.kb-window > button.kb-alert').click();
  await button(page,'确认移除').click();
  await expect(page.locator('.kb-embed')).toHaveCount(0);
  await expect(page.locator('.kb-tree')).toContainText('同一份内容的两种布局');
  await button(page,'撤销').click();
  await page.locator('.kb-entry').first().click();
  await button(page,'自由画布').click();
  await page.locator('.kb-crumb button').last().click();
  await button(page,'删除页面和画布').click();
  await expect(page.getByRole('dialog')).toContainText('2 个内容节点、1 个窗口');
  await button(page,'确认删除').click();
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(page.getByLabel('页面标题')).toHaveValue('知途的知识库');
  await expect(page.locator('.kb-embed')).toHaveCount(0);
});

test('deletion handles shared references, nested pages and spatial membership',async ()=>{
  const {applyRemoval} = await import('../src/features/knowledge/deletion');
  const {fresh,append,collect,addPage,pageBy} = await import('../src/features/knowledge/model');
  const d = fresh(), root = pageBy(d);
  const a = append(d,root.id,'原文'), b = append(d,root.id,'保留',a.id);
  const win = collect(d,[a.id,b.id],false);
  const sub = addPage(d,root.section,'孙页',win.window);
  const ref = append(d,sub.id);
  ref.ref = a.id;
  applyRemoval(d,{page:win.window!},false);
  expect(sub.parent).toBe(root.id);
  expect(a.place).toBe(root.id);
  applyRemoval(d,{ids:[a.id]},false);
  expect(d.blocks).not.toContain(ref);
  expect(b.parent).toBe('');
  applyRemoval(d,{page:root.id},true);
  expect(d.pages).not.toContain(sub);
  expect(d.emptySection).toBe(root.section);
  expect(d.pages).toHaveLength(0);
});

test('canvas node keeps Chinese IME composition',async ({page})=>{
  await enter(page);
  await button(page,'自由画布').click();
  const card = page.locator('.kb-card').first();
  await page.mouse.move(0, 0);
  await expect(card).toHaveAttribute('data-active','false');
  await expect(card).toHaveCSS('border-top-style','solid');
  await expect(card).not.toHaveCSS('border-top-color','rgba(0, 0, 0, 0)');
  await card.dblclick();
  const editor = page.getByLabel('节点正文');
  await editor.click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { text: 'ni', selectionStart: 2, selectionEnd: 2 });
  await cdp.send('Input.insertText', { text: '你' });
  await expect(editor).toHaveText('你');
});

test('imported LaTeX renders, formula and interactive demo nodes work',async ({page})=>{
  test.slow();
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(`# 公式导入
行内 $E=mc^2$ 与 \\(a^2+b^2=c^2\\)。

\\[\\int_0^1 x dx = \\frac{1}{2}\\]

\\begin{align}a&=b+c\\\\d&=e-f\\end{align}`);
  await button(page,'确认导入').click();
  await expect(page.locator('.katex')).toHaveCount(4);
  await expect(page.locator('.katex-display')).toHaveCount(2);

  await button(page,'添加内容').click();
  await page.getByLabel('Markdown 正文').fill('/');
  await page.getByRole('menuitem',{name:'公式',exact:true}).click();
  const latex = page.getByLabel('公式 LaTeX');
  await expect(latex).toHaveValue('x^2');
  await latex.fill('\\frac{a}{b}');
  await expect(page.locator('.kb-formula-preview .katex')).toHaveCount(1);
  await button(page,'完成').click();
  await expect(page.locator('.kb-formula')).toHaveCount(1);

  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card .kb-formula')).toHaveCount(1);
  await expect(page.locator('.kb-tools')).toHaveCount(0);

  await button(page,'文档').click();
  await button(page,'添加内容').click();
  await page.getByLabel('Markdown 正文').fill('/');
  await page.getByRole('menuitem',{name:'交互演示',exact:true}).click();
  await expect(page.getByLabel('演示名称')).toHaveValue('交互演示');
  await expect(page.locator('.kb-demo-frame')).toHaveCount(1);
  await page.getByRole('button',{name:'HTML',exact:true}).click();
  await page.getByLabel('HTML 代码').fill('<p id="demo">你好，交互演示</p>');
  await page.getByRole('button',{name:'预览',exact:true}).click();
  await expect(page.frameLocator('.kb-demo-frame').locator('#demo')).toHaveText('你好，交互演示');
  await button(page,'完成').click();
  await expect(page.locator('.kb-demo')).toHaveCount(1);

  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card .kb-demo-frame')).toHaveCount(1);
  await expect(page.frameLocator('.kb-card .kb-demo-frame').locator('#demo')).toHaveText('你好，交互演示');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
});

test('clicking blank canvas offers the available node types',async ({page})=>{
  await enter(page);
  await button(page,'自由画布').click();
  const board = page.locator('.kb-board');
  const box = (await board.boundingBox())!;
  await page.mouse.click(box.x + box.width - 120, box.y + box.height - 120);
  const menu = page.locator('.kb-add-menu');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('文本节点');
  await expect(menu).toContainText('公式节点');
  await expect(menu).toContainText('交互演示');
  await menu.getByRole('button',{name:'交互演示',exact:true}).click();
  await expect(page.getByRole('button',{name:'HTML',exact:true})).toBeVisible();
  await expect(page.locator('.kb-demo-frame')).toHaveCount(1);
});

test('double-click creates a compact title node and Enter opens body writing',async ({page})=>{
  await enter(page);
  await button(page,'自由画布').click();
  const board = page.locator('.kb-board');
  const box = (await board.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width - 160, box.y + box.height - 160);
  const title = page.getByLabel('节点标题');
  await expect(title).toBeVisible();
  await expect(page.getByLabel('节点正文')).toHaveCount(0);
  const card = page.locator('.kb-card').last();
  const small = (await card.boundingBox())!;
  expect(small.width).toBeLessThan(230);
  expect(small.height).toBeLessThan(90);
  await title.fill('为什么量化精度加倍会多出一个比特');
  await expect.poll(async ()=>(await card.boundingBox())!.width).toBeGreaterThan(small.width+100);
  await title.fill('信息论');
  await title.press('Enter');
  const body = page.getByLabel('节点正文');
  await expect(body).toBeVisible();
  const large = (await card.boundingBox())!;
  expect(large.height).toBeGreaterThan(small.height);
  expect(large.height).toBeLessThan(135);
  await body.fill('包含三个专题画布：\n- 离散信息度量\n- 连续信息度量');
  await expect.poll(async ()=>(await card.boundingBox())!.height).toBeGreaterThan(large.height+30);
  await page.keyboard.press('Escape');
  await expect(card).toContainText('信息论');
  await expect(card).toContainText('离散信息度量');
  await expect(card).toHaveAttribute('data-mode','全文');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 600);
  await button(page,'仅标题').click();
  await expect(card).toHaveAttribute('data-mode','仅标题');
  await expect(card).not.toContainText('离散信息度量');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(page.locator('.kb-card[data-mode="仅标题"]')).toHaveCount(1);
  await expect(page.locator('.kb-card[data-mode="全文"]')).toHaveCount(1);
});

test('held rectangle, menu dismissal, panning and right drag work together',async ({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 起点\n观察\n## 终点\n解释');
  await page.getByLabel('页面标题').click();
  await button(page,'自由画布').click();
  const board = page.locator('.kb-board');
  const rect = (await board.boundingBox())!;
  const mouse = page.mouse;
  const move = (x:number,y:number)=>mouse.move(rect.x+x,rect.y+y,{steps:5});
  const menu = page.locator('.kb-add-menu');
  await mouse.click(rect.x+14,rect.y+14);
  await expect(menu).toBeVisible();
  await mouse.click(rect.x+375,rect.y+20);
  await page.waitForTimeout(360);
  await expect(menu).toHaveCount(0);
  const cards = board.locator('.kb-card');
  const firstBox = (await cards.first().boundingBox())!;
  const y = firstBox.y-rect.y;
  await move(10,y-16);
  await mouse.down();
  await expect(board.locator('.kb-drag rect')).toBeVisible();
  const secondBox=(await cards.nth(1).boundingBox())!;
  await move(rect.width-10,Math.max(firstBox.y,secondBox.y)-rect.y+95);
  await mouse.up();
  await expect(board.locator('.kb-card[data-active=true]')).toHaveCount(2);
  await button(page,"仅标题").click();
  await expect(board.locator(".kb-card[data-mode=仅标题]")).toHaveCount(2);
  await button(page,"全文").click();
  const left = async (i:number)=>(await cards.nth(i).boundingBox())!.x;
  const old = await left(1);
  await move(firstBox.x-rect.x+80,y+95); await mouse.down(); await move(firstBox.x-rect.x+118,y+95); await mouse.up();
  await expect.poll(()=>left(1)).toBeGreaterThan(old+24);
  await mouse.click(rect.x+15,rect.y+640);
  await expect(menu).toBeVisible();
  const x = await left(0);
  await move(640,650); await mouse.down(); await move(700,650); await mouse.up();
  await expect.poll(()=>left(0)).toBeGreaterThan(x+44);
  await expect(menu).toHaveCount(0);
  async function wire() {
    await mouse.move(await left(0)+50,(await cards.first().boundingBox())!.y+80);
    await mouse.down({button:'right'});
    const target=(await cards.nth(1).boundingBox())!;
    await mouse.move(target.x-6,target.y+80,{steps:6});
    await expect(cards.nth(1)).toHaveAttribute('data-snap','true');
    await expect(board.locator('.kb-drag path')).toHaveCount(1);
    await mouse.up({button:'right'});
  }
  await wire();
  await button(page,'虚线 · 逻辑关联').click();
  await expect(board.locator('.kb-association .react-flow__edge-path')).not.toHaveCSS('stroke-dasharray','none');
  await expect(page.locator('.kb-tree-row').last()).toHaveCSS('padding-left','0px');
  await button(page,'撤销').click();
  await wire();
  await button(page,'有向 → 递进').click();
  await expect(board.locator('.react-flow__edge-path')).toHaveAttribute('marker-end',/url/);
  await button(page,'撤销').click();
  await wire();
  await button(page,'无向 ─ 下一级').click();
  await expect(board.locator('.react-flow__edge-path')).toHaveCount(1);
  await expect(board.locator('.react-flow__edge-path')).not.toHaveAttribute('marker-end',/url/);
  await expect(page.locator('.kb-tree-row').last()).toHaveCSS('padding-left','14px');
  await button(page,'定位 终点').click();
  await expect(cards.last()).toHaveAttribute('data-active','true');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
});

test('top tabs remove only the target, allow cancellation and undo',async ({page})=>{
  await enter(page);
  const title = page.getByLabel('页面标题');
  await title.fill('第一张');
  await button(page,'新建画布').click();
  await title.fill('第二张');
  await button(page,'删除画布 第一张').click();
  await button(page,'取消').click();
  await expect(title).toHaveValue('第二张');
  await button(page,'删除画布 第一张').click();
  await button(page,'确认删除').click();
  await expect(page.locator('.kb-tab')).toHaveCount(1);
  await expect(title).toHaveValue('第二张');
  await button(page,'撤销').click();
  await expect(page.locator('.kb-tab')).toHaveCount(2);
  await button(page,'删除画布 第二张').click();
  await button(page,'确认删除').click();
  await expect(title).toHaveValue('第一张');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(title).toHaveValue('第一张');
});

test('formula stays stable until a click opens the document editor',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  const file = process.env.ZHITU_INFO_NOTE;
  if (file) await page.locator('input[accept*=".md"]').setInputFiles(file);
  else await page.getByLabel('Markdown 原文').fill('# 03 量化\n'+Array.from({length:10},(_,i)=>
    '## 量化 '+i+'\n格号熵\n\n$$\nH(Q_\\Delta) \\approx h(X)-\\log_2\\Delta\n$$').join('\n'));
  await button(page,'确认导入').click();
  if(file) await page.getByRole('button',{name:/进入 03 量化/}).click();
  const equation = page.locator('.kb-readable .katex-display').last();
  await expect(equation).toBeVisible();
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await equation.scrollIntoViewIfNeeded();
  const handle = await equation.elementHandle();
  const top = (await equation.boundingBox())!.y;
  await page.waitForTimeout(850);
  expect(await handle!.evaluate(e=>e.isConnected)).toBe(true);
  expect((await equation.boundingBox())!.y).toBeCloseTo(top,0);
  await equation.click();
  await expect(page.getByLabel('Markdown 正文')).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('legacy sections keep their root tabs and never lose a sibling on deletion', async ()=>{
  const {applyRemoval} = await import('../src/features/knowledge/deletion');
  const {fresh,addPage,append,pageBy,tabName} = await import('../src/features/knowledge/model');
  const d = fresh();
  const first = pageBy(d);
  d.sections[0].title = '我的旧分区';
  d.sections.push({id:'old2',title:'旧课程',book:d.books[0].id});
  const second = addPage(d,'old2');
  const third = addPage(d,'old2','保留页');
  append(d,third.id,'第三页笔记');
  expect(tabName(d,first)).toBe('我的旧分区');
  applyRemoval(d,{page:second.id},false);
  expect(d.current).toBe(first.id);
  expect(d.sections).toHaveLength(2);
  applyRemoval(d,{page:first.id},false);
  expect(d.current).toBe(third.id);
  expect(d.sections).toHaveLength(1);
  expect(d.blocks[0].text).toBe('第三页笔记');
  applyRemoval(d,{page:third.id},false);
  expect(d.pages).toHaveLength(0);
  expect(d.emptySection).toBe('old2');
});

test('node detail renders math and directory folds independently',async ({page},info)=>{
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 信息论\n熵\n### 量化\n精度与格号熵\n\n$$\nH(Q_\\Delta) \\approx h(X)-\\log_2\\Delta\n$$');
  await page.getByLabel('页面标题').click();
  await button(page,'折叠 信息论').click();
  await expect(button(page,'定位 量化')).toHaveCount(0);
  await expect(page.locator('.kb-row')).toHaveCount(2);
  await button(page,'展开 信息论').click();
  await button(page,'全部收起').click();
  await expect(page.locator('.kb-tree')).toHaveCount(0);
  await button(page,'全部展开').click();
  await expect(button(page,'定位 量化')).toBeVisible();
  await expect(page.locator('.kb-readable .katex')).toHaveCount(1);
  await expect(page.locator('.kb-row')).toHaveCount(2);
  await button(page,'放大目录字号').click();
  await expect(button(page,'定位 量化')).toHaveCSS('font-size','15px');
  await button(page,'自由画布').click();
  await button(page,'折叠 信息论').click();
  await expect(button(page,'定位 量化')).toHaveCount(0);
  await button(page,'文档').click();
  await expect(button(page,'定位 量化')).toBeVisible();
  await button(page,'自由画布').click();
  await button(page,'全部收起').click();
  await expect(page.locator('.kb-tree')).toHaveCount(0);
  await button(page,'全部展开').click();
  await button(page,'自由画布').click();
  const card = page.locator('.kb-card').last();
  await card.dblclick();
  const detail=page.getByRole('dialog',{name:'节点详情'});
  await expect(detail.locator('.katex')).toHaveCount(1);
  await expect(detail.locator('textarea')).toHaveCount(0);
  await button(page,'全屏阅读').click();
  await expect(detail.locator('.kb-detail')).toHaveAttribute('data-full','true');
  await page.screenshot({path:info.outputPath('reading.png')});
  await page.keyboard.press('Escape');
  await expect(detail).toHaveCount(0);
  await card.click();
  await button(page,'查看详情').click();
  await expect(page.locator('.kb-detail .kb-paper-text')).toBeEditable();
  await expect(page.getByLabel('节点正文').locator('[data-markdown]')).toHaveAttribute('data-markdown',/log_2/);
});

test('ZT076 right click marks independent cards, persists in title mode and resets', async ({page}, info) => {
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 起点\n观察\n## 终点\n解释');
  await page.getByLabel('页面标题').click();
  await button(page,'自由画布').click();
  const cards = page.locator('.kb-card');
  const first = cards.filter({hasText:'起点'});
  const second = cards.filter({hasText:'终点'});
  const palette = page.getByRole('group',{name:'颜色',exact:true});
  const background = (card: typeof first) => card.evaluate(el => getComputedStyle(el).backgroundColor);
  const original = await background(first);
  await first.click({button:'right'});
  await expect(palette.getByLabel('默认')).toHaveAttribute('aria-pressed','true');
  await palette.getByLabel('红色').click();
  await expect(first).toHaveAttribute('data-node-color','红');
  expect(await background(first)).not.toBe(original);
  expect(await background(second)).toBe(original);
  await second.click({button:'right'});
  await palette.getByLabel('蓝色').click();
  await expect(second).toHaveAttribute('data-node-color','蓝');
  expect(await background(second)).not.toBe(await background(first));
  await page.screenshot({path:info.outputPath('colors.png')});
  await button(page,'仅标题').click();
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(first).toHaveAttribute('data-mode','仅标题');
  await expect(first).toHaveAttribute('data-node-color','红');
  await expect(second).toHaveAttribute('data-node-color','蓝');
  await first.click({button:'right'});
  await expect(palette.getByLabel('红色')).toHaveAttribute('aria-pressed','true');
  await palette.getByLabel('默认').click();
  await expect(first).not.toHaveAttribute('data-node-color','红');
  expect(await background(first)).toBe(original);
  await button(page,'撤销').click();
  await expect(first).toHaveAttribute('data-node-color','红');
});

test.describe('ZT076 touch', () => {
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('change color via node actions', async ({page},info) => {
    await enter(page);
    await button(page,'自由画布').tap();
    const card = page.locator('.kb-card').first();
    await button(page,'多选').tap();
    await card.tap();
    await button(page,'节点设置').tap();
    await page.screenshot({path:info.outputPath('touch-colors.png')});
    await page.getByRole('group',{name:'颜色'}).getByLabel('紫色').tap();
    await expect(card).toHaveAttribute('data-node-color','紫');
    await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
    await page.reload();
    await expect(card).toHaveAttribute('data-node-color','紫');
  });
});

test('right click guard and alternative link shortcut',async ({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 起点\n观察\n## 终点\n解释');
  await page.getByLabel('页面标题').click();
  await button(page,'自由画布').click();
  const cards=page.locator('.kb-card');
  const a=(await cards.first().boundingBox())!, b=(await cards.last().boundingBox())!;
  await cards.first().click({button:'right'});
  await expect(page.getByRole('dialog',{name:'节点'})).toBeVisible();
  await button(page,'关闭').click();
  const mouse=page.mouse;
  await mouse.move(a.x+60,a.y+45);
  await mouse.down({button:'right'});
  // Drop on open canvas, outside the second card in a vertical layout.
  await mouse.move(Math.max(a.x+a.width,b.x+b.width)+50,a.y+45,{steps:6});
  await mouse.up({button:'right'});
  expect(await page.evaluate(()=>document.body.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})))).toBe(false);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await mouse.move(a.x+60,a.y+45);
  await page.keyboard.down('Alt');
  await mouse.down();
  await mouse.move(b.x+60,b.y+45,{steps:6});
  await mouse.up();
  await page.keyboard.up('Alt');
  await button(page,'有向 → 递进').click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  expect(page.context().pages()).toHaveLength(1);
});

const diamond = `<!-- zt:page map -->
# 信息度量
<!-- zt:block root -->
信息度量
<!-- zt:block end -->
量化
<!-- zt:block left -->
离散
<!-- zt:block right -->
连续
<!-- zt:link root 推出 left -->
<!-- zt:link root 推出 right -->
<!-- zt:link left 进入 end -->
<!-- zt:link right 进入 end -->`;

test('arrange branches, cycles, partial selection and independent blocks',async ()=>{
  const {parseImport} = await import('../src/features/knowledge/markdown');
  const {arrange} = await import('../src/features/knowledge/arrange');
  const d = parseImport(diamond,'course',false);
  const [root,end,left,right] = d.blocks;
  expect(root.canvas.y).toBeLessThan(left.canvas.y);
  expect(left.canvas.y).toBe(right.canvas.y);
  expect(end.canvas.y).toBeGreaterThan(right.canvas.y);
  expect(root.canvas.x).toBe(end.canvas.x);
  const before = structuredClone(d);
  arrange(d,d.current);
  expect(d).toEqual(before);
  left.canvas.width = 525;
  left.canvas.x = right.canvas.x = root.canvas.x;
  left.canvas.y = right.canvas.y = root.canvas.y;
  arrange(d,d.current,[left.id,right.id]);
  expect(d.blocks.slice(0,2)).toEqual(before.blocks.slice(0,2));
  expect(d.links).toEqual(before.links);
  expect(right.canvas.x).toBeGreaterThan(left.canvas.x+525);
  expect(left.canvas.y).toBeGreaterThan(root.canvas.y+root.canvas.height);
  const cycle = parseImport(diamond+'\n<!-- zt:link end 验算 root -->','course',false);
  expect(cycle.links).toHaveLength(5);
  const plain = parseImport(diamond.split('<!-- zt:link')[0]+'<!-- zt:link root 包含 right -->','course',false);
  expect(plain.links).toHaveLength(0);
  expect(plain.blocks[3].parent).toBe(plain.blocks[0].id);
  expect(plain.blocks[3].canvas.y).toBeGreaterThan(plain.blocks[0].canvas.y);
  for (const doc of [plain,cycle,d]) for (const a of doc.blocks) for (const b of doc.blocks) {
    if (a===b) continue;
    const r=a.canvas,s=b.canvas;
    expect(r.x+r.width<=s.x || s.x+s.width<=r.x || r.y+r.height<=s.y || s.y+s.height<=r.y).toBeTruthy();
  }
});

test('canvas arrangement restores dragged positions and viewport on undo',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(diamond);
  await button(page,'确认导入').click();
  await button(page,'自由画布').click();
  const node = page.locator('.react-flow__node').first();
  const pos = ()=>node.evaluate(el=>(el as HTMLElement).style.transform);
  const view = ()=>page.locator('.react-flow__viewport').evaluate(el=>(el as HTMLElement).style.transform);
  const start = await pos();
  const box = (await node.boundingBox())!;
  await page.mouse.move(box.x+80,box.y+90);
  await page.mouse.down();
  await page.mouse.move(box.x+160,box.y+100,{steps:6});
  await page.mouse.up();
  await expect.poll(pos).not.toBe(start);
  const moved = await pos(), camera = await view();
  await button(page,'自动整理').click();
  await expect.poll(pos).toBe(start);
  await button(page,'撤销').click();
  await expect.poll(pos).toBe(moved);
  await expect.poll(view).toBe(camera);
});

test.describe('touch arrangement',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('fits imported branches on a phone',async ({page})=>{
    await enter(page);
    await button(page,'导入').tap();
    await page.getByLabel('Markdown 原文').fill(diamond);
    await button(page,'确认导入').tap();
    await button(page,'自由画布').tap();
    await button(page,'自动整理').tap();
    await expect(page.locator('.kb-card')).toHaveCount(4);
    for (const card of await page.locator('.kb-card').all()) await expect(card).toBeInViewport({ratio:.98});
  });
});

test('direct document editing keeps formula, node and full-screen editing stable',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill('# 试验\n## 定义\n说明\n\n$$\nx^2\n$$\n\n结尾\n## 第二节');
  await button(page,'确认导入').click();
  const row=page.locator('.kb-row').filter({hasText:'定义'}).first();
  await expect(page.locator('.kb-row-actions,.kb-fold')).toHaveCount(0);
  const editor=row.locator('.kb-paper-text');
  const equation=row.locator('.katex-display');
  const handle=await equation.elementHandle();
  await editor.click();
  await editor.evaluate(el=>{
    const t=el.firstChild!;
    window.getSelection()!.collapse(t,t.textContent!.indexOf('说明')+2);
  });
  await page.keyboard.insertText('原地补充');
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('公式前');
  expect(await handle!.evaluate(el=>el.isConnected)).toBe(true);
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('公式后');
  await page.getByLabel('页面标题').click();
  await expect(page.locator('.kb-row')).toHaveCount(2);
  await expect(editor).toContainText(/说明原地补充\s+公式前/);
  await expect(editor).toContainText(/结尾\s+公式后/);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(editor).toContainText(/说明原地补充\s+公式前/);
  await expect(editor).toContainText('公式后');
  await expect(page.locator('.kb-row')).toHaveCount(2);
  await expect(equation).toHaveCount(1);
  await row.locator('.katex-display').click();
  await expect(editor).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page,'自由画布').click();
  await page.locator('.kb-card').filter({hasText:'原地补充'}).dblclick();
  await button(page,'全屏阅读').click();
  await expect(page.locator('.kb-detail .kb-paper-text')).toBeEditable();
  await page.getByLabel('节点正文').fill('## 定义\n新内容 $y^2$');
  await expect(page.locator('.kb-detail[data-full=true] .kb-paper-text .katex')).toHaveCount(1);
  await expect(page.locator('.kb-live-preview')).toHaveCount(0);
  await button(page,'关闭').click();
  await button(page,'文档').click();
  await expect(row).toContainText('新内容');
});

test('renaming a parent and a directed link preserves direction and reading order',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(`<!-- zt:page p -->
# 命名
<!-- zt:block b -->
其次
<!-- zt:block a -->
首先
<!-- zt:block c -->
附注
<!-- zt:link a 推导 b -> -->
<!-- zt:link a 举例 c -- -->`);
  await button(page,'确认导入').click();
  await expect(page.locator('.kb-readable')).toHaveText(['首先','附注','其次']);
  await button(page,'推导').click();
  await page.getByLabel('关系名称').fill('包含');
  await button(page,'保存关系').click();
  await button(page,'自由画布').click();
  const line=page.locator('.react-flow__edge').filter({hasText:'举例'}).locator('.react-flow__edge-interaction');
  const point=await line.evaluate(el=>{
    const path=el as SVGPathElement;
    const p=path.getPointAtLength(path.getTotalLength()/2).matrixTransform(path.getScreenCTM()!);
    return {x:p.x,y:p.y};
  });
  await page.mouse.click(point.x,point.y);
  await page.getByLabel('关系名称').fill('说明');
  await button(page,'保存关系').click();
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(page.locator('.react-flow__edge').filter({hasText:'说明'})).toHaveCount(1);
  await button(page,'文档').click();
  await expect(page.locator('.kb-readable')).toHaveText(['首先','附注','其次']);
  await expect(button(page,'折叠 首先')).toBeVisible();
  await expect(button(page,'定位 附注')).toBeVisible();
  await expect(button(page,'定位 其次')).toBeVisible();
});

test('a single successor aligns with its actual branch',async ()=>{
  const {parseImport} = await import('../src/features/knowledge/markdown');
  const d=parseImport(diamond.replace('<!-- zt:link left 进入 end -->',''),'course',false);
  const [,end,left,right]=d.blocks;
  expect(end.canvas.x).toBe(right.canvas.x);
  expect(end.canvas.x).not.toBe(left.canvas.x);
});

test.describe('touch editing',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('switch from full screen to card editing and insert beside a formula',async ({page})=>{
    await enter(page);
    await expect(page.locator('.kb-left .kb-disclosure .lucide-chevron-right')).toHaveCount(0);
    await button(page,'写正文').tap();
    await page.getByLabel('Markdown 正文').fill('## 量化\n\n$$\nx^2\n$$');
    await button(page,'自由画布').tap();
    await page.locator('.kb-card').tap();
    await button(page,'查看详情').tap();
    await button(page,'全屏阅读').tap();
    await expect(page.locator('.kb-detail .kb-paper-text')).toBeEditable();
    await page.getByLabel('节点正文').fill('## 量化\n\n$$\ny^2\n$$');
    await expect(page.locator('.kb-detail .kb-paper-text .katex')).toHaveCount(1);
    await expect(page.locator('.kb-live-preview')).toHaveCount(0);
    await button(page,'关闭').tap();
    await button(page,'直接编辑').tap();
    await expect(page.getByLabel('节点正文').locator('.katex')).toHaveCount(1);
    await expect(page.getByLabel('节点正文')).not.toContainText('##');
    await button(page,'文档').tap();
    const text=page.locator('.kb-paper-text');
    await text.tap();
    await expect(text).toBeFocused();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('公式后的说明');
    await page.getByLabel('页面标题').tap();
    await expect(text).toContainText('公式后的说明');
    await expect(page.locator('.kb-row')).toHaveCount(1);
    await expect(page.locator('.kb-readable .katex')).toHaveCount(1);
  });
});

test('edges stay on both card boundaries throughout zoomed drag and resize', async ({page},info)=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(`<!-- zt:page p -->
# 拖动检查
<!-- zt:block a -->
离散信息
<!-- zt:block b -->
信息熵
<!-- zt:block c -->
随机事件
<!-- zt:link a 包含 b -- -->
<!-- zt:link a 你好 c -> -->`);
  await button(page,'确认导入').click();
  await button(page,'自由画布').click();
  const board=page.locator('.kb-board'), cards=board.locator('.kb-card');
  await expect(board.locator('.react-flow__edge-path')).toHaveCount(2);
  await cards.first().click();
  const probe=await board.evaluateHandle(root=>{
    const result={frames:0,maxError:0,missing:0,stop:false};
    function sample() {
      const boxes=Array.from(root.querySelectorAll('.kb-card'),el=>el.getBoundingClientRect());
      const paths=root.querySelectorAll<SVGPathElement>('.react-flow__edge-path');
      if (paths.length!==2 || boxes.length!==3) result.missing++;
      for (const path of paths) {
        const target=path.closest('.react-flow__edge')?.textContent?.includes('你好')?2:1;
        for (const i of [0,target]) {
          const point=path.getPointAtLength(i?path.getTotalLength():0).matrixTransform(path.getScreenCTM()!);
          const b=boxes[i];
          const error=Math.abs(Math.max(b.left-point.x,point.x-b.right,b.top-point.y,point.y-b.bottom));
          result.maxError=Math.max(error,result.maxError);
        }
      }
      result.frames++;
      if (!result.stop) requestAnimationFrame(sample);
    }
    sample();
    return result;
  });
  const drag=async (el:ReturnType<Page['locator']>,dx:number,dy:number)=>{
    const b=(await el.boundingBox())!;
    const x=b.x+b.width/2,y=b.y+b.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:16});
    await page.mouse.up();
  };
  await drag(cards.first().locator('.react-flow__resize-control.bottom.right.handle'),-174,-122);
  await expect.poll(async ()=>(await cards.first().boundingBox())!.width).toBeLessThan(150);
  await page.mouse.wheel(0,-140);
  await page.waitForTimeout(400);
  const initial=(await cards.first().boundingBox())!;
  const grip=(await cards.first().locator('.react-flow__resize-control.bottom.right.handle').boundingBox())!;
  const x=grip.x+grip.width/2,y=grip.y+grip.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  for (const delta of [15,40,72,25]) {
    await page.mouse.move(x+delta,y+delta/2);
    await expect.poll(async ()=>{
      const b=(await cards.first().boundingBox())!;
      return Math.max(Math.abs(b.x-initial.x),Math.abs(b.y-initial.y),
        Math.abs(b.width-initial.width-delta),Math.abs(b.height-initial.height-delta/2));
    }).toBeLessThan(1);
  }
  await page.mouse.up();
  const start=(await cards.first().boundingBox())!;
  await drag(cards.first(),155,116);
  await expect.poll(async ()=>(await cards.first().boundingBox())!.x).toBeGreaterThan(start.x+120);
  await drag(cards.nth(1),75,61);
  await drag(cards.first(),-65,18);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  const result=await probe.evaluate(s=>{s.stop=true;return s;});
  await info.attach('edge-geometry',{body:JSON.stringify(result),contentType:'application/json'});
  expect(result.frames).toBeGreaterThan(20);
  expect(result.missing).toBe(0);
  expect(result.maxError).toBeLessThan(1);
  await board.screenshot({path:info.outputPath('edges.png')});
});

test('last page stays deleted and the empty library supports import and creation',async ({page})=>{
  await enter(page);
  const clear=async ()=>{
    await page.locator('.kb-tab-close').click();
    await button(page,'确认删除').click();
    await expect(page.getByText('知识库为空')).toBeVisible();
    await expect(page.locator('.kb-tab')).toHaveCount(0);
    await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  };
  await clear();
  await page.reload();
  await button(page,'导入 Markdown').click();
  await page.getByLabel('Markdown 原文').fill('# 再次导入\n原文');
  await button(page,'确认导入').click();
  await expect(page.getByLabel('页面标题')).toHaveValue('再次导入');
  await clear();
  await button(page,'创建第一张画布').click();
  await expect(page.locator('.kb-tab')).toHaveCount(1);
  await expect(page.getByLabel('页面标题')).toBeVisible();
});

test('dashed associations do not become article structure or change arrangement',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(diamond+'\n<!-- zt:link end 对照 root .. -->');
  await button(page,'确认导入').click();
  await expect(page.locator('.kb-readable')).toHaveText(['信息度量','离散','连续','量化']);
  await expect(page.locator('.kb-backlink')).toHaveCount(4);
  await button(page,'自由画布').click();
  const dashed=page.locator('.kb-association .react-flow__edge-path');
  await expect(dashed).toHaveCount(1);
  await expect(dashed).not.toHaveCSS('stroke-dasharray','none');
  const coords=()=>page.locator('.react-flow__node').evaluateAll(ns=>ns.map(n=>(n as HTMLElement).style.transform));
  const before=await coords();
  await page.getByLabel('关系范围').selectOption('文档主干');
  await expect(dashed).toHaveCount(0);
  await expect(page.locator('.kb-trunk')).toHaveCount(4);
  await page.getByLabel('关系范围').selectOption('全部关系');
  await button(page,'自动整理').click();
  await expect.poll(coords).toEqual(before);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(dashed).toHaveCount(1);
});

test('editing a structured node preserves existing sections and inline math',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill('<!-- zt:page one -->\n# 验证\n<!-- zt:block body -->\n## 原文\n行内 $x^2$ 说明\n### 小节\n内容');
  await button(page,'确认导入').click();
  const text=page.locator('.kb-paper-text');
  const formula=text.locator('.katex');
  const old=await formula.elementHandle();
  await text.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition',{text:'bu',selectionStart:2,selectionEnd:2});
  await cdp.send('Input.insertText',{text:'补充说明'});
  await page.getByLabel('页面标题').click();
  await expect(page.locator('.kb-row')).toHaveCount(1);
  await expect(text).toContainText('补充说明');
  expect(await old!.evaluate(el=>el.isConnected)).toBe(true);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(text).toContainText('补充说明');
  await expect(formula).toHaveCount(1);
});

test('shared region focuses the original notes, closes without deleting and persists',async({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(`<!-- zt:page p -->
# 数学
<!-- zt:block a -->
自信息
<!-- zt:block b -->
信息熵
<!-- zt:block c -->
概率
<!-- zt:link a 推导 b -> -->`);
  await button(page,'确认导入').click();
  await expect(page.locator('.kb-row input[type=checkbox]')).toHaveCount(0);
  await button(page,'自由画布').click();
  const cards=page.locator('.kb-card');
  await cards.first().click();
  await cards.nth(1).click({modifiers:['Control']});
  await button(page,'创建区域').click();
  await page.getByLabel('空间名称').fill('信息论');
  await button(page,'确认创建区域').click();
  await expect(page.locator('.zr-frame')).toHaveCount(1);
  await page.locator('.zr-head>button').first().dblclick();
  await expect(cards).toHaveCount(2);
  await button(page,'文档').click();
  await expect(page.locator('.kb-row')).toHaveCount(2);
  await page.locator('.kb-readable').first().click();
  await page.getByLabel('Markdown 正文').fill('自信息的定义');
  await page.getByLabel('页面标题').click();
  await button(page,'← 返回全局').click();
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText('自信息的定义');
  await button(page,'关闭视野 信息论').click();
  await button(page,'自动整理').click();
  const frame=(await page.locator('.zr-frame').boundingBox())!;
  const outside=(await cards.last().boundingBox())!;
  expect(outside.x>=frame.x+frame.width || outside.y>=frame.y+frame.height ||
    outside.x+outside.width<=frame.x || outside.y+outside.height<=frame.y).toBeTruthy();
  await page.screenshot({path:test.info().outputPath('regions.png')});
  await page.locator('[title=折叠区域]').click();
  await expect(page.locator('.zr-summary')).toHaveCount(1);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await button(page,'展开区域').click();
  await expect(cards).toHaveCount(3);
  await page.setViewportSize({width:390,height:844});
  await button(page,'适应全部').click();
  await expect(page.locator('.zr-head')).toBeInViewport({ratio:.98});
  await page.locator('.zr-head [title="聚焦"]').click();
  await expect(page.getByLabel('页面标题')).toHaveValue('信息论');
});

test('ZT066 fusion, isolated copies, existing targets and stable endpoints',async()=>{
  const {fresh,append,connect,pageBy,blockBy,documentBlocks}=await import('../src/features/knowledge/model');
  const {planSpace}=await import('../src/features/knowledge/spaces');
  const {applyRemoval}=await import('../src/features/knowledge/deletion');
  const d=fresh(),root=pageBy(d);
  d.blocks=[];
  const [a,b,c,e]=['A','B','C','D'].map(t=>append(d,root.id,t));
  connect(d,a.id,b.id,'递进'); connect(d,b.id,c.id,'递进'); connect(d,c.id,e.id,'递进');
  connect(d,b.id,e.id,'对比',true,true);
  const ids=[b.id,c.id,b.id], before=structuredClone(d);
  const {next,stats}=planSpace(d,{kind:'canvas',ids,name:'W'});
  expect(stats).toEqual({nodes:2,internal:1,cross:3});
  expect(d).toEqual(before);
  const w=next.blocks.find(i=>i.window)!;
  expect(next.links).toEqual(d.links);
  expect(blockBy(next,b.id).page).toBe(root.id);
  expect(documentBlocks(next,w.window!).map(i=>i.text)).toEqual(['B','C']);
  expect(documentBlocks(next,root.id).map(i=>i.window?'W':i.text)).toEqual(['A','W','D']);
  expect(blockBy(next,c.id).canvas.x-blockBy(next,b.id).canvas.x).toBe(c.canvas.x-b.canvas.x);
  const dimensions=structuredClone(w.canvas);
  for(let i=2;i<100;i++)append(next,w.window!,String(i));
  expect(w.canvas).toEqual(dimensions);
  expect(blockBy(next,e.id)).toEqual(e);
  for(const kind of ['region','canvas'] as const){
    const copy=planSpace(d,{kind,ids,copy:true,name:'副本'}).next;
    expect(copy.blocks.slice(0,4)).toEqual(d.blocks);
    const twins=copy.blocks.slice(4).filter(i=>!i.window);
    expect(copy.links.slice(4)).toMatchObject([{start:twins[0].id,end:twins[1].id}]);
    twins[0].text='修改'; twins[0].canvas.x=0;
    applyRemoval(copy,{ids:[twins[0].id]},false);
    expect(copy.blocks.slice(0,4)).toEqual(d.blocks);
  }
  const grouped=planSpace(d,{kind:'region',ids,name:'小节'}).next;
  const target=pageBy(grouped).regions![0].id;
  for(const copy of [true,false]){
    const moved=planSpace(grouped,{kind:'existing',ids:[a.id],copy,page:root.id,region:target}).next;
    expect(moved.blocks.filter(i=>i.region===target)).toHaveLength(3);
    expect(moved.blocks).toHaveLength(copy?5:4);
  }
});

test('ZT066 nested region round trip, shared entrances, cycles and copied sources',async()=>{
  const {fresh,append,connect,pageBy,blockBy,addPage}=await import('../src/features/knowledge/model');
  const {planSpace}=await import('../src/features/knowledge/spaces');
  const d=fresh(),p=pageBy(d);
  p.regions=[{id:'r',title:'信息论'},{id:'s',title:'熵',parent:'r'}];
  const a=d.blocks[0],b=append(d,p.id,'公式'),c=append(d,p.id,'演示');
  b.region='s'; b.kind='formula'; b.formula='x^2'; c.region='r'; c.kind='demo';c.js='run()';
  connect(d,a.id,b.id,'说明',false); connect(d,b.id,c.id,'推导'); connect(d,c.id,a.id,'反馈',true,true);
  const child=addPage(d,p.section,'嵌套',p.id), win=append(d,p.id);
  win.window=child.id;win.region='s';
  const original=append(d,child.id,'来源');
  original.source={shared:true,content:'content',canvas:'canvas',node:'node',version:1};
  const ref=append(d,child.id);ref.ref=original.id;
  const ids=[b.id,c.id,win.id];
  const folded=planSpace(d,{kind:'convert',ids:[],region:'r'}).next;
  const wrapper=folded.blocks.find(i=>i.place===p.id&&i.window)!;
  const restored=planSpace(folded,{kind:'expand',ids:[wrapper.id]}).next;
  expect(restored.blocks.map(i=>i.id)).toEqual(d.blocks.map(i=>i.id));
  expect(restored.links).toEqual(d.links);
  expect(blockBy(restored,b.id)).toMatchObject({parent:a.id,parentLabel:'说明',formula:'x^2',region:'s'});
  expect(blockBy(restored,c.id).canvas.y-blockBy(restored,b.id).canvas.y).toBe(c.canvas.y-b.canvas.y);
  expect(pageBy(restored).regions?.map(r=>r.title)).toEqual(['信息论','熵']);
  expect(()=>planSpace(d,{kind:'existing',ids,page:p.id,region:'s'})).toThrow(/自身|后代/);
  expect(()=>planSpace(d,{kind:'existing',ids,page:child.id})).toThrow(/自身|后代|循环/);
  append(folded,p.id).window=wrapper.window;
  expect(()=>planSpace(folded,{kind:'expand',ids:[wrapper.id]})).toThrow(/其他入口/);
  const clone=planSpace(d,{kind:'canvas',ids,copy:true,name:'独立'}).next;
  const twin=clone.blocks.find(i=>i.text==='来源'&&i.id!==original.id)!;
  expect(twin.source?.shared).toBeFalsy();
  expect(clone.blocks.some(i=>i.ref===twin.id)).toBeTruthy();
  expect(clone.blocks.find(i=>i.id!==b.id&&i.kind==='formula')?.parent).toBeFalsy();
});

test('ZT066 region conversion, external navigation, recovery and document',async({page},info)=>{
  test.slow();
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(`<!-- zt:page theory -->
# 通信原理
<!-- zt:block a -->
信源与信道
<!-- zt:block b -->
自信息 · 小概率事件带来更多信息
<!-- zt:block c -->
信息熵 · 自信息的期望
<!-- zt:block d -->
编码效率
<!-- zt:link a 递进 b -->
<!-- zt:link b 递进 c -->
<!-- zt:link c 递进 d -->
<!-- zt:link b 对比 d .. -->`);
  await button(page,'确认导入').click();
  await button(page,'自由画布').click();
  const cards=page.locator('.kb-card');
  await cards.nth(1).click();
  await cards.nth(2).click({modifiers:['Control']});
  await button(page,'创建区域').click();
  await page.getByLabel('空间名称').fill('信息论');
  await button(page,'确认创建区域').click();
  await button(page,'自动整理').click();
  const shot=async(name:string)=>{
    await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
    await page.mouse.move(1,1);
    await page.waitForTimeout(450);
    await page.screenshot({path:process.env.ZT066_SHOTS?process.env.ZT066_SHOTS+'/'+name+'.png':info.outputPath(name+'.png')});
  };
  await shot('region');
  await page.locator('.zr-head summary').click();
  await button(page,'转为独立画布').click();
  await page.keyboard.press('Escape');
  await expect(cards).toHaveCount(4);
  if(!await button(page,'转为独立画布').isVisible()) await page.locator('.zr-head summary').click();
  await button(page,'转为独立画布').click();
  await button(page,'确认转为独立画布').click();
  await expect(cards).toHaveCount(3);
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);
  await button(page,'适应全部').click();
  await expect(page.locator('.zs-mini')).toContainText('2 个节点');
  await shot('canvas');
  await page.reload();
  await cards.filter({hasText:'信息论'}).dblclick({position:{x:15,y:85}});
  await expect(cards).toHaveCount(2);
  await page.getByLabel('外部关联').selectOption({index:2});
  await expect(cards).toHaveCount(3);
  await expect(page.getByText('← 返回原视野')).toHaveCount(0);
  await page.locator('.zr-trail').getByRole('button',{name:'信息论',exact:true}).click();
  await expect(cards).toHaveCount(2);
  await button(page,'文档').click();
  await expect(page.locator('.kb-readable')).toHaveCount(2);
  await shot('document');
  await button(page,'关闭画布视野 信息论').click();
  await expect(cards).toHaveCount(3);
  await expect(page.locator('.zs-mini')).toContainText('2 个节点');
});

test.describe('ZT066 simulated touch',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('selection, copy and undo',async({page})=>{
    await enter(page);
    await button(page,'自由画布').tap();
    await button(page,'多选').tap();
    await page.locator('.kb-card').first().tap();
    await button(page,'创建画布').tap();
    await button(page,'独立复制').tap();
    await button(page,'确认创建画布').tap();
    await expect(page.locator('.zs-mini')).toHaveCount(1);
    await button(page,'撤销').tap();
    await expect(page.locator('.zs-mini')).toHaveCount(0);
  });
});

test('ZT066 scoped insertion, export, snapshots and surviving a source deletion',async()=>{
  const {fresh,pageBy,append,insertBeside,documentBlocks,exportText,regionRows,blockBy,addPage}=await import('../src/features/knowledge/model');
  const {planSpace}=await import('../src/features/knowledge/spaces');
  const {applyRemoval}=await import('../src/features/knowledge/deletion');
  const {inside,switchRegion}=await import('../src/features/knowledge/regions');
  const {splitHeadings}=await import('../src/features/knowledge/markdown');
  const d=fresh(),p=pageBy(d);
  const outside=d.blocks[0];outside.text='外部';
  const first=append(d,p.id,'熵'),gap=append(d,p.id,'间隔'),last=append(d,p.id,'信道');
  const {next,region}=planSpace(d,{kind:'region',name:'信息论',ids:[first.id,last.id]});
  const home=pageBy(next);
  home.regions![0].display='展开为章节';
  expect(regionRows(next,home,()=>true).map(row=>row.b.id)).toEqual([outside.id,first.id,last.id,gap.id]);
  switchRegion(home,region);
  const f=insertBeside(next,first.id,true);
  f.kind='formula';f.formula='H(X)';
  const demo=append(next,home.id);demo.kind='demo';demo.js='run()';demo.html='<i>示例</i>';demo.css='i{}';
  expect(f.region).toBe(region);expect(demo.region).toBe(region);
  const md=exportText(next,home,'信息论',b=>inside(home,b));
  expect(md).toContain('H(X)');expect(md).toContain('run()');expect(md).not.toContain('间隔');
  switchRegion(home,'');
  const ref=append(next,p.id);ref.ref=outside.id;
  const target=addPage(next,p.section,'终点');
  const copy=planSpace(next,{kind:'existing',ids:[ref.id],page:target.id,copy:true}).next;
  const snapshot=documentBlocks(copy,target.id)[0];
  expect(snapshot.text).toBe('外部');expect(snapshot.ref).toBeFalsy();
  const moved=planSpace(copy,{kind:'existing',page:target.id,ids:[first.id]}).next;
  const item=blockBy(moved,first.id);item.text='正文\n## 推导';splitHeadings(moved,item);
  expect(documentBlocks(moved,p.id).some(b=>b.text.includes('推导'))).toBeFalsy();
  applyRemoval(moved,{page:p.id},false);
  expect(documentBlocks(moved,target.id).map(b=>b.text)).toContain('## 推导');
  expect(moved.blocks.every(b=>b.page===target.id)).toBeTruthy();
});

test('ZT066 selecting a whole region keeps nested frames, selecting one sibling does not',async()=>{
  const {fresh,pageBy,append,blockBy}=await import('../src/features/knowledge/model');
  const {planSpace}=await import('../src/features/knowledge/spaces');
  const d=fresh(),p=pageBy(d);
  p.regions=[{id:'outer',title:'信息论'},{id:'inner',title:'编码',parent:'outer'}];
  const a=append(d,p.id,'A'),b=append(d,p.id,'B'),c=append(d,p.id,'C');
  a.region='outer';b.region=c.region='inner';
  const partial=planSpace(d,{kind:'canvas',ids:[b.id],name:'局部'});
  expect(blockBy(partial.next,c.id)).toEqual(c);
  expect(pageBy(partial.next,partial.target).regions||[]).toHaveLength(0);
  for(const copy of [true,false]){
    const {next,target}=planSpace(d,{kind:'canvas',ids:[a.id,b.id,c.id],name:'全集',copy});
    const frames=pageBy(next,target).regions!;
    expect(frames.map(r=>r.title)).toEqual(['信息论','编码']);
    expect(frames[1].parent).toBe(frames[0].id);
    expect(next.blocks.filter(i=>i.region===frames[1].id&&i.place===target)).toHaveLength(2);
    if(copy){
      expect(frames[0].id).not.toBe('outer');
      expect(pageBy(next).regions).toEqual(p.regions);
    }
  }
});

test('ZT066 independent copy remains separate after refresh, delete and undo',async({page})=>{
  test.slow();
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill('<!-- zt:page course -->\n# 信源\n<!-- zt:block a -->\n原始信息\n<!-- zt:block b -->\n编码效率');
  await button(page,'确认导入').click();
  const rows=page.locator('.kb-readable');
  await rows.first().click({modifiers:['Control']});
  await button(page,'创建画布').click();
  await page.getByLabel('空间名称').fill('练习');
  await button(page,'独立复制').click();
  await button(page,'确认创建画布').click();
  await page.locator('.kb-window .kb-entry').click();
  await button(page,'文档').click();
  await rows.first().click();
  await page.getByLabel('Markdown 正文').fill('副本内容');
  await page.getByLabel('页面标题').click();
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(rows).toHaveText(['副本内容']);
  await rows.first().click({modifiers:['Control']});
  await button(page,'删除所选').click();
  await button(page,'确认删除').click();
  await expect(rows).toHaveCount(0);
  await button(page,'撤销').click();
  await expect(rows).toHaveText(['副本内容']);
  await button(page,'关闭画布视野 练习').click();
  await expect(rows).toHaveText(['原始信息','编码效率']);
});

test('straight fan uses separate exits, no curves or penetration of a sibling',async()=>{
  const {route}=await import('../src/features/knowledge/routes');
  const root={x:0,y:0,w:151,h:93};
  const children=Array.from({length:7},(_,i)=>({...root,x:(i-3)*334,y:344}));
  const ports=children.map(child=>{
    const [path]=route(root,child,[root,...children]);
    expect(path).toMatch(/^M[^ ]+ L[^ ]+$/);
    const [x1,y1,x2,y2]=path.slice(1).split(/,| L/).map(Number);
    expect(y1).toBe(root.h);
    expect(y2).toBe(child.y-child.h);
    expect(Math.abs(x2-child.x)).toBeLessThan(child.w);
    return x1;
  });
  expect(ports).toEqual([...ports].sort((a,b)=>a-b));
  expect(new Set(ports).size).toBe(7);
});

test('rightward arrangement keeps converging paths aligned',async ({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(diamond);
  await button(page,'确认导入').click();
  await button(page,'自由画布').click();
  await page.getByLabel('整理方向').selectOption('right');
  const cards=page.locator('.kb-card');
  const x=async (i:number)=>(await cards.nth(i).boundingBox())!.x;
  await expect.poll(async ()=>await x(2)-await x(0)).toBeGreaterThan(50);
  expect(await x(2)).toBeCloseTo(await x(3),0);
  expect(await x(1)).toBeGreaterThan(await x(3));
});

test('uneven channel branches stay together despite dashed cross-links',async ()=>{
  const {parseImport}=await import('../src/features/knowledge/markdown');
  const {arrange}=await import('../src/features/knowledge/arrange');
  const blocks=['root','a','b','a1','b1','a2','a3','a4'].map(id=>'<!-- zt:block '+id+' -->\n'+id);
  const links=['root a','root b','a a1','b b1','a a2','a a3','a1 a4'].map(pair=>'<!-- zt:link '+pair.replace(' ',' 包含 ')+' -->');
  const d=parseImport(['<!-- zt:page ch -->','# 信道',...blocks,...links,'<!-- zt:link a4 参考 b1 .. -->'].join('\n'),'course',false);
  const run=()=>arrange(d,d.current,[],false,'right');
  run();
  const [root,a,b,a1,b1,a2,a3,a4]=d.blocks.map(v=>v.canvas);
  expect(root.x+root.width).toBeLessThan(a.x);
  expect(a.x).toBe(b.x);
  expect(a1.x+a1.width).toBeLessThan(a4.x);
  expect(Math.max(...[a,a1,a2,a3,a4].map(v=>v.y+v.height))).toBeLessThan(Math.min(b.y,b1.y));
  const snapshot=structuredClone(d);
  run();
  expect(d).toEqual(snapshot);
});

test('ZT077 select then double-click text, live detail and heading removal',async({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill('## 大标题\n正文\n### 小标题\n解释');
  await page.getByLabel('页面标题').click();
  const fields=page.locator('.kb-row .kb-paper-text');
  await expect(fields).toHaveCount(2);
  await button(page,'自由画布').click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await page.locator('.kb-card .kb-markdown h3').click({position:{x:8,y:10}});
  await expect(page.getByLabel('节点正文')).toHaveCount(0);
  await page.locator('.kb-card .kb-markdown h3').dblclick({position:{x:8,y:10}});
  await expect(page.getByLabel('节点正文')).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await button(page,'文档').click();
  await fields.last().click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Backspace');
  await expect(fields).toHaveCount(1);
  await expect(fields.last()).toContainText('小标题');
  await button(page,'自由画布').click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(0);
  await expect(page.locator('.kb-card')).toHaveCount(1);
  await button(page,'文档').click();
  await button(page,'撤销').click();
  await expect(fields).toHaveCount(2);
  await button(page,'自由画布').click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await page.locator('.kb-card').last().dblclick({position:{x:10,y:100}});
  const detail=page.locator('.kb-detail .kb-paper-text');
  await detail.fill('推导 $x^2$');
  await expect(detail.locator('.katex')).toHaveCount(1);
  await expect(page.locator('.kb-live-preview')).toHaveCount(0);
  await page.keyboard.insertText(' 结束');
  await expect(detail).toContainText('结束');
  await button(page,'关闭').click();
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(page.locator('.kb-card .katex')).toHaveCount(1);
});

test('ZT069 Ctrl drag, right-click target and editable straight edge',async({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill(diamond+'\n<!-- zt:link left 相关 right .. -->');
  await button(page,'确认导入').click();
  await button(page,'自由画布').click();
  await button(page,'适应全部').click();
  await page.waitForTimeout(500);
  const cards=page.locator('.kb-card');
  const positions=async()=>cards.evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().x));
  const names=await cards.allTextContents();
  const before=await positions();
  const box=(await cards.filter({hasText:'离散'}).boundingBox())!;
  await page.keyboard.down('Control');
  await page.mouse.move(box.x+20,box.y+35);
  await page.mouse.down();
  await page.mouse.move(box.x+65,box.y+35,{steps:8});
  await page.mouse.up();
  await page.keyboard.up('Control');
  const after=await positions();
  for(const i of [0,1,2,3])expect(Math.abs(after[i]-before[i]-(/离散|量化/.test(names[i])?45:0))).toBeLessThan(2);
  await button(page,'撤销').click();
  await expect.poll(positions).toEqual(before);
  await cards.first().click();
  await cards.filter({hasText:'量化'}).click({button:'right'});
  await button(page,'有向 → 递进').click();
  await expect(page.locator('.kb-trunk')).toHaveCount(5);
  const line=page.locator('.kb-trunk .react-flow__edge-path').first();
  const point=await line.evaluate(el=>{
    const path=el as SVGPathElement;
    const p=path.getPointAtLength(path.getTotalLength()/2).matrixTransform(path.getScreenCTM()!);
    return {x:p.x,y:p.y};
  });
  await page.mouse.click(point.x+4,point.y);
  await button(page,'反转连线').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.kb-trunk')).toHaveCount(5);
});

test('ZT069 outline edits preserve explicit links and branch traversal terminates',async()=>{
  const {fresh,append,pageBy,connect}=await import('../src/features/knowledge/model');
  const {branch,setText}=await import('../src/features/knowledge/editing');
  const d=fresh(),p=pageBy(d);
  d.blocks=[];
  const a=append(d,p.id,'## A'),b=append(d,p.id,'### B',a.id),c=append(d,p.id,'#### C',b.id);
  const manual=append(d,p.id,'#### 手工'),outside=append(d,p.id,'## D');
  connect(d,b.id,manual.id,'证明',false);
  connect(d,c.id,a.id,'回环');
  connect(d,b.id,outside.id,'相关',true,true);
  const links=structuredClone(d.links),geometry=d.blocks.map(i=>({...i.canvas}));
  expect(new Set(branch(d,d.blocks,[a.id]))).toEqual(new Set([a.id,b.id,c.id,manual.id]));
  setText(d,b,'B');
  expect(b.parent).toBeFalsy();expect(c.parent).toBe(a.id);
  expect(manual).toMatchObject({parent:b.id,parentLabel:'证明'});
  setText(d,b,'### B');
  expect(b.parent).toBe(a.id);expect(c.parent).toBe(b.id);
  expect(d.links).toEqual(links);
  expect(d.blocks.map(i=>i.canvas)).toEqual(geometry);
});

test('ZT071 live heading keyboard, sibling, merge, deletion and undo',async({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  const fields=page.locator('.kb-row .kb-paper-text');
  const type=async(text:string)=>page.keyboard.type(text,{delay:35});
  await type('# Root');
  await page.keyboard.press('Shift+Enter');
  await type('body');
  await page.keyboard.press('Enter');
  await type('## ');
  await expect(fields).toHaveCount(2,{timeout:4000});
  await type('Alpha');
  await page.keyboard.press('Enter');
  await expect(fields).toHaveCount(3);
  await type('Beta');
  await expect(fields.nth(2)).toHaveText('Beta');
  await page.keyboard.press('Tab');
  await expect(fields.last()).toHaveAttribute('data-level','3');
  await page.keyboard.press('Shift+Tab');
  await expect(fields.last()).toHaveAttribute('data-level','2');
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Backspace');
  await expect(fields).toHaveCount(2);
  await expect(fields.last()).toContainText(/Alpha\s+Beta/);
  await page.keyboard.press('Control+z');
  await expect(fields).toHaveCount(3);
  await fields.first().click();
  await page.getByLabel('删除此节点').first().click();
  await expect(page.getByRole('dialog')).toContainText('保留 2 个直属子节点');
  await button(page,'确认删除').click();
  await expect(fields).toHaveCount(2);
  await expect(fields.first()).toHaveAttribute('data-level','1');
  await page.keyboard.press('Control+z');
  await expect(fields).toHaveCount(3);
  await fields.first().click();
  await page.getByLabel('删除此节点').first().click();
  await page.getByRole('checkbox',{name:/删除整个章节/}).check();
  await button(page,'确认删除').click();
  await expect(fields).toHaveCount(0);
  await button(page,'撤销').click();
  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card')).toHaveCount(3);
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
});

test('ZT071 merge remaps incoming references, preserves assets and promotes descendants',async()=>{
  const {fresh,pageBy,append,connect,detachParent}=await import('../src/features/knowledge/model');
  const {paragraphStyle}=await import('../src/features/knowledge/outline');
  const d=fresh(),p=pageBy(d);
  d.blocks=[];
  const a=append(d,p.id,'# A'),b=append(d,p.id,'## B\n![图](/asset)',a.id);
  const c=append(d,p.id,'### C',b.id),e=append(d,p.id,'# D');
  const ref=append(d,p.id);ref.ref=b.id;
  connect(d,b.id,e.id,'关联',true,true);
  paragraphStyle(d,b.id,0);
  expect(a.text).toContain('B\n![图](/asset)');
  expect(c).toMatchObject({parent:a.id,text:'## C'});
  expect(ref.ref).toBe(a.id);
  expect(d.links[0]).toMatchObject({start:a.id,end:e.id,logical:true});
  connect(d,c.id,e.id,'递进');
  expect(e.text).toBe('# D');
  connect(d,c.id,e.id,'包含',false);
  expect(e.text).toBe('### D');
  detachParent(d,e);
  expect(e.text).toBe('# D');
});

test('ZT072 cross-branch arrows order the directory and text without changing parents',async({page})=>{
  await enter(page);
  await button(page,'导入').click();
  await page.getByLabel('Markdown 原文').fill([
    '<!-- zt:page rank -->','# 顺序',
    '<!-- zt:block a -->','甲章','<!-- zt:block aa -->','甲节',
    '<!-- zt:block b -->','乙章','<!-- zt:block bb -->','乙节',
    '<!-- zt:link a 包含 aa -- -->','<!-- zt:link b 包含 bb -- -->'
  ].join('\n'));
  await button(page,'确认导入').click();
  const tree=page.locator('.kb-tree-row .kb-name');
  await expect(tree).toHaveText(['甲章','甲节','乙章','乙节']);
  await button(page,'自由画布').click();
  await button(page,'适应全部').click();
  const cards=page.locator('.kb-card');
  await button(page,'折叠 甲章').click();
  await cards.filter({hasText:'乙节'}).click();
  await cards.filter({hasText:'甲节'}).click({button:'right'});
  await button(page,'有向 → 递进').click();
  const result=['乙章','乙节','甲章','甲节'];
  await expect(tree).toHaveText(result);
  await button(page,'文档').click();
  await button(page,'定位 甲节').click();
  await expect(page.locator('.kb-selection')).toHaveCount(0);
  await expect(page.getByLabel('节点操作')).toHaveCount(0);
  await expect(page.getByLabel('删除此节点')).toHaveCount(4);
  await expect(page.locator('.kb-readable')).toHaveText(result);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(tree).toHaveText(result);
  await expect(page.locator('.kb-tree-row').nth(1)).toHaveCSS('padding-left','14px');
  await expect(page.locator('.kb-readable')).toHaveText(result);
});

test('ZT073 document directory follows editing before saving or blurring',async({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill(Array.from({length:36},(_,i)=>'## 章节'+i).join('\n'));
  const fields=page.locator('.kb-row .kb-paper-text');
  await expect(fields).toHaveCount(36);
  await button(page,'定位 章节0').click();
  await fields.last().click();
  const current=page.locator('.kb-tree-row[data-current=true] .kb-name');
  await expect(current).toHaveText('章节35');
  await expect(current).toBeInViewport();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText('更新');
  expect(await current.textContent()).toBe('章节35更新');
  await expect(fields.last()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(current.locator('..')).toHaveCSS('padding-left','14px');
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('新小节');
  await expect(current).toHaveText('新小节');
  await expect(current).toBeInViewport();
});

test('ZT074 complete HTML becomes an interactive child while ordinary snippets remain code',async({page})=>{
  await enter(page);
  await button(page,'导入').click();
  const html='<!doctype html><html><head><title>计数</title></head><body><button id="inc">0</button><script>const b=document.querySelector("#inc");b.onclick=()=>b.textContent=+b.textContent+1;</script></body></html>';
  await page.getByLabel('Markdown 原文').fill(['# 实验课','## 操作','讲解','```html','<b>仅示例</b>','```','**交互演示：计数实验**','```html',html,'```','后续说明'].join('\n'));
  await expect(page.getByRole('dialog')).toContainText('1 个交互演示');
  await button(page,'确认导入').click();
  await expect(page.locator('.kb-row pre')).toHaveText('<b>仅示例</b>\n');
  await expect(page.locator('.kb-row').last()).toContainText('后续说明');
  const frame=page.frameLocator('.kb-demo-frame').locator('#inc');
  await frame.click();
  await expect(frame).toHaveText('1');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await button(page,'自由画布').click();
  await button(page,'定位 计数实验').click();
  await frame.click();
  await expect(frame).toHaveText('1');
  await expect(page.locator('.kb-card .kb-demo-frame')).toHaveCount(1);
});

test('ZT074 demo round trip preserves the three sources',async()=>{
  const {fresh,pageBy,exportText}=await import('../src/features/knowledge/model');
  const {parseImport}=await import('../src/features/knowledge/markdown');
  const d=fresh(), p=pageBy(d);
  const source={kind:'demo',text:'实验一',html:'<button>运行</button>',css:'button{color:red}',js:'document.title="完成"'};
  Object.assign(d.blocks[0],source);
  const result=parseImport(exportText(d,p),p.section,false);
  expect(result.blocks.filter(b=>b.kind==='demo')).toMatchObject([source]);
});

test.describe('ZT074 mobile',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  test('inline demo receives touches in a document',async({page})=>{
    await enter(page);
    await button(page,'导入').tap();
    await page.getByLabel('Markdown 原文').fill(['# 触控','## 实验','```html','<html><body><button>起点</button><script>document.querySelector("button").onclick=e=>e.target.textContent="完成"</script></body></html>','```'].join('\n'));
    await button(page,'确认导入').tap();
    const target=page.frameLocator('.kb-demo-frame').locator('button');
    await target.tap();
    await expect(target).toHaveText('完成');
  });
});

test('ZT075 swap distant tabs, keep active page and undo',async({page})=>{
  await enter(page);
  const field=page.getByLabel('页面标题');
  for(const name of ['第一章','第二章','第三章']){
    if(name!=='第一章')await button(page,'新建画布').click();
    await field.fill(name);
  }
  const tabs=page.locator('[data-tab-group=page]');
  await tabs.first().dragTo(tabs.last());
  await expect(tabs).toHaveText(['第三章','第二章','第一章']);
  await expect(field).toHaveValue('第三章');
  await button(page,'撤销').click();
  await expect(tabs).toHaveText(['第一章','第二章','第三章']);
  await tabs.last().dragTo(tabs.first());
  await expect(tabs).toHaveText(['第三章','第二章','第一章']);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(tabs).toHaveText(['第三章','第二章','第一章']);
  await tabs.first().press('Alt+ArrowRight');
  await expect(tabs).toHaveText(['第二章','第三章','第一章']);
  await tabs.first().click();
  await expect(field).toHaveValue('第二章');
});

test.describe('ZT075 touch tabs',()=>{
  test.use({viewport:{width:430,height:850},hasTouch:true,isMobile:true});
  test('drag by grip',async({page})=>{
    await enter(page);
    const title=page.getByLabel('页面标题');
    await title.fill('甲');
    await button(page,'新建画布').tap();
    await title.fill('乙');
    const tabs=page.locator('[data-tab-group=page]');
    const grip=(await tabs.first().locator('.kb-grip').boundingBox())!;
    const end=(await tabs.last().boundingBox())!;
    const client=await page.context().newCDPSession(page);
    const y=grip.y+grip.height/2;
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:grip.x+14,y}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:end.x+end.width/2,y}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(tabs).toHaveText(['乙','甲']);
    await expect(title).toHaveValue('乙');
  });
});

test('ZT077 mixed emphasis survives canvas drag, editing and reload', async ({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  const field=page.getByLabel('Markdown 正文');
  await field.fill('信道容量');
  await field.press('Control+a');
  await button(page,'加粗').click();
  await button(page,'文字红色').click();
  await expect(field.locator('.zt-ink-red strong')).toHaveText('信道容量');
  await button(page,'自由画布').click();
  const card=page.locator('.kb-card').first();
  const ink=card.locator('.zt-ink-red');
  await ink.click();
  await expect(card).toHaveAttribute('data-active','true');
  const pos=(await ink.boundingBox())!;
  await page.mouse.move(pos.x+5,pos.y+5);
  await page.mouse.down();
  await page.mouse.move(pos.x+65,pos.y+5,{steps:6});
  await page.mouse.up();
  await expect.poll(async ()=>(await ink.boundingBox())!.x).toBeGreaterThan(pos.x+48);
  await expect(page.getByLabel('节点正文')).toHaveCount(0);
  await ink.click({button:'right'});
  await page.getByRole('group',{name:'颜色',exact:true}).getByLabel('蓝色').click();
  await page.keyboard.press('Escape');
  await ink.dblclick();
  const body=page.getByLabel('节点正文');
  await body.press('Control+a');
  await button(page,'高亮').click();
  await body.press('Escape');
  await expect(card.locator('.zt-ink-highlight strong')).toHaveText('信道容量');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(card.locator('.zt-ink-highlight strong')).toHaveText('信道容量');
  await expect(card).toHaveAttribute('data-node-color','蓝');
});

test.describe('ZT077 touch selection',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  test('apply and remove inline marks without disturbing nearby math',async({page})=>{
    await enter(page);
    await button(page,'写正文').tap();
    const field=page.getByLabel('Markdown 正文');
    await field.fill('容量上限 $C$');
    await field.evaluate(el=>{
      const text=el.firstChild!;
      window.getSelection()!.setBaseAndExtent(text,0,text,4);
    });
    await button(page,'删除线').tap();
    await expect(field.locator('s')).toHaveText('容量上限');
    await button(page,'清除强调').tap();
    await expect(field.locator('s')).toHaveCount(0);
    await expect(field.locator('.katex')).toHaveCount(1);
    await expect(field).toContainText('容量上限');
  });
});

test('ZT078 visual title, multiline styling and live inline math survive reload',async({page})=>{
  await enter(page);
  await button(page,'自由画布').click();
  const board=(await page.locator('.kb-board').boundingBox())!;
  await page.mouse.dblclick(board.x+board.width-355,board.y+250);
  const title=page.getByLabel('节点标题');
  await title.fill('信道容量');
  await title.press('Control+a');
  await button(page,'加粗').click();
  await button(page,'文字红色').click();
  await expect(title.locator('.zt-ink-red')).toHaveText('信道容量');
  await title.press('Enter');
  const body=page.getByLabel('节点正文');
  await body.fill('第一行\n$x^2$\n第二行');
  await expect(body.locator('.katex')).toHaveCount(1);
  await body.press('Control+a');
  await button(page,'加粗').click();
  await button(page,'文字蓝色').click();
  await expect(body.locator('.zt-ink-blue')).toHaveCount(2);
  await expect(body).not.toContainText('**');
  await expect(body).not.toContainText('zt:');
  await expect(body.locator('.katex')).toHaveCount(1);
  await body.press('Escape');
  const card=page.locator('.kb-card').last();
  await expect(card.locator('.zt-ink-blue strong')).toHaveCount(2);
  await expect(card.locator('.zt-ink-red strong')).toHaveText('信道容量');
  await card.locator('.kb-card-title').dblclick();
  await expect(title).toBeFocused();
  await expect(body.locator('.katex')).toHaveCount(1);
  await body.locator('[data-markdown]').dblclick();
  const math=page.locator('math-field');
  await expect(math).toBeVisible();
  await math.press('Control+a');
  await page.keyboard.type('a+5');
  await button(page,'完成').click();
  await expect(body.locator('annotation')).toContainText('a+5');
  await body.press('Escape');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(card.locator('.zt-ink-blue strong')).toHaveCount(2);
  await expect(card.locator('.zt-ink-red strong')).toHaveText('信道容量');
  await expect(card.locator('annotation')).toContainText('a+5');
});

test('ZT078 standalone formula edits visually without exposing source',async({page})=>{
  await enter(page);
  await button(page,'自由画布').click();
  const board=(await page.locator('.kb-board').boundingBox())!;
  await page.mouse.click(board.x+board.width-340,board.y+300);
  await button(page,'公式节点').click();
  const math=page.locator('math-field');
  await expect(math).toBeVisible();
  await expect(page.getByLabel('公式 LaTeX')).toHaveCount(0);
  await math.press('Control+a');
  await page.keyboard.type('3+4');
  await button(page,'完成').click();
  await expect(page.locator('.kb-formula annotation')).toContainText('3+4');
});

test('ZT078 document selection preserves heading and formula across lines',async({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  const field=page.getByLabel('Markdown 正文');
  await field.fill('## 容量\n第一行\n$x^2$\n第二行');
  await field.press('Control+a');
  await button(page,'加粗').click();
  await button(page,'文字紫色').click();
  await expect(field.locator('.zt-ink-purple strong')).toHaveCount(3);
  await expect(field.locator('.katex')).toHaveCount(1);
  await expect(field).toHaveAttribute('data-level','2');
  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card .zt-ink-purple strong')).toHaveCount(3);
});

test('ZT079 document Ctrl+B toggles selection and newly typed text',async({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  const field=page.getByLabel('Markdown 正文');
  await field.fill('选中加粗');
  await field.press('Control+a');
  await field.press('Control+b');
  await expect(field.locator('strong')).toHaveText('选中加粗');
  await field.press('Control+b');
  await expect(field.locator('strong')).toHaveCount(0);
  await field.press('End');
  await field.press('Control+b');
  await page.keyboard.type('Bold text');
  await field.press('Control+b');
  await page.keyboard.insertText('正文');
  await expect(field.locator('strong')).toHaveText('Bold text');
  await expect(field).toHaveText('选中加粗Bold text正文');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  await page.reload();
  await expect(page.locator('.kb-paper-text strong')).toHaveText('Bold text');
});

test('ZT079 wheel zoom settles once on a large board and persists',async({page})=>{
  await enter(page);
  await button(page,'写正文').click();
  await page.getByLabel('Markdown 正文').fill(Array.from({length:100},(_,i)=>'## 节点'+i).join('\n'));
  await page.getByLabel('页面标题').click();
  await button(page,'自由画布').click();
  await expect(page.locator('.kb-card')).toHaveCount(100);
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  const board=page.locator('.kb-board');
  await board.evaluate(async el=>{
    const clone=window.structuredClone;
    el.setAttribute('data-copies','0');
    window.structuredClone=(value,options)=>{
      if(value && typeof value==='object' && 'blocks' in value && 'pages' in value)el.setAttribute('data-copies',String(Number(el.getAttribute('data-copies'))+1));
      return clone(value,options);
    };
    for (const deltaY of [2,2,2,2,592]){
      el.dispatchEvent(new WheelEvent('wheel',{deltaY,clientX:700,clientY:320,bubbles:true,cancelable:true}));
      await new Promise(requestAnimationFrame);
    }
  });
  const meter=page.locator('button[title="恢复 100%"]');
  await expect(meter).toHaveText('44%');
  await expect(board).toHaveAttribute('data-copies','1');
  await expect(button(page,'保存知识库')).toHaveAttribute('title','已保存');
  expect(Number(await board.getAttribute('data-copies'))).toBeLessThanOrEqual(2);
  await page.reload();
  await expect(meter).toHaveText('44%');
});
