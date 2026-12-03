/**
 * 「我的」下面那几页的内容。
 *
 * ## 为什么从 `mock/life.ts` 搬过来
 *
 * `mock/` 是示例空间那份演示数据的家，而示例空间正在被整个删掉。但这个文件里的
 * 东西**分两类，处置不一样**，混在一起会一起被删掉：
 *
 * 1. **导航配置**（`profileEntries`）—— 「我的」页和顶栏都用它生成链接。它不是数据，
 *    删掉就是页面坏了，没有替代品。
 * 2. **写着"演示"的样例内容**（`memories` / `assetSummaries` / `reports`）——
 *    这几份是**硬编码的**，但它们和示例空间不同：界面上每一条都如实标着
 *    "演示记忆" / "以上为成长档案示例" / "报告为演示样例，尚未接入真实生成"
 *    （见 `ProfileDetail.tsx`）。也就是说它**没有假装成用户自己的数据**，
 *    而示例空间的假 AI 回复是假装了的 —— 那是它必须被删的原因，这里没有这个问题。
 *
 * 所以这一版只做搬迁，不动内容：它们不在"删除示例空间"的范围内。真要让「我的」
 * 这几页显示用户自己的东西，是接真实数据源的事，得单独做。
 */
export const profileEntries = [
  { slug: 'archive', title: '成长档案', detail: '由你主动维护的个人信息', icon: 'archive' },
  { slug: 'status', title: '成长状态', detail: '查看有来源的执行与记录统计', icon: 'status' },
  { slug: 'reports', title: '成长报告', detail: '基于真实记录的周期回顾', icon: 'report' },
  { slug: 'memory', title: 'AI记忆', detail: '查看和纠正已确认的记忆', icon: 'memory' },
  { slug: 'settings', title: '设置', detail: '账户、数据与未来 AI 偏好', icon: 'settings' },
];
