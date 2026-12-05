import { expect, test } from '@playwright/test';

test('the root and the legacy today entry lead into the v1 workspace, not the old login', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveURL(/\/account\?next=workspace$/);
  await expect(page.getByRole('button', { name: '还没有账户？注册' })).toBeVisible();
  await expect(page.getByText('Application error')).toHaveCount(0);

  await page.goto('/today');
  await expect(page).toHaveURL(/\/account\?next=workspace$/);
  await expect(page.getByText('Application error')).toHaveCount(0);
  expect(errors).toEqual([]);
});
