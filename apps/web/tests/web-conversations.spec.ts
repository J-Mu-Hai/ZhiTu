import { expect, test } from '@playwright/test';

test('manual conversations keep user messages, archive and never fabricate replies', async ({ page }) => {
  await page.goto('/workspace/conversations');
  await page.getByRole('button', { name: '还没有账户？注册' }).click();
  await page.getByLabel('显示名').fill('会话测试');
  await page.getByLabel('邮箱或手机号').fill(`chat-${Date.now()}@example.com`);
  await page.getByLabel('密码', { exact: true }).fill('ChatFlow88!');
  await page.getByRole('button', { name: '创建账户' }).click();
  await page.getByRole('link', { name: '对话', exact: true }).click();

  await expect(page.getByText('AI 能力尚未接入')).toBeVisible();
  await page.getByRole('button', { name: '新建会话' }).click();
  await page.getByLabel('会话标题').fill('全局记录');
  await page.getByRole('button', { name: '创建会话' }).click();
  await expect(page.getByText('会话已创建')).toBeVisible();
  await expect(page.getByRole('list', { name: '会话列表' }).getByText('全局记录')).toBeVisible();

  await page.getByLabel('消息内容').fill('第一条用户记录');
  await page.getByRole('button', { name: '发送消息' }).click();
  await expect(page.getByText('消息已保存')).toBeVisible();
  const history = page.getByRole('list', { name: '消息历史' });
  await expect(history.getByText('第一条用户记录')).toBeVisible();
  await expect(history.getByText('你 · 1')).toBeVisible();
  await expect(history.getByText('助手')).toHaveCount(0);

  // Reload: the conversation list and the message history are durable.
  await page.reload();
  await page.getByRole('button', { name: '全局记录' }).click();
  await expect(history.getByText('第一条用户记录')).toBeVisible();

  await page.getByLabel('消息内容').fill('第二条用户记录');
  await page.getByRole('button', { name: '发送消息' }).click();
  await expect(history.getByText('你 · 2')).toBeVisible();

  await page.getByLabel('会话标题').fill('改后的全局记录');
  await page.getByRole('button', { name: '保存标题' }).click();
  await expect(page.getByText('会话标题已更新')).toBeVisible();
  await expect(page.getByRole('heading', { name: '改后的全局记录' })).toBeVisible();

  await page.getByRole('button', { name: '归档会话' }).click();
  await expect(page.getByText('会话已归档', { exact: true })).toBeVisible();
  await expect(page.getByLabel('消息内容')).toBeDisabled();
  await page.getByRole('button', { name: '恢复会话' }).click();
  await expect(page.getByText('会话已恢复')).toBeVisible();
  await expect(page.getByLabel('消息内容')).toBeEnabled();
  await page.getByLabel('消息内容').fill('恢复后的记录');
  await page.getByRole('button', { name: '发送消息' }).click();
  await expect(history.getByText('恢复后的记录')).toBeVisible();

  await page.getByRole('button', { name: '删除会话' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('会话已删除')).toBeVisible();
  await expect(page.getByRole('list', { name: '会话列表' }).getByText('改后的全局记录')).toHaveCount(0);
});
