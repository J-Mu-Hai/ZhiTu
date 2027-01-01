# 知途开发日志

按日期从旧到新追加。每条记录写任务、分支、目标、实际变更、测试结果、人工验收、遗留问题、相关 ADR、提交和下一步。相同任务再次执行时追加新记录。

## 2026-12-03 · ZT-000 开发准备

- **分支与提交**：沿用 `master`，审查基线 `b8ebec7`，本次无提交。初始工作区已有未跟踪的 `第一次开发指导/`。
- **目标与实际完成**：审阅本地设计汇总与 HTML 实例，核对已有路由、模型、迁移、前端与测试；记录复用边界、风险、确认项和分阶段任务。ZT-000 进入 `REVIEW`，正式任务尚未启动。
- **主要文件**：[AGENTS.md](AGENTS.md)、[tasks.md](tasks.md)、[decisions.md](decisions.md)、[development-log.md](development-log.md)。业务代码无改动，原始资料 SHA-256 与初始核对结果一致。
- **测试与验证**：
  - 仓库根运行 `python -m alembic -c backend/alembic.ini heads`（仓库虚拟环境），成功，单一 head `e7f8a9b0c1d2`。此命令查看迁移图。
  - `apps/web` 下运行 `npm.cmd run contracts:check`，成功。79 个现有接口类型逐字段比对无漂移，检查脚本跳过 6 行无法识别的联合类型声明。
  - 仓库根运行 `python -m pytest -o cache_dir=NUL backend/tests/test_auth_flow.py backend/tests/test_authz_matrix.py backend/tests/test_migration_matches_models.py`（仓库虚拟环境，临时 SQLite），131 通过、1 失败。Windows 将 `NUL` 解释为不可建目录的设备名，出现两条缓存警告。
  - 改用 `python -m pytest -p no:cacheprovider backend/tests/test_authz_matrix.py::test_every_route_is_classified` 复跑失败用例，1 失败，确认旧权限矩阵漏列 14 条路由，已登记 ZT-026。分类断言的结果只说明清单缺项。
  - `git diff --check` 无输出，已跟踪文件无改动。此轮未运行全量回归、浏览器端到端测试或 PostgreSQL 并发及迁移演练。
  - 使用本地 Python 检查四份 Markdown 的文件链接、任务必填字段、27 个任务编号与 14 个 ADR 编号，确认任务依赖无环且最终验收覆盖所有任务。
- **人工验收**：对照原设计查看任务阶段、验收标准及依赖；核对差异分析和待确认 ADR，确认后可将 ZT-000 标为 `DONE`。
- **遗留问题与相关决策**：实存旧数据范围、部署切换方式及 PostgreSQL 基线待核对。ADR-001–005 为既有设计，ADR-006–014 待确认。
- **下一步**：获准后执行 ZT-001，建立隔离验证基线并提交兼容方案。

## 2026-12-03 · ZT-000 管理看板与文档归档

- **分支与提交**：`master`，本次无提交。
- **目标与实际完成**：将四份管理 Markdown 集中到「第一次开发指导」，修正本地链接，根目录保留 Codex 入口指引。增加可离线打开的开发看板，支持任务和 ADR 搜索、章节导航和原资料链接。在决策记录中加入建议与确认顺序。
- **主要文件**：[开发看板.html](开发看板.html)、[render_dashboard.py](render_dashboard.py)、本目录四份管理 Markdown 和根目录指引。原始设计文件 SHA-256 与首次审查一致。
- **测试与验证**：运行 `python "第一次开发指导/render_dashboard.py"` 及同命令加 `--check`，生成和一致性检查均通过。使用本机 Chrome 和 Playwright 打开本地文件，验证四个章节、41 条任务和决策记录、本地链接、编号搜索、章节导航及 390px 视口，均通过。业务测试沿用上条准备记录。
- **人工验收**：双击看板，查看顶部进度，搜索 `ZT-001` 和 `ADR-013`，核对决策建议与 Markdown 内容。
- **遗留问题与相关决策**：ADR-006–014 仍待确认，ZT-026 保留在任务中。
- **下一步**：ZT-000 继续等待验收，建议首先授权 ZT-001 的隔离验证和旧数据盘点。

## 2026-12-03 · ZT-000 明确整体改造范围

- **分支与提交**：`master`，本次无提交。
- **目标与实际完成**：在任务看板明确前端、后端、数据库与上线切换的整体改造范围。调整 ZT-001 的交付，要求给出页面、API、数据的对应清单和切换方案供评审。
- **主要文件**：[tasks.md](tasks.md)、[decisions.md](decisions.md)、[开发看板.html](开发看板.html)及本日志。
- **验证**：用 `python "第一次开发指导/render_dashboard.py"` 重新生成看板，使用 `--check` 验证同步。此次仅更新管理资料。
- **人工验收与遗留问题**：查看看板的整体改造边界和 ZT-001 交付。ADR-006 切换与旧数据处置仍待确认。
- **下一步**：ZT-000 验收后启动 ZT-001。

## 2026-12-03 · ZT-000 补齐逐项实施指导

- **分支与提交**：`master`，本次无提交。
- **目标与实际完成**：为准备任务和 26 项正式任务补齐 81 条实施步骤。每项说明在哪些文件或目录处理什么、怎样验证，另附人工核对场景。标记拟新增文件，保留原有依赖、范围和状态。
- **主要文件**：[tasks.md](tasks.md)、[开发看板.html](开发看板.html)及本日志。
- **验证**：使用本地 Python 检查 27 项任务均有三步和人工核对情景，并核对现有路径。运行看板生成器及 `--check`。使用 Playwright 和本机 Chrome 核对 27 项均渲染完整，搜索 `ZT-014` 可定位到分组步骤。
- **人工验收与遗留问题**：打开看板，查看任一任务的目标、文件步骤和人工核对。正式任务中列出的拟新增路径须在实现时确定，待确认 ADR 状态保持原样。
- **下一步**：ZT-000 仍待验收，正式开发首项仍为 ZT-001。

## 2026-12-03 · ZT-001 隔离基线与兼容方案

- **分支与提交**：`codex/zt001-development-baseline`，审查基线 `b8ebec7`，本次无提交。
- **目标与实际完成**：核对旧页面、路由与存储的对应关系。对本地 SQLite 用只读连接创建内存快照，仅核对聚合、迁移版本和引用。已在 [tasks.md](tasks.md) 加入页面/API/数据清单与对账结果，在 ADR-006、ADR-007 记录增量切换和鉴权建议。未迁移环境数据。
- **主要文件**：[tasks.md](tasks.md)、[decisions.md](decisions.md)、[开发看板.html](开发看板.html)及本日志。
- **测试与验证**：设置 `APP_ENV=development` 并将 `DATABASE_URL` 指向新建临时目录中的 `sqlite+aiosqlite` 文件，使用仓库虚拟环境运行 `python -m alembic -c backend/alembic.ini upgrade head`、`current` 和 `check` 均通过，迁移头为 `e7f8a9b0c1d2`，无模型漂移。临时库完整性检查通过，本地内存快照及临时库外键检查均返回零行。`apps/web` 下 `npm.cmd run typecheck` 和 `npm.cmd run contracts:check` 均通过，后者核对 79 个接口类型，跳过 6 行脚本不支持的旧联合类型声明。
- **人工验收**：在看板的“ZT-001 页面、接口和数据对应清单”选择计划或会话，沿旧页面、接口、表、拟迁移方式及回滚路径核对。
- **遗留问题与相关决策**：当前未找到可用的隔离 PostgreSQL 实例。本机命令路径无 Docker 或 PostgreSQL 工具，WSL 查询被拒绝，本机默认数据库端口连接超时。未验证 PostgreSQL 迁移或并发，留待独立实例就绪后随 ZT-024／025 补验。ADR-006、007、008 仍待确认。

## 2026-12-03 · ZT-026 权限矩阵回归

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **目标与实际完成**：在 [test_authz_matrix.py](../backend/tests/test_authz_matrix.py) 将 14 条旧规划接口纳入登录分类，给需要请求数据的接口补足合法输入，覆盖逐路由的匿名拒绝及异账号空间隔离。生产路由代码保持原样。
- **测试与验证**：使用仓库虚拟环境运行 `python -m pytest -p no:cacheprovider backend/tests/test_authz_matrix.py backend/tests/test_auth_flow.py backend/tests/test_migration_matches_models.py backend/tests/test_migration_archive_backfill.py`，162 项通过。`python -m ruff check backend/tests/test_authz_matrix.py` 和 `git diff --check` 均通过。
- **人工验收**：核对 14 条分类和两类回归断言的主体。匿名访问期望 401，另一账号访问已真实存在的属主空间期望 404。
- **遗留问题与下一步**：ZT-026 已提交人工验收。ZT-002 等待公共 API、会话和写入协议确认，相关 ADR 为 ADR-007、008。

## 2026-12-03 · ZT-002 决策说明

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **实际完成**：在 [decisions.md](decisions.md) 的 ADR-007、ADR-008 增加决策边界、接口版本、登录凭据与资源归属、编辑冲突、重试与事务的学习示例。记录草案的版本冲突 `409` 与标准条件请求 `412` 的差异。任务摘要已链接到说明。
- **验证**：生成看板并运行一致性检查，使用本机 Chrome 和 Playwright 搜索两条 ADR，确认新增小节、场景表与标准引用均可见。
- **人工验收与下一步**：看板中搜索 ADR-007、ADR-008 可查看建议和场景。两条记录继续待确认。本次仅更新管理文档，未开始 ZT-002 业务实现。

## 2026-12-03 · ZT-002 重建前提与会话方案对照

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **实际完成**：在 ADR-006 记录负责人补充的重建前提，把默认方案改为评估独立空库与按调用关系退役旧接口。在 ADR-007 对照现有 Bearer 和浏览器 Cookie 方案，并记录同源部署条件下的 Cookie 建议。此前基于迁移假设的建议保留为历史。
- **验证及人工验收**：重新生成任务看板并检查同步，可搜索 ADR-006、ADR-007 查看。此次仅更新管理文档。
- **遗留问题**：会话传递方式仍待确认。未执行任何旧接口移除或旧数据库清理。

## 2026-12-03 · ZT-002 多端扩展说明

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **实际完成**：把 Web 首发和后续 App、桌面客户端的约束写入 ADR-007 和 ZT-002。记录浏览器会话、原生客户端凭据和可共用的账号、权限与业务接口，并补充原生客户端登录参考。
- **验证**：重新生成看板并运行一致性检查。可搜索 ADR-007 查阅多端示例。
- **遗留问题**：认证方案仍待确认。本次仅更新管理文档。

## 2026-12-03 · 规划评审修订

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **实际完成**：落实评审。将 ZT-001 两个交付小节改成普通标题，生成器拒绝重复编号。将认可的空库重建、Web Cookie 与多端认证边界、并发写入保护记入 ADR-006／007／008。给 26 项正式任务追加最小闭环、后续增强与工时粗估，补契约字段差异、逻辑图派生视图和六项早期 PostgreSQL 验收。
- **主要文件**：[tasks.md](tasks.md)、[decisions.md](decisions.md)、[render_dashboard.py](render_dashboard.py)、[开发看板.html](开发看板.html)及本日志。原设计与业务代码保持本轮开始时的内容。
- **验证**：生成与 `--check` 通过。校验重复编号能被拒绝、27 项唯一任务和 14 项 ADR、26 项范围与估时、六处 PostgreSQL 验收点。Chrome 与 Playwright 确认 41 张唯一记录卡，搜索 ZT-001 只定位一条记录。`git diff --check` 与看板生成器 Ruff 检查通过。
- **人工验收与遗留问题**：核对看板的契约差异和最小闭环。ADR-014 的导航与视觉基线仍待确认。独立 PostgreSQL 实例及其并发测试尚未就绪。
- **下一步**：优先启动 ZT-002 公共接口最小闭环，按各模块确认事项推进试点路径。

## 2026-12-03 · ADR-014 确认左侧导航

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **实际完成**：记录负责人选择 HTML 左侧主导航为新版布局基线。更新 ZT-004 的范围、复用原则和人工核对，解除布局决策阻塞，保留 ZT-003 的前置依赖。
- **验证**：生成看板并运行一致性检查。ADR-014 和 ZT-004 已同步。
- **下一步**：按既定顺序推进公共契约和账户，之后落实左侧导航布局。

## 2026-12-03 · ZT-002 公共接口与写入保护

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **完成**：接通新版 Cookie 注册、登录、会话读取和退出；统一错误和请求 ID；增加条件更新、幂等和分页工具。前端加入同源代理及 OpenAPI 生成类型。旧 Bearer 接口继续运行。
- **主要文件**：[新版 API](../backend/api/versioned.py)、[会话接口](../backend/api/routes/web_auth.py)、[写入保护](../backend/services/versioned_writes.py)、[数据库迁移](../backend/migrations/versions/a62e287c309e_api_idempotency.py)、[新版 Web 客户端](../apps/web/src/lib/v1-api.ts)。
- **验证**：运行新版接口、写入、迁移、建表、旧认证与权限矩阵测试，184 通过、3 个 PostgreSQL 用例跳过。最后复跑新版用例，9 通过、3 跳过。隔离 SQLite 迁移到 `a62e287c309e`；Chrome 通过测试用 Next.js 同源代理验证注册、会话读取和退出。TypeScript、契约检查、生成类型一致性及所改文件的静态检查通过。
- **人工验收**：通过 `/api/v1/openapi.json` 查阅新版接口。在隔离环境验证注册后读 `/me`、缺 CSRF 的退出返回 403、正确退出后查询返回 401。
- **遗留问题**：尚无独立 PostgreSQL 实例，三个竞争和回滚用例待用 `ZHITU_TEST_POSTGRES_URL` 运行，ZT-002 保持 `BLOCKED`。现有页面切换到新版登录和设置属于 ZT-003。

## 2026-12-03 · ZT-003 账户、档案与个人设置

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **完成**：新版入口 `/account` 使用 Cookie 会话，支持注册、登录、刷新恢复与退出。新增个人资料和设置读写，服务端保存显示名、时区、默认首页视图和两级导航折叠偏好。默认首页视图为日视图。新版账户页与旧工作台隔离，旧登录保留新版账户链接。
- **主要文件**：[账户页](../apps/web/src/features/auth/WebAccount.tsx)、[新版账户接口](../backend/api/routes/web_auth.py)、[设置迁移](../backend/migrations/versions/b73f451ce802_web_settings.py)、[浏览器用例](../apps/web/tests/web-account.spec.ts)。
- **验证**：新版 API、迁移结构与旧认证回归 54 项通过。`node scripts/dev/accept-e2e.mjs web-account.spec.ts` 完成隔离生产构建，Playwright 报告 1 项用例通过，覆盖注册、保存、刷新恢复和退出。Windows 验收脚本未自动退出，手动结束该测试会话，未生成完整运行摘要。TypeScript 和目标 ESLint 检查通过。
- **人工验收**：打开 `/account`，注册后修改显示名、时区和默认首页，刷新确认保存，再退出。导航设置由 ZT-004 接入实际左侧主导航。ZT-002 的 PostgreSQL 验收仍独立跟踪。

## 2026-12-03 · ZT-004 左侧导航与新版工作台外壳

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **完成**：新增新版 `/workspace`，通过 Cookie 识别账户。未登录会前往新版账户入口，登录成功返回工作台。一级左侧主导航与页面侧栏独立折叠并存储，首页读取用户选择的默认视图，专注模式只影响当前浏览。未交付模块显示真实空态，新版工作台与旧 AI 工作台隔离。
- **主要文件**：[新版工作台布局](../apps/web/src/app/workspace/layout.tsx)、[左侧导航](../apps/web/src/components/shell/WebWorkspaceShell.tsx)、[账户入口](../apps/web/src/features/auth/WebAccount.tsx)、[导航浏览器用例](../apps/web/tests/web-workspace.spec.ts)。
- **验证**：`node scripts/dev/accept-e2e.mjs web-workspace.spec.ts web-account.spec.ts` 完成生产构建，Playwright 报告两项通过。覆盖登录回跳、默认首页视图、导航切换、独立折叠及刷新、专注模式，并确认新版流程不发旧 API 请求。Windows 验收包装脚本报告用例通过后未自动退出，手动结束，未生成完整运行摘要。新版 API 回归 5 项通过，校验二级导航 PATCH 按页保留其他栏状态。目标 ESLint 和 Ruff 检查通过。
- **人工验收**：从 `/account` 点击“进入新版工作台”，再打开日记，分别折叠主导航及页面侧栏，刷新核对设置。切到成长空间确认独立的页面侧栏状态。
- **下一步**：ZT-004 进入 `REVIEW`。模块业务仍按各自任务接入。

## 2026-12-03 · 首批体验验收与 ZT-005 日记闭环

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **验收安排**：负责人要求等主要前端流程连通后统一验收。首批目标为真实日记、主题空间及文本节点、计划与时间线。逐项记录并保留状态，批次就绪前不单独请验收账户与导航。
- **实现**：新版日记已可按日期查看、新建、编辑和删除，Markdown 原文持久化。接口支持权限隔离、版本冲突保护、创建重试去重和稳定分页。
- **主要文件**：[日记页面](../apps/web/src/features/journal/WebJournal.tsx)、[日记接口](../backend/api/routes/diaries.py)、[日记迁移](../backend/migrations/versions/c84d563fe913_diaries.py)。
- **验证**：日记接口、账号及迁移结构测试 9 项通过，TypeScript 和生成类型检查通过。隔离生产构建的 Playwright 用例通过新建、刷新读取、修改和删除；随后增补日期筛选及列表摘要，并重跑后端相关测试。Windows 验收包装脚本在浏览器用例通过后未自动退出，已手动结束。
- **余项**：ZT-005 保持 `DOING`。目录、Markdown 预览及自动保存尚未接入，空间、计划与时间线仍需开发，首批体验尚未提交验收。

## 2026-12-03 · 首批空间、文本节点与计划时间线

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **完成**：新版可创建成长空间并进入唯一根画布，在其中创建和编辑独立存储的文本节点。新增统一计划实体，支持创建独立和空间计划，用同一计划数据生成首页及空间时间线。新版实体从独立数据路径起步，未改旧 AI 工作台数据。
- **主要文件**：[空间与节点接口](../backend/api/routes/growth_spaces.py)、[计划接口](../backend/api/routes/personal_plans.py)、[文本画布](../apps/web/src/features/growth/WebCanvas.tsx)、[计划与时间线](../apps/web/src/features/growth/WebPlans.tsx)。
- **验证**：空间、日记、账户、迁移和建表相关后端用例 24 项通过。首轮前端构建发现日期字段的生成类型偏宽，已调整响应字段并复跑。隔离生产构建后，空间—文本—计划—双时间线用例及日记用例各 1 项通过；TypeScript、目标 ESLint 和契约生成校验通过。
- **当前边界**：日记目录和自动保存、画布拖拽与递归、空间管理、计划更新与状态及完整时间线仍属后续切片。日期视图先按用户日历做基础展示，周一为周起点；最终日期语义仍由 ADR-011 跟踪。PostgreSQL 专项尚未运行。首批可操作主链已验证，各任务尚未提交完整范围验收。

## 2026-12-03 · 交接给下一开发会话

- **工作区**：`codex/zt001-development-baseline`，工作区有大量已跟踪及未跟踪改动，无本次提交。保留原始设计、现有文件、当前工作区和分支。主工作区直接续接，避免仅以已提交文件作为基线。
- **已验证基线**：新版 `/account` 与 `/workspace`，Cookie 账户和左侧导航、日记 CRUD、创建空间与根画布、文本节点编辑、创建计划及双时间线。上一轮相关后端 24 项通过，隔离 Playwright 验证了日记与空间核心路径。
- **最新中断点**：ZT-016／017 新增计划详情、标题与日期编辑、版本保护删除、子计划删除保护、服务端日期相交筛选及未排期入口。主要改动在 [计划接口](../backend/api/routes/personal_plans.py)、[计划组件](../apps/web/src/features/growth/WebPlans.tsx) 和 [新版契约](../backend/contracts/v1.py)。已生成 TS，计划创建／账号现有回归 7 项通过，TypeScript 通过。新编辑、删除、日期筛选需补专项接口测试及 Playwright，尚未再次跑端到端。
- **下一步**：先补计划编辑与筛选验证，再按任务清单并行于等待项之外推进。日记 Markdown 预览与 AST 目录尚未实现，尝试安装解析依赖时会话中断，交接时未见 `markdown-it` 写入依赖清单或落盘。后续还需画布拖拽、递归和连线，各业务详见看板。计划状态、依赖强度、文件策略等重大项按尚未确认的 ADR 定案。ZT-002 要用独立 PostgreSQL 补跑 3 个并发用例。
- **验收方式**：负责人已允许继续完成原定 V0.1 并集中验收，开发任务保留实测记录，人工确认后再标记 `DONE`。

## 2026-12-03 · 计划验证、日记目录与画布几何／分组

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **完成**：
  - 补齐 ZT-016／017 交接点：计划标题／日期编辑、版本保护删除、子计划删除保护、单侧日期与区间相交、未排期和游标分页的专项接口测试；新增计划编辑／删除／筛选浏览器用例。
  - 统一计划日期区间错误：PATCH 与创建现在都返回 422 `REQUEST_INVALID`，不再分别返回 400／422。
  - ZT-005：接入 `markdown-it`（`html: false`），新增 Markdown 预览与 AST 目录；围栏代码块中的 `#` 不进入目录，重复标题可分别定位，滚动时高亮当前标题。
  - ZT-011：新增 `nodes.x/y/width/height/z_index` 迁移与 `POST /canvases/{id}/layout`，前端画布卡片可拖拽并在刷新后保持坐标。
  - ZT-014：新增 `canvases.parent_node_id`、`nodes.node_type` 与 `POST /canvases/{id}/group`；分组原子创建子画布并移动节点，前端支持复选、确认、进入子空间和返回上级；接口覆盖两层嵌套。
- **主要文件**：[计划测试](../backend/tests/test_v1_plans.py)、[日记 Markdown 解析](../apps/web/src/features/journal/markdown.ts)、[日记页面](../apps/web/src/features/journal/WebJournal.tsx)、[画布模型](../backend/db/models/canvas.py)、[画布迁移](../backend/migrations/versions/f17b2c9d4e01_canvas_geometry.py)、[画布接口](../backend/api/routes/growth_spaces.py)、[画布页面](../apps/web/src/features/growth/WebCanvas.tsx)、[画布布局测试](../backend/tests/test_v1_canvas_layout.py)、[计划浏览器用例](../apps/web/tests/web-plan-edit.spec.ts)、[目录浏览器用例](../apps/web/tests/web-diary-outline.spec.ts)、[拖拽用例](../apps/web/tests/web-canvas-drag.spec.ts)、[分组用例](../apps/web/tests/web-canvas-group.spec.ts)。
- **验证**：后端新版接口、建表、迁移与结构核对 **21 通过、3 个 PostgreSQL 用例跳过**；隔离栈 production 构建后一次运行 8 条浏览器用例 **8 通过**（账户、导航、日记、空间/文本、计划、目录、拖拽、分组）；`tsc --noEmit`、Ruff 和看板 `--check` 通过。
- **全量回归**：`backend/tests` **854 通过、58 失败、9 跳过**（7 分 28 秒）。失败集中在既有 V1 规划智能体用例；抽查 `test_v1_phase2.py::test_v1_first_turn_is_model_judgment` 在基线提交 `b8ebec7` 上同样失败，不是本次改动新增。为让新版契约模块不误报旧契约产物缺模型，在 [契约漂移测试](../backend/tests/test_contract_drift.py) 的 `_NON_CONTRACT_MODULES` 中排除 `v1`（其类型由 [生成器](../scripts/generate_v1_types.py) 单独产出）。
- **已知取舍**：子空间节点暂以空 `contents` 行占位；`canvases.parent_node_id` 暂为应用层校验（SQLite 迁移未加自引用外键）；分组暂用复选框而非框选；连线（ZT-013）、解组／跨层移动、平移缩放与尺寸调整仍未实现。ZT-002 的 3 个 PostgreSQL 并发／回滚用例仍待独立实例。
- **下一步**：先做 ZT-013 连线，再补 ZT-014 框选／解组；并行推进 ZT-005 自动保存与标签、ZT-011 平移缩放。

## 2026-12-04 · 开发库原地升级与 ZT-013 画布连线

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **开发库升级**：负责人确认不留旧版本，按 2026-09-27 先例先在线备份 `data/zhitu_dev.db` 到 `data/zhitu_dev.db.bak-20261203-235630`（完整性、版本、账号／空间／节点／会话等关键表行数与源库一致），再运行 `alembic upgrade head`，从 `e7f8a9b0c1d2` 升到 `a1c2d3e4f5a6`。旧数据未回填；按 ADR-006，新版从独立数据路径起步。
- **重启与核对**：停止并列出的 8000 后台进程后重启；`--reload` 检测到改动但没有应用新路由，手动重启后 `/api/v1/openapi.json` 返回 200、`/api/v1/me` 返回 401，5173 的同源代理同样返回 401。开发库 `edges` 表已存在，迁移版本为 `a1c2d3e4f5a6`。
- **完成 ZT-013 同画布连线**：新增 `edges` 模型与迁移、`EdgeWrite/EdgeEntry` 契约、`POST /canvases/{id}/edges` 与 `DELETE /edges/{id}`；校验同画布端点、自连、重复（普通关联同时检查反向）和账户隔离；画布返回 `edges`，前端支持选端点、普通／有向关系、标签、SVG 连线渲染和删除。
- **主要文件**：[连线模型](../backend/db/models/canvas.py)、[连线迁移](../backend/migrations/versions/a1c2d3e4f5a6_canvas_edges.py)、[连线接口](../backend/api/routes/growth_spaces.py)、[画布页面](../apps/web/src/features/growth/WebCanvas.tsx)、[接口测试](../backend/tests/test_v1_canvas_edges.py)、[浏览器用例](../apps/web/tests/web-canvas-edge.spec.ts)。
- **验证**：新版接口、建表、迁移、契约漂移 **33 通过、3 个 PostgreSQL 用例跳过**；隔离 production 栈一次运行 9 条浏览器用例 **9 通过**；`tsc --noEmit`、Ruff、看板 `--check` 通过。
- **已知取舍**：连线暂不参与画布 revision；节点删除尚未实现，所以边的级联清理还没有端到端用例；跨画布边暂不显示，连线编辑也尚未提供。ZT-002 的 3 个 PostgreSQL 用例仍待独立实例。
- **下一步**：ZT-014 框选／解组、ZT-005 自动保存与标签、ZT-011 平移缩放。

## 2026-12-04 · ZT-005 自动保存与 ZT-006 日记标签

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **ZT-005 自动保存**：已保存的日记在停止输入约 900ms 后自动 PATCH，使用当前 revision 和 `If-Match`；成功后只更新 revision，若输入在请求期间继续变化则保留 dirty 并再次保存；412 时停止重试、保留编辑框内容并提示版本冲突。ZT-005 进入 `REVIEW`。
- **ZT-006 标签与检索**：新增 `Tag`／`DiaryTag` 模型、迁移 `c0ffee123456`、标签 CRUD、日记标签替换、日期＋多标签 AND、标题／正文／标签名关键词检索、标签计数和稳定分页。前端支持新建标签、勾选分配、按标签筛选、搜索和列表标签展示。
- **主要文件**：[标签模型](../backend/db/models/diary.py)、[标签迁移](../backend/migrations/versions/c0ffee123456_diary_tags.py)、[标签接口](../backend/api/routes/tags.py)、[日记接口](../backend/api/routes/diaries.py)、[日记页面](../apps/web/src/features/journal/WebJournal.tsx)、[标签测试](../backend/tests/test_v1_diary_tags.py)、[自动保存用例](../apps/web/tests/web-diary-autosave.spec.ts)、[标签浏览器用例](../apps/web/tests/web-diary-tags.spec.ts)。
- **验证**：标签接口测试 2 项通过；自动保存和标签浏览器用例各 1 项通过；`tsc --noEmit` 通过。全量相关回归在下一节集中记录。
- **已知取舍**：标签删除／重命名的管理界面尚未补（接口已测）；标签分页已实现但前端暂未使用；颜色字段暂未在界面展示；前端筛选一次选一个标签，后端支持多标签 AND。
- **下一步**：ZT-007 私有资产上传与受权下载；ADR-012 的存储和图片访问采用“本地私有目录＋同源 Cookie 受权读取”的建议方案。

## 2026-12-04 · 私有资产、日记图片与空间归档

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **ZT-007 私有资产**：新增 `Asset` 模型、迁移 `d00dfeed1234`、[资产服务](../backend/services/asset_service.py) 和 [资产接口](../backend/api/routes/assets.py)。multipart 上传按文件头嗅探 PNG／JPEG／GIF／WebP／PDF，限制 20 MB；文件落在私有本地目录，数据库只存元数据和校验值；下载走同源 Cookie 受权读取；删除前扫描日记和画布内容中的稳定下载 URL，仍被引用时 409。新增 `python-multipart` 依赖；验收栈把资产目录指向临时目录。
- **ZT-008 日记图片**：编辑器“插入图片”上传后插入稳定 Markdown 资产引用，预览和刷新后通过同源 Cookie 显示；已引用资产不可删除。新增 [资产测试](../backend/tests/test_v1_assets.py) 和 [图片浏览器用例](../apps/web/tests/web-diary-image.spec.ts)。
- **ZT-009 空间管理**：`growth_spaces.archived_at`、`GET/PATCH/DELETE /workspaces/{id}`、状态筛选、归档／恢复、非空删除保护（节点或计划）和 If-Match 版本校验；前端增加状态筛选、归档／恢复／删除操作。新增 [空间测试](../backend/tests/test_v1_spaces.py) 和 [空间管理用例](../apps/web/tests/web-space-manage.spec.ts)。
- **验证**：资产与空间接口测试 4 项通过；全量相关后端 **39 通过、3 个 PostgreSQL 用例跳过**；隔离栈 13 条浏览器用例 **13 通过**（含自动保存、标签、图片、空间管理）。首次 13 条合跑触发产品注册限流（10 次/IP/15 分钟），验收栈改为 `REGISTER_THROTTLE_LIMIT=1000`，产品默认仍为 10。`tsc --noEmit`、Ruff 通过。
- **开发库与运行方式**：开发库迁移到 `e0a1b2c3d4e5`；8000 后端改为**无 `--reload` 启动**（此前 reload 父进程被杀后子进程仍占端口并继续服务旧代码），8000 与 5173 的 `/api/v1` 路由已核对可用。改后端文件后需手动重启。
- **已知取舍**：资产删除只做引用扫描，不做无引用文件清理任务；共享上传仍是函数级复用，独立 UI 组件待抽；空间删除会级联画布和节点，但共享 `contents` 行可能成为孤儿，留待清理策略。
- **下一步**：ZT-010 节点删除／共享与复制、ZT-012 画布文件节点、ZT-015 跨画布移动。

## 2026-12-04 · 画布阶段 3 收尾：共享内容、文件节点与移动

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **ZT-010 共享内容与删除**：节点创建支持 `content_id` 引用同一内容；前端提供“复制为新节点”“引用同一内容”“删除节点”；内容修改同步到所有引用节点；删除节点时若没有其他节点引用该内容则清理内容行；子空间仍有节点时拒绝删除。接口测试覆盖共享同步、独立副本、版本冲突、跨账号和子空间保护。
- **ZT-012 图片／文件节点**：`contents.asset_id` 迁移 `f00dcafe1234`；节点类型扩展为 `text／subspace／image／file`；图片／文件节点引用私有资产，画布卡片渲染图片或下载链接；删除节点清理内容后资产可删除，有引用时仍 409。新增文件节点测试和 [浏览器用例](../apps/web/tests/web-canvas-file-node.spec.ts)。
- **ZT-015 移动与解组**：新增 `POST /canvases/{id}/move-nodes`，原子移动节点并校验源／目标画布、同空间、祖先环和目标更新；前端支持“移回上级画布”和“解组选中子空间”。新增移动接口测试和 [浏览器用例](../apps/web/tests/web-canvas-move.spec.ts)。
- **验证**：全量相关后端 **42 通过、3 个 PostgreSQL 用例跳过**；隔离栈 16 条浏览器用例 **16 通过**；`tsc --noEmit`、Ruff、看板 `--check` 通过。开发库已迁移到 `f00dcafe1234`，后端已无 `--reload` 重启并核对 `/api/v1` 新路由。
- **阶段结论**：阶段 3 的主链已可用；ZT-011 平移缩放／尺寸、ZT-013 跨画布边与编辑、ZT-014 框选交互仍保留为增强项。
- **下一阶段的前置**：ZT-016 的状态／完成时间与 ZT-019 的依赖语义依赖 ADR-010，日期与时间线细节依赖 ADR-011。进入该阶段前需要负责人确认这两项；在此之前可以继续做不依赖状态的界面整理。

## 2026-12-04 · 阶段 4：计划状态、树、时间线、依赖图与画布增强

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **ADR-010／011 定案**：负责人确认四态 `pending／in_progress／completed／cancelled`、三档优先级、`completed_at`、提示式前置依赖（不硬阻塞）、`depends_on` 方向与 `related` 规范化；日期使用日历日期，按区间相交、支持单侧边界与截止日锚点，周起点周一，树保留必要祖先。详见 [决策记录](decisions.md) 的 ADR-010／011。
- **ZT-016 统一计划**：迁移 `a11b22c33d44` 增加描述、截止日期、预计用时、预期成果、优先级、状态、完成时间，新增 `plan_relations` 表与 `nodes.plan_id`。接口补状态与优先级的创建／编辑、完成时间写入与清除、父级环校验、同空间归属、子计划／关系／画布引用删除保护、`root_only`／`unassigned`／状态／优先级／关键词筛选和 `GET /plans/tree`。前端计划表单补全部字段并复用首页与空间入口。
- **ZT-017 日期视图**：日／周／月按用户时区计算范围，支持上一段／下一段／回到今天；树查询返回匹配计划及必要祖先，祖先标为“层级”且 `matches_filter=false`；单侧日期与未排期沿用同一规则。
- **ZT-018 时间线**：总体与空间时间线复用同一计划树，提供 3 个月／6 个月／1 年窗口，层级缩进、状态色与按日期重算的时间条；日期或状态修改后列表与时间线同步刷新。
- **ZT-019 关系与依赖图**：`depends_on／related` 的增删改查、自环／重复／依赖环拒绝、`related` 端点规范化、跨空间依赖和 `blocked_by` 提示；前端关系编辑区与 SVG 依赖图，按状态推导“可并行推进”“前置未完成”“已延期”和直接／间接“受延期影响”。普通关联不参与推导。
- **ZT-020 画布计划引用**：`plan_ref` 节点只能引用同空间、同用户的真实计划；卡片显示计划标题与实时状态，点击打开计划详情；删除节点不删除计划，仍被引用时计划删除返回 `PLAN_IN_USE`。
- **ZT-011／013／014 增强**：画布支持 40%–200% 缩放、复位、拖拽平移、右下角尺寸调整（写回宽高）；连线支持同空间跨画布端点、远端标题／归属画布、定位入口和标签／类型编辑；框选模式按矩形命中节点并直接参与分组或移动，分组保留节点 ID、相对位置与既有连线。
- **ZT-006 收尾**：日记编辑器补标签重命名与删除，删除只解除关联、保留正文。
- **主要文件**：[计划接口](../backend/api/routes/personal_plans.py)、[计划迁移](../backend/migrations/versions/a11b22c33d44_plan_execution_state.py)、[计划契约](../backend/contracts/v1.py)、[画布接口](../backend/api/routes/growth_spaces.py)、[计划组件](../apps/web/src/features/growth/WebPlans.tsx)、[画布组件](../apps/web/src/features/growth/WebCanvas.tsx)、[日记组件](../apps/web/src/features/journal/WebJournal.tsx)、[计划树测试](../backend/tests/test_v1_plan_tree.py)、[关系测试](../backend/tests/test_v1_plan_relations.py)、[计划引用测试](../backend/tests/test_v1_plan_refs.py)、[树／依赖图用例](../apps/web/tests/web-plan-tree.spec.ts)、[时间线用例](../apps/web/tests/web-plan-timeline.spec.ts)、[跨层连线用例](../apps/web/tests/web-canvas-cross-edge.spec.ts)、[框选用例](../apps/web/tests/web-canvas-select.spec.ts)、[缩放尺寸用例](../apps/web/tests/web-canvas-resize.spec.ts)。
- **开发库**：按负责人授权先在线备份 `data/zhitu_dev.db` 到 `data/zhitu_dev.backup-20261204-104422.db`，再原地升级 `f00dcafe1234 → a11b22c33d44`；旧数据未回填。
- **验证**：手动优先后端与迁移对拍 **43 通过、3 个 PostgreSQL 用例跳过**；隔离 production 栈最终合并运行 `web-*` **22 条全部通过**（含标签管理、跨层连线、框选、缩放尺寸、计划树／时间线／依赖图）；`tsc --noEmit`、Ruff 通过。看板在本条写入后重新生成。
- **全量后端**：941 条中 **873 通过、59 失败、9 跳过**。其中 `test_db_boot` 的 `EXPECTED_TABLES` 漏登记 `assets／tags／diary_tags／edges／plan_relations`，已在测试清单补登记并单测 13 通过；其余 58 条是既有失败（V1 规划智能体、部署脚本、推理探索等），与本次改动无关，仍按既有口径记录，不声称全绿。
- **已知取舍**：依赖图为只读推导，尚未提供图上拖拽建边；时间线暂不保存历史排期快照；跨画布边只在包含任一端点的画布列出，远端以标题和定位链接呈现。ZT-002 的 PostgreSQL 并发用例仍未补跑；全量后端仍有既有 V1 智能体用例失败，与本次无关。
- **下一阶段的前置**：ZT-021／022／023（手动会话、记忆与来源）依赖 ADR-013 的输入开放范围、记忆分类／置信度／来源删除策略；ZT-024／025 依赖 PostgreSQL 环境。需要负责人确认 ADR-013 后再进入阶段 5。

## 2026-12-04 · 阶段 5：手动会话、个人记忆与来源

- **分支与提交**：`codex/zt001-development-baseline`，本次无提交。
- **ADR-013 定案**：负责人确认全局／空间手动会话只保存用户消息、不调用模型；记忆类别自定义、三档认知类型、重要度 1–5、置信度 0–1 可空、有效／停用状态、日历有效期与 `confirmed_at`；来源统一 `source_type＋source_id＋note`，删除源记录只解除关联、保留记忆正文。详见 [决策记录](decisions.md) 的 ADR-013。
- **ZT-021 会话**：迁移 `b22c33d44e55` 新增 `v1_conversations／v1_messages`（与待退役的旧 AI 工作台表隔离）。接口支持全局／空间列表、创建、重命名、归档／恢复、删除和顺序分页；消息由服务端分配 `sequence`，同会话 `client_message_id` 唯一，重试返回原消息；归档会话只读。前端 [会话组件](../apps/web/src/features/conversation/WebConversations.tsx) 明确提示“AI 能力尚未接入”，从响应结构上不存在助手消息。
- **ZT-022 记忆**：新增 `memories`／`memory_sources` 模型与接口，支持类别、状态、认知类型、关键词筛选和游标分页；创建或明确修改内容时写入 `confirmed_at`，停用不影响正文；前端 [记忆组件](../apps/web/src/features/profile/WebMemories.tsx) 覆盖新建、编辑、停用／启用、删除与空态。
- **ZT-023 来源**：支持日记、消息、计划、成长空间、画布内容、手工六类来源；接口校验归属、拒绝重复与错误的 `source_id` 组合，来源列表返回解析后的标签、定位链接与失效标记。删除日记、计划、画布内容、会话／消息或成长空间时，在同一事务中解除对应来源关联，记忆正文保留；相关清理集中在 [来源服务](../backend/services/memory_sources.py)。
- **主要文件**：[会话模型](../backend/db/models/v1_conversation.py)、[记忆模型](../backend/db/models/memory.py)、[迁移](../backend/migrations/versions/b22c33d44e55_manual_conversations_and_memories.py)、[会话契约](../backend/contracts/v1.py)、[会话接口](../backend/api/routes/v1_conversations.py)、[记忆接口](../backend/api/routes/memories.py)、[会话测试](../backend/tests/test_v1_conversations.py)、[记忆与来源测试](../backend/tests/test_v1_memories.py)、[会话用例](../apps/web/tests/web-conversations.spec.ts)、[记忆用例](../apps/web/tests/web-memories.spec.ts)。
- **开发库**：先在线备份到 `data/zhitu_dev.backup-20261204-120707.db`，停止 8000 后端、原地升级 `a11b22c33d44 → b22c33d44e55`，再以无 `--reload` 重启；`/ready` 返回 200，OpenAPI 已含 `/conversations`、`/memories`、`/memory-source-options`。
- **验证**：手动优先后端集合与迁移对拍 **62 通过、3 个 PostgreSQL 用例跳过**（含阶段 5 专项 6 条）；`test_db_boot` 已登记四张新表并通过；隔离 production 栈最终合并运行 `web-*` **24 条全部通过**（含会话与记忆）；`tsc --noEmit`、Ruff 通过。
- **既知口径**：上一轮全量后端 941 条为 873 通过／58 失败／9 跳过；阶段 5 新增 6 条专项均通过，未再跑约 32 分钟的全量套件，因此不声称全量数字已更新。既有失败集中在 V1 规划智能体、部署脚本、推理探索与旧单写者扫描，与新版手动模块无关。
- **剩余**：ZT-002 的 PostgreSQL 并发／回滚用例仍需独立实例；ZT-024 空库部署与回滚演练、ZT-025 最终验收依赖该环境。阶段 1–5 的开发主链已全部进入 `REVIEW`，等待集中人工验收与 PostgreSQL 补跑。

## 2026-12-04 · 修复入口：根路径误入旧登录页

- **现象**：打开 `http://127.0.0.1:5173/` 时出现 Next.js 客户端异常页，或落到旧版 `/login`，而不是新版账户入口。
- **原因**：根路由原本重定向到旧工作台 `/today`，而根布局对所有非 `/workspace` 路径套了旧版 `AppShell`；它的旧登录守卫先于重定向执行，把访客送到旧 `/login`。同时开发服务器在多轮改动后积累了 `.next-dev` 旧分块，打开旧标签页会触发客户端分块错误。
- **修复**：根路由与 `/today` 改为重定向到 `/workspace/home`；[WorkspaceEntry](../apps/web/src/components/shell/WorkspaceEntry.tsx) 对 `/` 与 `/today` 跳过旧版外壳，让重定向先完成；清空 `apps/web/.next-dev` 并以无缓存方式重启 5173 开发服务器。
- **验证**：本机 Playwright 从 `/` 注册后进入 `/workspace/home`，并逐个打开首页、对话、记忆、日记、空间与账户页，均无 `Application error`；新增 [入口回归用例](../apps/web/tests/web-entry.spec.ts)，隔离 production 栈 **1 条通过**（`/` 与 `/today` 均落到 `/account?next=workspace`）。
- **给使用者的处理**：关闭旧标签页，重新打开 `http://127.0.0.1:5173/` 并强制刷新（Ctrl+Shift+R）；登录／注册请使用新版账户页，而不是旧版「登录知途」页。若仍报错，请提供浏览器 Console 的第一条红色错误和所在页面。
- **诊断痕迹**：排查时在开发库注册过两个 `diag-*`／`diag2-*` 测试账号，可直接忽略，不影响正式账号数据。

## 2026-12-04 · 交付进度与界面体验复核

- 26 项正式任务中 23 项为 `REVIEW`、1 项 `BLOCKED`、2 项 `TODO`，人工验收 0 项。任务摘要原先仍停在阶段 3，已更新。
- 独立重跑新版账户、计划、画布布局、对话、记忆及写入测试，26 通过、3 个 PostgreSQL 用例跳过。隔离生产构建后，核心流程、日记目录、计划时间线、对话、记忆 5 个 Playwright 功能用例通过。日常 5173 地址连接超时；未复跑全量后端与其余浏览器用例。
- 确认通用二级导航为空、各模块主体仍偏表单列表、记忆来源停在模块首页等差距。已写进 [任务看板](tasks.md) 的体验复核，保留原任务状态。本轮只审查与记录，未修改业务代码。

## 2026-12-04 · 前端修正列为主线

- 负责人指定由 Codex 依据既有 HTML 原型实施前端修正。新增 ZT-027 至 ZT-030，覆盖导航与日记、空间画布、首页时间线、对话及记忆来源，并约定集中验收。已更新任务、ADR-014 和看板。本次为文档更新。

## 2026-12-04 · ZT-027 至 ZT-030 前端集中交付

- **分支** `codex/zt001-development-baseline`。本次未提交。
- **目标** 按 HTML 原型还原左侧导航与模块层次，保留真实业务数据以及现有读写链路。
- **ZT-027** 工作台二级栏承载日记日期、标签、搜索、已存日记与 Markdown 目录。日记阅读区与编辑区分层，收起侧栏不会丢失模块状态。
- **ZT-028** 成长空间改为主题卡片，画布工具按用途分组，节点目录可选中并滚动到节点。保留平移、缩放、连线、分组与持久化路径。
- **ZT-029** 首页和空间时间线共用计划数据，补日期刻度、曲线卡片、状态和持续时间条，卡片继续打开真实计划详情。
- **ZT-030** 对话历史及记忆筛选进入二级栏。记忆来源直达对应日记、计划、消息、空间或画布节点，来源解析继续校验归属。
- **主要文件** [工作台样式](../apps/web/src/app/workspace/workspace.css)、[侧栏](../apps/web/src/components/shell/WorkspaceSidebar.tsx)、[前端模块](../apps/web/src/features)、[记忆接口](../backend/api/routes/memories.py)及对应页面入口和测试。
- **验证** `node scripts/dev/accept-e2e.mjs web-workspace.spec.ts web-diary-outline.spec.ts web-core-flow.spec.ts web-canvas-edge.spec.ts web-plan-timeline.spec.ts web-conversations.spec.ts web-memories.spec.ts` 在隔离生产构建输出 7 条通过；Windows 外层脚本在测试结束后未自行退出。相关画布、日记、计划、对话及记忆后端用例 12 条通过。TypeScript 和 Ruff 通过，定向 ESLint 0 错误、8 条既有警告。
- **人工验收** 进入新版工作台，依次检查日记筛选、阅读目录及编辑保存；新建成长空间，创建节点并用目录定位，刷新确认布局；修改一个计划，在首页和空间时间线交叉核对；从记忆打开来源并确认具体对象。桌面与 390px 日记截图见 `apps/web/artifacts/runs/20261204-130459-b8ebec7`。
- **决策与遗留** 沿用 ADR-014。视觉及完整使用感待集中验收；尚未穷举各模块的加载及保存失败场景，未重跑全量测试。ZT-002 的 PostgreSQL 专项及 ZT-024／025 单独跟踪。
- **本地验收入口** 常规 5173／8000 启动发生端口绑定冲突。隔离生产构建在 5275／8105 报告就绪，但在另一进程探测时连接超时，持续可访问的本地验收服务未核实。

## 2026-12-05 · 第一次功能审计复盘（ZT-027 至 ZT-030 验收准备）

- **工作** 按负责人提供的 F-001 至 F-023 对照设计、代码及既有用例，形成[第一次功能审计复盘](第一次功能审计复盘.md)。记录五项部分覆盖、视觉评审和编辑体验口径，保留原任务的人工验收状态。
- **验证** 检查条目完整性及看板同步。本次为文档审计，未修改业务代码，未重跑业务测试，未提交。

## 2026-12-05 · 第一次功能审计复核（独立审计与首轮评价）

- **分支与提交**：`codex/zt001-development-baseline`，HEAD `b8ebec7`（与 `master` 同一提交），工作区 121 项未提交改动，本次无提交。
- **目标与完成**：对[第一次功能审计复盘](第一次功能审计复盘.md)做独立复核：重跑 V0.1 浏览器与后端用例、探测本地验收入口、按 HTML 原型做 4 组同尺寸对照，并用定向探针核时间线卡片位置、长文目录反向高亮、日记日期筛选与 390px 布局。结论与首轮评价写入[第一次功能审计复核与评价](第一次功能审计复核与评价.md)。
- **验证**：`node scripts/dev/accept-e2e.mjs web-` 在隔离生产栈 **25 条通过**（53.0s，现场 `apps/web/artifacts/runs/20261205-150203-b8ebec7`）；15 个 `test_v1_*` 文件 **46 通过、3 跳过**（PostgreSQL 竞态缺实例）；`npm run typecheck`、`npm run contracts:check`、`python -m ruff check backend` 通过；5173 返回新工作台、8000 `/ready` 200 且 OpenAPI 含最新路由。
- **主要结论**：首轮 23 项判定中 15 项维持通过、F-016 因文件类型受限降为部分、F-002 由"待视觉评审"改为"未达成"；首轮未提示的两个验收阻断为 121 项改动（98 个代码文件、12,376 行）从未提交，以及 ZT-027 至 ZT-030 未达到各自验收标准。
- **主要文件**：[复核报告](第一次功能审计复核与评价.md)、`apps/web/artifacts/audit-20261205/`（原型／实装对照与 390px 截图）。
- **遗留问题**：提交基线；ZT-027 至 ZT-030 的形态修正；F-007 时间位置；F-016 文件类型；时间线位置、目录定位、日期筛选三条断言；PostgreSQL 竞态用例。未跑全量后端与 PostgreSQL。
- **下一步**：先提交验收候选，再按"功能闭环／形态符合"两轴分别验收。

## 2026-12-05 · 截图对照修补首批（ZT-027、ZT-029）

- **分支与提交** `codex/zt001-development-baseline`。先把当前 V0.1 候选及五步计划提交为 `a755e7f`，本轮修补留在工作区。
- **完成** 灰底主导航、首页标题和周期布局、居中日期、行内完成入口；日记侧栏分为日期／标签／目录并保留筛选，阅读页加入日期顶栏、编辑入口和返回顶部。沿用既有计划与日记接口。
- **主要文件** `WebWorkspaceShell.tsx`、`workspace.css`、`WebPlans.tsx`、`WebJournal.tsx`，以及首页、目录和标签浏览器用例。
- **验证** `npm --prefix apps/web run typecheck` 通过。定向 ESLint 0 错误，4 条既有 Hook 警告。首次浏览器运行暴露待执行状态未展示，已恢复；最终 `node scripts/dev/accept-e2e.mjs` 指定首页计划、依赖、时间线、导航、日记目录与标签用例，隔离构建输出 6 条通过，Windows 外层脚本未自行退出。截图见 `apps/web/artifacts/runs/20261205-162747-a755e7f/test-results`。
- **人工复核与余项** 对照用户截图看计划行和阅读版式。目录分组折叠、长文滚动同步、总体时间线按日期定位、空间与对话／记忆的界面修补仍在计划中。沿用 ADR-014。

## 2026-12-05 · ZT-027 日记按两张截图细化

- **分支与目标** `codex/zt001-development-baseline`，基线 `a755e7f`；本轮未提交。按目录与标签两张截图复现同一阅读页的布局和操作。
- **完成** 保存的日记默认阅读；标签视图展示真实计数、日期及当前记录；目录允许折叠、点击跳转与正文滚动联动；桌面正文独立滚动，日期栏、三栏宽度和正文排版按截图调整。
- **主要文件** `WebJournal.tsx`、`workspace.css`、`WorkspaceSidebar.tsx`、`WebWorkspaceShell.tsx` 及日记浏览器用例。
- **验证** TypeScript 和定向 ESLint 通过。隔离生产构建首轮 6 条通过，覆盖读取、保存、自动保存、图片、导航及两个日记侧栏视角。目录用例验证真实长文滚动、当前章节高亮和 390px 无横向溢出。调整二级栏及顶部间距后，目录和标签用例重跑 2 条通过，最终截图见 `apps/web/artifacts/runs/20261205-163811-a755e7f/test-results`。
- **人工验收** 用一篇已有多级标题和多个标签的日记，分别选择标签和目录，按两张图核对布局并检查切换期间保留同一篇正文。标签计数取现有接口，全部日记超过单页时暂不显示总数。沿用 ADR-014，状态保留 REVIEW。

## 2026-12-05 · ZT-027 日记编辑区、标签入口与标题快捷输入

- **分支与提交** `codex/zt001-development-baseline`，本轮未提交。
- **完成** 标题、日期和标签控制收为一组，正文用连续文档布局；标签侧栏可独立建标签，在具体标签下新建日记时预填，编辑时可添加其他标签。行首井号加空格即时生成标题，保存仍使用原有 Markdown 契约。
- **主要文件** `DiaryBodyEditor.tsx`、`WebJournal.tsx`、`workspace.css` 与日记浏览器用例。沿用 ADR-004、ADR-014。
- **验证** TypeScript 和定向 ESLint 通过。首轮 3 条通过，目录和标签测试各有 1 条失败；调整批量粘贴、编辑态标签面板和测试路径后，`node scripts/dev/accept-e2e.mjs` 的 5 条日记用例在隔离生产构建中全部通过，现场 `apps/web/artifacts/runs/20261205-164841-a755e7f/test-results`。
- **人工验收** 在标签视图建标签并进入该标签，新建日记，确认标签已预选；在标签选择里再勾一个。正文开头输入井号加空格、写下标题并回车，确认正文接续、保存刷新后标题仍在。编辑交互主要在 Chromium 验证，其他浏览器和移动键盘未复测。

## 2026-12-05 · ZT-028 成长空间画布专项（GC-01 至 GC-05）

- **分支与提交** `feature/growth-canvas`。日记与工作台基线 `e598059`；接口与文件能力 `48a005c`。
- **本轮完成** 独立画布坐标、平移和鼠标锚定缩放、小地图、布局恢复与撤销重做；Markdown 展示与防抖保存、文件元数据、拖入及图片粘贴；递归目录、跨层定位、空子空间、确认式批量删除、原子解组、连线端点与跨层投影、同主题移动。保留手工对话入口。
- **主要文件** `WebCanvas.tsx`、`workspace.css`、`backend/api/routes/growth_spaces.py`、`backend/contracts/v1.py`、资产服务及对应验收用例。
- **验证** `npm --prefix apps/web run typecheck`、生成契约和 Ruff 检查通过。相关后端用例 17 条通过，包含负坐标创建、目录重命名、递归删除确认、原子解组、Office 下载和权限隔离。首次浏览器重跑中出现沙箱进程磁盘错误，后续隔离生产构建已正常启动，首轮功能组和最新代码复跑均为 12 条通过。最终现场 `apps/web/artifacts/runs/20261205-203618-e598059/test-results`。Windows 外层脚本在结果输出后未自行退出。
- **人工验收与余项** 从成长空间创建空子空间，用根目录搜索并定位子空间的 Markdown 节点，调整位置、刷新及撤销布局。确认递归删除对话框显示内部节点数。完整结构撤销重做、卡片自动高度、完整右键菜单、跨主题移动、失败注入和生产 PostgreSQL 并发留在任务清单。附件只包含文字，界面按仓库原型和说明实现。

## 2026-12-05 · ZT-028 画布实机验收反馈及接手

- 在原画布专项中追加 GC-06（首屏布局）和 GC-07（鼠标直接操作），作为下一轮优先任务。记录布局原因、实现入口、交互映射及验收尺寸。
- 当前画布代码基线 `feature/growth-canvas` / `1d01670`。本次只更新计划和看板，未修改业务代码，未重跑业务测试。

## 2026-12-05 · ZT-028 GC-06 画布优先布局与 GC-07 鼠标直接交互

- **分支与目标** `feature/growth-canvas`，基线 `1d01670`。按负责人实机反馈把成长空间画布从“上方常驻表单 + 下方编辑区”改为默认主视图，并把常用操作改为鼠标直接完成。
- **GC-06 布局** 工作台外壳在画布路由进入全高模式，隐藏重复页头但保留可收起的目录；`WebCanvas` 新增 52px 紧凑顶栏，合并成长空间／空间名／子空间面包屑、画布／计划／时间线和 AI 协作；画布从顶栏下沿填满剩余视口。节点编辑、分组、移动、新建、连线和删除确认改为浮层或检查面板，底栏只留「新建／框选／适配内容／更多」，缩放与小地图固定在右下，提示改为不占布局的短 toast。定位节点时按检查面板宽度留出可视区，避免节点落在面板下。
- **GC-07 交互** 空白右键创建菜单按点击位置新建文本、子空间、图片／文件或计划引用；节点右键提供编辑、进入子空间、查看图片、打开计划、重命名、复制、移动、解组和删除。双击文字打开编辑、双击子空间进入、双击图片预览；节点右侧连接点拖到目标节点建立连线，点击连线就地编辑说明、方向、端点并删除。左键空白默认平移，显式「框选」工具用于框选并在选区菜单合并子空间。Delete、Ctrl/⌘+C、Ctrl/⌘+V、Ctrl/⌘+Z、Ctrl/⌘+Y、Esc 保留为键盘入口，跨画布连线仍可通过「更多 → 新建连线…」对话框选择端点。
- **主要文件** [画布组件](../apps/web/src/features/growth/WebCanvas.tsx)、[画布与外壳样式](../apps/web/src/app/workspace/workspace.css)、[工作台外壳](../apps/web/src/components/shell/WebWorkspaceShell.tsx)、[画布测试辅助](../apps/web/tests/support/canvas.ts)、[布局用例](../apps/web/tests/web-canvas-layout.spec.ts)、[鼠标闭环用例](../apps/web/tests/web-canvas-mouse.spec.ts) 及迁移后的画布／工作台浏览器用例。无后端、迁移或契约变更。
- **验证** `cd apps/web; npx tsc --noEmit` 通过；定向 ESLint 0 error、5 条既有 warning（`<img>` 与钩子依赖）。`node scripts/dev/accept-e2e.mjs` 在隔离 production 构建下单 worker 运行 15 条画布相关用例，15 passed / 0 failed，现场 `apps/web/artifacts/runs/20261205-213716-1d01670`。布局用例在 1440×900 与 1280×800 下确认画布起点低于 90px、高度填满视口、检查面板打开前后包围盒不变；鼠标用例从右键建两节点开始，完成拖拽连线、就地编辑、框选成组、双击进入、返回、刷新和再次进入。改前截图取自 `20261205-203618-e598059` 全页截图顶部并裁到 1440×900，改后同尺寸截图在该现场的 `test-results` 下。
- **人工验收与边界** 从成长空间进入画布，分别在 1440×900 和 1280×800 检查首屏只看到一层顶栏和画布；右键建两个节点、拖连接点连线、点击连线改方向和说明、框选合并子空间、双击进入并返回，刷新后复查。触屏手势、移动端窄屏细节、结构操作完整撤销、失败注入和生产 PostgreSQL 并发仍未验证；本次主要在 Chromium 桌面验证。
- **交接** 手工核对后由负责人决定是否验收 GC-06／GC-07；如需要，下一步补移动端和触控、结构操作统一撤销与失败恢复。

## 2026-12-06 · ZT-027 主导航跨页面尺寸一致

- **分支与问题** `feature/growth-canvas`。负责人反馈从画布等页面进入日记时，主导航会突然变大，视觉上像整块导航被放大。
- **原因** 日记专属样式在 `min-width: 761px` 里同时放大了主导航：字号 `16px → clamp(17px,1.8vw,22px)`、图标行距 `12px → 22px`、侧栏宽度 `168px → clamp(140px,13.5vw,174px)`。实测 1440×900 下主导航高度从 248px 变成 318px，因此切页时明显跳动。
- **修正** 移除日记对主导航宽度、字号和行距的覆盖，主导航沿用全站基线（168px、16px、12px 行距）；日记只保留正文列排版和页面侧栏展开（`clamp(210px,22vw,284px)`）的差异。
- **主要文件** [工作台样式](../apps/web/src/app/workspace/workspace.css)、[导航回归用例](../apps/web/tests/web-workspace.spec.ts)。
- **验证** 探针实测五处导航指标在首页、日记、成长空间、个人记忆完全一致（宽度 168px、字号 16px、行距 12px、行高 40px、导航高 248px）；`npx tsc --noEmit` 与定向 ESLint 通过。隔离栈 `node scripts/dev/accept-e2e.mjs` 运行导航与 5 条日记用例，6 passed / 0 failed，现场 `apps/web/artifacts/runs/20261206-114446-592398d`。改前／改后 1440×900 截图：`apps/web/artifacts/nav-before-journal.png`、`nav-after-journal.png`，对照 `nav-before-spaces.png`、`nav-after-spaces.png`。
- **人工验收** 从首页或成长空间点击「日记」，主导航的图标、文字和行距应与之前完全相同，只有页面侧栏与正文区按日记布局展开；切回其他模块不应再发生变化。仍在 `REVIEW`，等待负责人确认。

## 2026-12-06 · ZT-029 首页统一任务编辑窗口

- **基线** 先将现有时间地图实验单独提交为 `1463ced`，该实验保留在产品实验室。首页实施计划已登记，范围见 ADR-015。
- **交付** 首页提供每日、每周、每月、年度和待安排任务池。按所浏览周期预填日期，改期后刷新对应列表。新建和编辑共用浮层，允许预填时间、切换预设、自定义日期、查看并逐层编辑子计划，超出父级时间时仍可保存。首页时间线暂缓，成长空间既有时间线与进阶计划设置可继续访问。
- **持久化** 在计划模型增加兼容旧数据的可空创建来源。创建或编辑时新增的计划分支作为同一事务提交，沿用创建幂等键、编辑版本保护及日期契约。独立 SQLite 已从空库迁移到新 head，日常开发数据库未改动。
- **验证** 计划、新版账户等 SQLite 后端共 15 条通过。隔离 production 构建与 6 条 Chromium 测试通过，覆盖仅名称创建、改期归类、年度翻页、三层计划、越界提示、保存后新增子任务、390px 窄屏浮层及成长空间和来源回归。现场 `apps/web/artifacts/runs/20261206-122651-1463ced`。Windows 外层脚本在用例结果输出后未自行退出。TypeScript、Ruff 和契约检查通过，定向 ESLint 0 错误、1 条既有 Hook 警告。
- **人工验收** 从首页任一周期点右上角加号，用任务名创建；打开同一任务，在自定义日期中设置跨月区间，在周、月、年视图核对。添加子计划再进入增加下一层，返回父级保存，刷新后重新展开。等待实机验收。

## ZT-003 · 新版登录页视觉更新

- 依据负责人提供的参考图重做 `/account` 访客界面。水墨树背景为 46 KB WebP，落叶由 CSS 驱动并尊重系统减少动态效果设置。沿用现有登录、注册及会话跳转。
- TypeScript 通过。本机 Edge 验证 1440px 和 390px 视口、背景正常加载、落叶动画、减少动态效果和注册表单切换。登录页视觉待负责人验收。
- 根据反馈放大并加深落叶、加快下落节奏，在下方加入两层不同速度的横移远雾。本机 Edge 验证叶片与远雾位置持续变化，以及减少动态效果同时关闭两层动画。

## ZT-027 · 工作台树苗与日记三种侧栏视图

- 共用主导航使用线条芽苗图标，个人设置上方加入透明水墨树苗素材。沿用主导航统一尺寸。
- 日记的新建动作移到侧栏标题旁。日期视图使用月份折叠、条目摘要和可展开筛选；标签视图宽屏并列分类与结果，正文显示关联标签，窄屏上下排列；目录保留当前文档、折叠和双向章节定位。
- TypeScript、看板同步检查及 6 条隔离 Chromium 用例通过，现场 `apps/web/artifacts/runs/20261206-215426-5c3ac6e`。重建本地前端缓存后，Edge 实际验证登录、日记三视图、树苗素材和 390px 宽度。
- 根据负责人反馈将标签结果调整为在当前标签下方纵向展开。再次点击收起，切换标签保留右侧正文。本机 Edge 验证展开内容位于标签下方及再次点击收起。
- 根据负责人反馈移除日期视图的年月标题、分组和折叠。跨月日记作为同一列表按日期倒序展示，仍可使用日期筛选和搜索。

## ZT-027 · 日记编辑页布局及保存交互

- 按新参考图调整顶栏、可选标题、紧凑标签和底部文档工具栏。空白新建以本地临时行呈现，标题缺省以空字符串持久化，无需迁移，列表使用正文摘要，阅读时省略标题区。
- 新建和既有日记统一防抖自动保存。保存过程中继续输入会保留最新内容，失败可用 Ctrl + S 重试，删除通过更多菜单确认。标签维护移到侧栏。
- TypeScript、定向 ESLint、Ruff 和 7 条后端用例通过。隔离环境中 6 条浏览器用例最终通过，覆盖无标题首次保存、失败后键盘重试、下划线预览、图片、标签维护、删除与记忆来源。标签测试更新定位后单独重跑。重启本机开发栈后，Edge 验证登录、桌面空白编辑区及 390px 标签弹层。
- 编辑提示改为浮层，窄屏编辑时上方列表独立滚动。标签弹层打开时聚焦搜索但保留滚动位置；点外侧关闭且不改动已选标签。Edge 实机验证 1440px、390px 下弹层打开前后编辑区位置一致，外部点击可关闭。
- 日记编辑区改为顶栏、独立滚动的正文和底部工具栏。长文滚动时顶栏分隔线与工具栏位置固定。标题输入去掉边框和聚焦外框，保留光标。
- 根据反馈将日记编辑与阅读的默认正文字号统一为 16px，保留标题层级。

## 2026-12-07 · ZT-027 日记切换防闪与导航折叠动效

- **反馈** 日记里来回切换时，「新建」等按键会闪一下；一级、二级导航的展开和收起是瞬间跳变，希望改成连续、有方向感的过渡。
- **定位** ①打开日记和切换侧栏视图都复用了同一套 `busy` 写入态，整排按钮被 `disabled`，全局禁用样式把透明度压到 0.4 再恢复；切换筛选还会先清空列表显示「正在读取日记…」，于是出现压暗和空态两个闪点。②折叠按钮要等设置接口返回才更新 DOM，主导航宽度 168→62、页面侧栏 360→55 都是一次跳变，按钮自身在等待期间还会变灰。
- **修正**
  - 读操作不再进入 `busy`：打开日记改为只标记当前行（`data-opening`），失败仍走错误提示；切换筛选保留旧列表并用 `aria-busy` 表示刷新，「新建」不再因读取或加载而禁用。
  - 折叠改为「先本地更新、再串行写回设置」：侧栏宽度立刻响应，网络只做持久化；写入失败回退到服务端值。主导航宽度、页面侧栏宽度、标签淡出、图标旋转和水墨背景位置统一使用 `--motion-panel` / `--ease-ui` 令牌，面板内容以透明度收放，折叠后图标在栏内居中。
  - 日记的日期／标签／目录列表只在切换视图时挂载，补一次轻微淡入；减少动态效果设置下所有位移降为纯透明度变化。
- **主要文件** [工作台外壳](../apps/web/src/components/shell/WebWorkspaceShell.tsx)、[日记页面](../apps/web/src/features/journal/WebJournal.tsx)、[工作台样式](../apps/web/src/app/workspace/workspace.css)。
- **验证** Chromium 探针采样：打开／切换日记时「新建」按钮透明度恒为 1 且不进入 disabled；主导航收起在 260ms 内出现 15 档中间宽度（168→144→…→62），展开同样连续；页面侧栏 360→55 连续过渡。隔离栈 10 条用例通过，覆盖导航、账户设置、5 条日记用例、画布布局、空间流程与首页流转，现场 `apps/web/artifacts/runs/20261207-184628-e8fb142`；`npx tsc --noEmit` 与定向 ESLint 通过。折叠与展开中间态截图见 `apps/web/artifacts/nav-collapse-mid.png`、`nav-expand-mid.png`、`nav-final-icons.png`。
- **人工验收** 在日记里连续点开不同日记、切换日期／标签／目录，观察「新建」和侧栏按钮不再变灰或闪空；点击收起／展开主导航和页面侧栏，确认宽度与文字是连续收放，刷新后状态保留。等待负责人实机确认。

## 2026-12-07 · ZT-028 无限画布与工作台个人设置

- 先将参考图、功能描述和负责人的补充同步到任务文档及 ADR-016，方案提交为 `24712cd`。
- 取消画布底部工具栏及右下角缩放按钮。左键点空白创建，拖动框选，中键平移，滚轮以指针为锚缩放。顶栏菜单承接辅助命令，节点菜单承接日常管理，小地图用于定位。各画布在浏览器标签页内单独记忆视野。
- 右键节点开始连线，左键点击目标完成，空白、右键或 Esc 取消。实线与虚线随边持久化，可编辑方向和说明。数据库迁移给已有边提供实线默认值，跨层边继续显示真实远端定位。复用文件上传、内容保存及子画布事务，增加从鼠标坐标粘贴和子空间描述入口。
- 「个人设置」进入工作台内的设置页，支持知途默认、浅苔绿、雾霭蓝三个预设。即时预览，保存后写入账户偏好；刷新、切页及退出登录走现有会话流程。
- 验证：隔离 production 构建成功，15 条 Chromium 用例通过，覆盖桌面无底栏、鼠标创建与连线、分组、跨画布定位、视野操作、主题刷新恢复、偏好即时更新及退出。现场 `apps/web/artifacts/runs/20261207-192648-89695e3`。16 条后端用例、Ruff、生成类型与看板一致性检查通过。前端构建仅有既有警告。
- 待跟踪：创建、删除、合并和连线的通用撤销、剪贴板权限及文件替换的整套浏览器回归、PostgreSQL 并发回归。人工验收可先从左下「个人设置」切换主题，再进成长空间验证左右键、中键及刷新恢复。

## 2026-12-07 · ZT-028 设置与成长空间图标视觉修整

- 参照负责人提供的两张图，将工作台内个人设置改为四个可折叠分区，加入摘要、主题化开关及保存反馈。成长空间统一卡片图标的底色、线条与大小，按活跃和归档状态呈现芽苗或归档盒。
- TypeScript、隔离 production 构建和 3 条浏览器用例通过。回归覆盖设置折叠、主题预览与保存、账户兼容入口及成长空间和画布布局。截图现场 `apps/web/artifacts/runs/20261207-194023-ed620c5`。

## 2026-12-07 · ZT-028 画布切割与编辑连续性

- 右键轻点用于连线，右键拖动超过 8px 显示轨迹并选中首个命中对象。确认后复用删除节点、解组或删除边的接口；解组将内容移回当前画布。
- 文档节点复用日记 Markdown 编辑器及井号加空格的标题操作。自动保存期间保持正文可编辑，保存提示移到编辑区内。
- 顶部区分空间路径、当前标题和视图标签。目录增加主画布入口、节点类型图标与当前层级状态。
- TypeScript、隔离 production 构建及 4 条浏览器用例通过，现场 `apps/web/artifacts/runs/20261207-195619-4641e6b`。追加的完整鼠标流程验证断线、删除节点与解组，现场 `apps/web/artifacts/runs/20261207-195851-4641e6b`。待实机验收。

## 2026-12-07 · ZT-031 空间目录树

- **反馈** 负责人给了现状图与目标图：目录只有一层扁平列表、节点卡片每类各长一样。本轮先做目录（ZT-032 卡片、ZT-033 右键即删、ZT-034 新建即落节点依次排期）。
- **定位** 目录把子空间内容塞进写着「子空间内容」的 `<details>`，每层重复同一句话，层级只能靠重复标签读出来；叶子行没有类型区分，搜索会把整棵树压平成一条列表。
- **改法**
  - `renderDirectory` 改为一行一级：子空间行是「折叠箭头 + 名称 + 子项数量」，子级用 `.web-canvas-tree .web-canvas-tree` 缩进 14px 并带一条竖线；叶子行带类型图标，点击仍走原来的 `locate`。
  - 目录新增可滚动容器、空态文案，底部「+ 新建子空间」与「N 个内容节点」；新建入口复用画布创建草稿，落在当前视野左上角，不要求用户先点画布。
  - 批量选择框保留原可访问名「选择 X」，改为自绘方块、默认收起，悬停或已选中时出现——目录首先是读层级的地方，一排默认可见的黑框会把扫读节奏打断。
- **主要文件** [画布](../apps/web/src/features/growth/WebCanvas.tsx)、[工作台样式](../apps/web/src/app/workspace/workspace.css)、[目录树用例](../apps/web/tests/web-canvas-tree.spec.ts)。
- **验证** `npx tsc --noEmit` 通过；新增 2 条 Chromium 用例通过（`web-canvas-tree.spec.ts`，7.9s），覆盖树形、计数、搜索、空态、新建入口与目录勾选参与批量操作；`web-canvas-layout.spec.ts` 复跑通过。截图见该次运行目录下 `canvas-tree.png`。
- **新发现（ZT-035）** 顶栏「画布更多操作」菜单会在点击前被从 DOM 卸载，`tests/web-canvas-directory.spec.ts` 在改动前的 HEAD 上同样失败（已用 `git stash` 复跑确认），与本次目录改动无关；本轮用例改走「点空白 → 新建内容菜单」这条稳定路径，该缺陷另记 ZT-035。
- **人工核对** 打开一个有子空间和文档的空间：目录应能一眼看出层级与子项数量；搜索一个文档名只剩命中行；点底部「新建子空间」确认卡片落在当前视野内；勾选两行确认底部出现「已选 2 个节点」。

## 2026-12-07 · ZT-032 节点卡片统一骨架

- **定位** 四类节点各写一套标题行：文本卡是「图标 + 标题」，子空间卡把 `子空间 · N 项` 直接排在标题下，图片卡没有分类，文件卡把格式、体积、日期堆成三行小字；同一画布上四种字号和间距，扫读时看不出它们是一类东西。
- **改法**
  - 节点卡拆成三段：`web-canvas-node-head`（24px 图标 chip + 类型标签 + 更多按钮）、`web-canvas-node-heading`（标题 + 子空间「进入子空间」）、`web-canvas-node-body`（类型主体）。类型标签走新增的 `NODE_KIND_LABEL`。
  - 子空间卡去掉 `<details>预览内容`，改为主体里的前三项子节点摘要；进入入口移到标题行，标题与入口同基线。
  - 文件卡把「格式 · 体积」与「更新于 日期」拆成两行元信息；计划引用卡保持状态 + 标题。
  - 样式统一为 12px 圆角、1px 边、两层柔影；图标 chip 按类型分色（文档蓝灰、图片绿、文件红、子空间草绿）；更多按钮默认透明，悬停、聚焦或选中才出现。
- **主要文件** [画布](../apps/web/src/features/growth/WebCanvas.tsx)、[工作台样式](../apps/web/src/app/workspace/workspace.css)、[卡片骨架用例](../apps/web/tests/web-canvas-card.spec.ts)。
- **验证** `npx tsc --noEmit` 通过；`web-canvas-card.spec.ts` 通过，断言骨架结构并用 `getComputedStyle` 核对两类卡片圆角均为 12px、标题均为 15px/650，以及更多按钮的悬停显隐；回归 `web-canvas-layout`、`web-canvas-plan-ref`、`web-canvas-resize`、`web-canvas-select`、`web-canvas-tree`、`web-canvas-file-node`、`web-canvas-group`、`web-canvas-edge`、`web-canvas-cross-edge`、`web-canvas-empty-state` 全部通过。截图见 `apps/web/artifacts/runs/20261207-204108-dev/` 下 `canvas-cards.png`。
- **环境处置** 批量跑用例时注册接口触发 `register_throttle_limit`（默认 10 次 / 15 分钟）导致 4 条用例误报，已确认是限流而非代码问题；本地开发后端以 `REGISTER_THROTTLE_LIMIT=500` 重启后复跑转绿。另：本地 `data/zhitu_dev.db` 落后两个迁移，已按启动提示执行 `alembic -c backend/alembic.ini upgrade head`。
- **人工核对** 并排放 Markdown 卡与子空间卡：头部高度、标题基线、圆角与阴影应一致；悬停任一卡只在右端出现一个「⋯」，不遮挡正文。

## 2026-12-07 · ZT-033 右键滑动即删

- **反馈** 右键按住滑动应当直接删除节点 / 断开连线 / 解散子空间，不要划完再弹一个确认框。
- **定位** 手势本身早就实现了（`moveCut`，超过 8px 起手、按线段采样取首个命中），但指针抬起后只清轨迹，真正的删除要等用户在「确认切割」对话框里再点一次——手感上等于「划了没生效」。
- **改法**
  - 新增 `finishCut`：抬起时若手势移动过且命中目标，连线与普通节点当场执行；`deleteNode` / `deleteEdge` 增加可选文案参数，提示写成「已删除「标题」」「已断开「A」到「B」」。
  - 「确认切割」对话框收窄为只服务子空间解组——它会把内部内容搬回当前画布，值得停一次。
  - Esc 仍然随时放弃：清轨迹、清目标，不产生任何写入。
- **主要文件** [画布](../apps/web/src/features/growth/WebCanvas.tsx)、[鼠标流程用例](../apps/web/tests/web-canvas-mouse.spec.ts)。
- **验证** `web-canvas-mouse.spec.ts` 通过：断线、删节点均断言「无对话框 + 提示文字」，新增「Esc 中途放弃不写库」一段；`web-canvas-edge`、`web-canvas-cross-edge` 同步回归通过。
- **未做** 撤销。仓库目前只有布局撤销，删除/断线没有服务端恢复接口；误划后无法一键还原，已单独记为 ZT-036。
- **人工核对** 划一条连线当场断开且提示写明两端；划一个节点当场消失；划子空间仍弹一次确认；划到一半按 Esc，确认没有任何变化。

## 2026-12-07 · ZT-034 新建即落标准节点

- **反馈** 新建节点被「先填标题」卡住；希望点完类型就直接出现一张标准大小的 Markdown 卡，然后点进去写。
- **改法**
  - 文本节点跳过草稿表单：`startCreate('text')` 直接调 `quickCreateText`，创建后走一次布局接口把尺寸设为 320×260（创建接口不接受宽高），随即打开详情编辑器。
  - 标题先给「无标题」，正文保存后若标题仍是占位、正文有首行，则补一次节点重命名（失败不影响正文保存）。
  - 抽出 `NODE_SIZE` / `NODE_STEP`：卡片从 220×160 放大到 320×260 后，工具栏与目录的新建步长同步放大到 360×300，否则第二张卡会压住第一张的连线点。
  - 子空间与计划引用保留各自表单（名字/引用对象不是随手能定的）。
- **主要文件** [画布](../apps/web/src/features/growth/WebCanvas.tsx)、[用例公共步骤](../apps/web/tests/support/canvas.ts)、[新建流程用例](../apps/web/tests/web-canvas-quick-create.spec.ts)。
- **验证** 新增 `web-canvas-quick-create.spec.ts` 通过（即时出卡、尺寸下限、首行成为标题、双击回到详情）；`web-canvas` 全量 13 条用例通过。顺带修了两处被新尺寸暴露的测试假设：第二张卡会落进第一张卡（连线点被盖住）、橡皮筋框太小只罩住一张卡。
- **既有失败（与本轮无关）** `canvas-create.spec.ts` 的「平移并缩放之后双击」与「取消不写库」两条在改动前的 HEAD 上同样失败（已用 `git stash` 复跑确认），分别是旧 React Flow 页面与 AI 规划链路的既有问题。
- **未做** 点击节点直接进详情：试过，会和单击选中、右键连线、拖动抢同一次点击，还会让右侧面板挡住刚点的卡；进入详情统一走「新建后自动打开 / 双击」两条稳定路径。
- **人工核对** 空白处点一下 → 选「文本节点」：卡片立刻出现、右侧可直接写；写一行等保存，标题自动变成那一行；再建一张确认不重叠。

## 2026-12-08 · ZT-028 画布使用规范与修正方案

- 按负责人反馈将六项问题整理进 [画布使用文档](画布使用文档.md)，逐项记录目标用法、修改方案和验收标准。
- 结合当前工作区核对已有图片代码、拖动时清空预览的时机、Markdown 的自动命名及分组流转。图片问题的实机复现和根因验证纳入后续工作。

## 2026-12-08 · ZT-028 画布使用文档六项实施

- **基线** 工作区包含上一轮未提交的画布改造（契约允许空标题、节点选项带几何、内嵌子画布与缩略图、卡片骨架与目录树）。本轮按 [画布使用文档](画布使用文档.md) 收尾并逐项验证。
- **顶部与目录** 顶栏实测 80px（目标 72–84）：路径与当前空间名在首行，视图标签单独成行，画布网格从标签下沿开始；目录树行高 28px、子级缩进带引导线、独立滚动，底部「新建子空间 + N 个内容节点」，勾选框悬停／聚焦／选中才出现。
- **图片与类型** 空白菜单明确「图片…」「文件…」，选择后按发起位置创建；双击图片打开原图预览；卡片与目录共用类型图标。补齐了图片菜单与预览的浏览器断言。
- **保存连续性** 拖动与尺寸调整在接口返回前继续显示手势结束时的几何，成功后不再弹中央「已保存」；失败保留待重试位置，错误提示旁提供「重试布局保存」「恢复上次保存的位置」。新增 `web-canvas-save.spec.ts`，把布局接口压慢 700ms 逐帧核对，再注入一次 500 验证重试与刷新读回。
- **Markdown 标题** 标题选填并按空字符串持久化；卡片与目录用正文首个可读行作摘要；正文首行保存后自动补标题；共享全文的两个节点仍可各自命名（补进 `web-canvas-sharing.spec.ts`）。
- **子空间** 合并立即落卡、自动命名并顺延重名，不再弹命名框；卡片显示真实子节点摘要与按几何绘制的缩略图，空子空间给简洁空态；进入时在父画布上打开带 24–40px 边距的内嵌子画布，父层可见但不可交互；关闭、面包屑、浏览器返回与刷新直达链接均验证。内嵌边距从贴顶 84px 调整为 104px（顶栏下 24px），窄屏压缩到 8–10px。
- **主要文件** [画布](../apps/web/src/features/growth/WebCanvas.tsx)、[工作台样式](../apps/web/src/app/workspace/workspace.css)、[节点契约](../backend/contracts/v1.py)、[空间/节点路由](../backend/api/routes/growth_spaces.py)、[画布用例公共步骤](../apps/web/tests/support/canvas.ts)、[保存连续性用例](../apps/web/tests/web-canvas-save.spec.ts)。
- **验证** `npx tsc --noEmit` 与定向 ESLint 通过（仅既有 `<img>`／Hook 依赖警告）。隔离 production 构建 19 条画布用例一次通过 17 条；`web-canvas-plan-ref`、`web-canvas-select` 因批量注册触发接口限流各自超时，单独复跑通过。`web-canvas-save`、`web-canvas-group`、`web-canvas-file-node`、`web-canvas-sharing`、`web-core-flow`、`web-canvas-card`、`web-canvas-quick-create`、`web-canvas-tree` 均通过。现场 `apps/web/artifacts/runs/20261208-134046-57c72cc`。
- **人工验收** 在 1440×900／1280×800 打开有子空间的空间：顶栏只占一层且网格紧贴其下；目录可折叠到 28px 行并搜索定位；空白菜单选「图片…」选一张 PNG，双击看原图；拖动卡片后立刻松手，位置不应先回弹，成功时无中央提示；选中两张卡合并，原处直接出现「子空间」并带缩略图；双击进入后父画布仍可见、边距均匀，关闭回到原视野。写入失败可在提示旁重试。
- **边界** 触屏手势、拖入与剪贴板粘贴的浏览器权限差异、移动端 390px 下的内嵌边距与缩略图密度仍需实机复核；通用撤销（删除／合并／连线）仍按 ZT-036 另立。

## 2026-12-08 · ZT-028 第二轮实机反馈（图片饱满度、目录色块、右键手势）

- **反馈** ①图片放进节点后画面占比太小，没有参考图那种饱满感；②目录里的勾选框可以去掉，选中用色块标记即可；③右键长按删除／释放子空间、两个节点之间建连线的手感仍然没有实现。
- **图片卡** 去掉图片卡单独占用的标题行，画面紧接「图片」分类行铺到卡片底边；`object-fit` 从 `contain` 改为 `cover`，创建图片节点时补一次布局写入把尺寸设为标准卡片 **320×260**。实测画面 318×218（占卡片高约 84%、宽 100%），旧版在 220×160 卡里只有约 90px 高。
- **目录选择** 移除所有勾选框，选中改为整行淡底 + 左侧色条；点行 = 选中并定位，`Ctrl/⌘/Shift` 点行 = 追加／移除多选。深层搜索命中的节点点行会直接跳到它所在的画布并定位。回归用例补「目录没有 checkbox」和「两行色块选中」断言。
- **右键手势** 统一为「按住右键拖动，松手即执行」：从节点 A 拖到节点 B 建连线；划过普通节点当场删除；划过连线当场断开；划过子空间当场解散并把内部节点移回当前画布（取消上一轮的确认对话框）。提示文案改用 `displayTitle`，未命名节点显示正文摘要，不再出现「已删除「」」。Esc 仍然随时放弃且不写库。
- **主要文件** [画布](../apps/web/src/features/growth/WebCanvas.tsx)、[工作台样式](../apps/web/src/app/workspace/workspace.css)、[图片/文件用例](../apps/web/tests/web-canvas-file-node.spec.ts)、[目录树用例](../apps/web/tests/web-canvas-tree.spec.ts)、[鼠标流程用例](../apps/web/tests/web-canvas-mouse.spec.ts)、[移动用例](../apps/web/tests/web-canvas-move.spec.ts)。
- **验证** `npx tsc --noEmit` 通过。隔离 production 构建 **19 条画布用例全部通过**，现场 `apps/web/artifacts/runs/20261208-141155-625e39c`；其中图片用例断言卡片 ≥300px、画面宽 ≥95%、高 ≥75% 且 `object-fit: cover`；鼠标用例覆盖右键拖拽 A→B 建线、划节点删除、划连线断开、划子空间解散、Esc 放弃；目录用例断言无 checkbox、两行色块选中与深层搜索结果跳转。Probe 实测：右键拖拽后 `edges=1`、划子空间后 `subspace=0` 且两节点回到当前画布、提示为「已删除「甲」」。
- **人工验收** 空白菜单选「图片…」放一张竖图／横图，看画面是否铺满卡片且裁切自然；在目录里点一行看淡底色条，Ctrl 点第二行看两行同时标记并出现「已选 2 个节点」；按住右键从一张卡拖到另一张卡松手应出现连线，按住右键划过节点／连线／子空间应分别删除／断开／解散且无确认框。
- **风险与边界** 划割手势与「删除」共用右键，误划会直接删除且当前没有通用撤销（ZT-036）；触屏设备没有右键，本轮未覆盖手势替代方案。图片 `cover` 会裁掉超出卡片比例的部分，双击仍可看原图。


## 2026-12-14 ZT-037 时间线设计评审稿

- 基线 2d7e360，工作区干净，已保存本地分支 codex/pre-timeline-20261214。对照计划模型、时间线视图、缩放工具与既有决策，提交多尺度设计提案。仅文档，未改变业务、数据库或原始需求，未运行应用测试。

## 2026-12-14 ZT-038 初始时间线与空间轨迹

- WebWorkspaceShell、WebAccount、WebPlans 和 LifeTimeline 接通新版入口、曲线、缩放平移、聚合、筛选、计划编辑和完成历时。未改表。日记按日历日期展示。
- 验收：每日、每周、每月各新建任务，在首页时间线聚焦记录，完成后刷新；写日记并对照空间时间线，检查空间只显示本空间计划。滚轮由人生放大到日，拖动并回到今天。
- 验证：tsc --noEmit 通过，pytest 计划及计划树 7 条通过。首轮缩放中心取整偏移已修复，端口冲突后独立端口生产构建与 Playwright 3 条通过，现场 apps/web/artifacts/runs/20261214-092300-e5eab5e。已查看桌面截图。
- 边界：重开清空完成时间，未追踪实际工时。当前分页取全量再前端聚合，未压测大数据或验证手机曲线手势。曲线自动生成。未实现独立多线与预演。
## 2026-12-14 · ZT-028 画布概览、关系目录与演示数据

- 按负责人反馈调整 Markdown 和图片卡片，缩小到概览级别时保留节点类型、文字轮廓及图片。子空间用真实布局及内部连线绘制缩略预览。
- 目录按同一画布的有向连接组织层级。无连接的节点同级并列，同一节点最多挂在一个父项下，成环时保留一个可展开入口。物理归属仍由子空间决定，跨画布连接保留在画布上。
- 本地演示账号打开「画布验收 · 山野观察计划」。内有 Markdown、图片、Word、实线、虚线、独立节点，以及主画布 → 执行计划 → 现场记录三层。样例可用 `scripts/dev/seed-canvas-demo.py` 重建，重复运行复用该演示空间。
- 验证：隔离 Chromium 两轮共覆盖 18 条画布用例，重跑覆盖卡片尺寸、缩小后图片与类型标识、连线目录回退及共享内容。后端布局与连线 11 条通过。演示账号通过应用接口验收三层分别有 5/3/2 个节点、3/1/1 条连线，图片与 DOCX 下载成功，DOCX 包内 XML 完整。当前环境未完成 Word 页面渲染。

## 本地画布体验恢复

- 两个本地 SQLite 库均通过 quick_check，迁移为 d44e55f66778。演示账号在本地体验库。默认端口冲突使演示服务未成功启动。
- 本地启动脚本支持指定前端和后端端口，通过进程环境统一代理、浏览器来源和资产目录。使用前端 5342、后端 8172 启动同一个本地体验库。
- 使用演示账号在宿主浏览器验证实际图片加载、往返拖动并保存、Word 下载及两级嵌套空间。

## 2026-12-14 · 原地址的画布布局 503 恢复

- 在宿主复现 5173 对应旧后端 8000 的登录写入返回 503，备用后端对同一体验库可以保存。两个后端的就绪接口均显示正常，因此不能只用就绪接口判断写入能力。
- 核对后仅替换旧的 8000 后端进程，沿用原 Python 环境、本地体验库与前端 5173。宿主浏览器验证登录、拖动保存、刷新坐标持久化及把演示节点拖回原位。两次布局写入均返回 200。

## 2026-12-18 · ZT-039 独立交互体验

- 先提交 680a239 保存原状。打开 apps/web/public/studio.html 体验曲线缩放与临时融合，切到无限画布，Shift 多选后整理讨论，写下结论并填入时间即可定位任务。
- Edge 临时配置验证初始 13 项、融合、双击编辑、多选结论新增两条连线、刷新恢复、新建独立线及组合、滚轮缩放。尚未验收触屏、密集数据和极端尺寸。
- 仅使用浏览器本地样例，未改正式工作台、接口和数据，未接模型。设计待负责人体验。

## 2026-12-18 · ZT-040

- 合并首页标题与切换栏，移除常驻明细列表，直接在曲线上下编辑和完成计划。共享空间时间线同步调整。长期项目独立页待讨论。
- typecheck 通过，ESLint 仅 WebPlans 原有 editing 依赖警告。组件静态渲染验证同刻 1、3、8 项分别显示 1、3、4 个标题。未完成浏览器验收。

## 2026-12-18 · ZT-040 密集记录布局

- 限定现在标记的 CSS 范围。按优先级选择标题、上下两侧避让、复用上次侧别，20px 内记录合并为纹理标记。点击查看日期、范围和历时。更新两项端到端测试的详情断言。
- typecheck 通过。Edge 隔离加载实际组件与样式，39 条本地样例在 1200、390、900px 窗口分别显示 6、2、6 个标题，边界无碰撞。验证密集展开、完成与编辑回调、滚轮后渲染。未运行全站端到端及真实保存。

## 2026-12-18 · ZT-041 画布手势

- 时间线保留为演示。正式 WebCanvas 支持双轴像素滚动平移，Ctrl/⌘ 或常见整格滚轮缩放。右键原地按住 650ms 提示，松开复用原删除或解组，Esc 取消。浏览器无法直接识别输入设备，滚动步长为启发式判断。
- 沙箱浏览器启动失败，宿主默认 8100 冲突。改用隔离端口 18271/18272，运行 20261218-232811-7fffcd7，生产构建成功，web-canvas-mouse、move、resize 三项通过。平移使用合成 wheel，未实测物理触控板。

## 2026-12-18 · ZT-042 右键手势修复

- 原先长按后移动达到 8px 会取消。现在按下时由视口捕获指针，松开时区分连接、切割和删除，命中对象同步写入手势。保留编辑控件原有行为。
- TypeScript 与生产构建通过。Edge 隔离验收 20261218-233619-7fffcd7，mouse、move、resize 三项全部通过，含提前派发 contextmenu 后长按拖动和删除。未验证用户实际浏览器扩展。

## 2026-12-19 · ZT-043 工作台视觉细化

- 基于 1b13cd1 调整侧栏、水墨插图底色、首页按钮、时间刻度与画布反馈。沿用主题变量。
- 隔离验收 20261219-172227-1b13cd1 生产构建成功，web-plan-timeline、web-canvas-layout、web-canvas-mouse 全部通过。已查看桌面空间时间线截图，未逐一目测移动端及所有主题。

## 2026-12-19 · ZT-044 工作台交互与布局

- 新增山景插图、计划进度和日期选择、空列表创建入口、时间线翻页、画布缩放按钮、日记纸面和窄屏导航。进度仅计算符合筛选的计划。
- 生产隔离验收 20261219-173624-1b13cd1 共 9 项通过，覆盖计划、时间线、画布、日记和导航。修正 SVG 固有尺寸并在截图时停用动画，20261219-173755-1b13cd1 首页及时间线复测 2 项通过。检查了桌面和 390px 首页截图，未在手机真机验收。

## 2026-12-19 · ZT-045 首页简化

- 删除首页山景与进度区及对应样式。隔离生产验收 20261219-174956-1b13cd1 的 web-plan-edit 通过，切换日期前后七日栏纵坐标一致，未检查用户设备逐帧抖动。

## 2026-12-19 · ZT-046 手机网页版与局域网预览

- 760px 以内切换移动布局，目录开关不写回桌面偏好。时间线及画布空白区域支持平移与双指缩放。HTTP 环境使用 getRandomValues 生成请求标识。
- 首轮发现日记按钮名称冲突、会话定位不正确及抽屉遮罩测试点被覆盖，已修正。20261219-193124-1b13cd1 生产隔离验收 8/8 通过，含 390×844 触屏与桌面回归。构建仍有 lint 警告。
- 自动审批拒绝经 LAN HTTP 暴露原体验库。改用 scripts/dev/mobile-preview.ps1 构建副本、独立空库与上传目录。局域网 5180，本机后端 8018，未改防火墙。360×800 Edge 模拟在局域网地址注册测试账号、创建并刷新读取成功。每次启动创建新预览库，避免录入敏感数据。未验证真机、无线客户端互访和 iOS 键盘。

## 2026-12-19 · ZT-047 Android 应用

- 新增 apps/android 原生 WebView 容器。预览包只对指定局域网地址放行明文，沿用 ZT-046 独立预览服务。正式版要求 HTTPS 地址，未配置生产环境和发布签名。
- Gradle 9.1.0 assembleDebug 成功，apksigner 验证 v2 签名通过。首轮流式安装未返回，改为完整推送安装，ADB 返回 Success。桌面入口冷启动 Status ok、2126ms，确认应用位于前台，服务器收到未登录会话检查。未代用户登录。真机文件上传、离线重连、登录后跨端读写待验。共享前端沿用 ZT-046 的 8 项通过结果。

## 2026-12-19 · ZT-048 调试版共用原账号服务

- 普通 ADB TCP 映射显示通配监听，已撤掉。改用 localabstract:zhitu_workspace_5173，调试包只绑定手机回环地址，电脑继续仅本机监听。正式包保持 HTTPS 直连。
- assembleDebug、ADB 覆盖安装和冷启动通过，手机 ss 显示回环监听，原后端收到会话检查。未代用户输入凭据，调试连接依赖 ADB。重连见 apps/android/README.md。

## 2026-12-19 · ZT-049 手机竖向曲线与日记首页

- 按负责人澄清撤销卡片方案。手机按容器高度映射时间，竖向曲线两侧显示记录，文字正向。日记首页复用已有列表、摘要和新建逻辑，编辑返回先保存，抽屉保留筛选功能。
- 20261219-202405-1b13cd1 隔离生产构建与 7 项用例通过，覆盖手机上下平移、捏合缩放、混合标记、日记新建与跳转，以及桌面时间线、计划和日记回归。检查了 390×844 截图。实际 5173 首页、日记均返回 200，ADB 映射在位，未直接操作用户真机界面。

## 2026-12-25 · ZT-050 网页工作台视觉细化

- 基于 ebc220a。首页空计划沿用时间线山水，日记增加插画与直接写作入口，画布增加点击创建提示。保留手机日记列表、竖向曲线和触控布局。
- npm 11 的 npm ci 提示锁文件缺少 @emnapi 依赖，使用 npm install --no-save 安装，未改锁文件。生产构建通过，已有 CSS 与 lint 警告。Chromium 下 web-plan-edit、web-plan-timeline、web-diary、web-canvas-layout、web-canvas-quick-create、web-mobile 共 6 项通过。手机采用 390×844 触控模拟，未验 Android 真机。

## 2026-12-25 · ZT-051 白灰紫工作台

- 在 design/zt049 上以 8a15c9e 保存青绿版，另建 codex/zt051-violet。默认主题与登录页统一使用纸飞机标记，桌面将每日、每周、每月、时间线移入顶部标签区。调整日期、任务、日记、空间目录与画布样式，保留浅苔绿和雾霭蓝。
- 生产构建通过，仍有已有 ESLint 警告。Chromium 运行 web-account、web-workspace、web-plan-edit、web-plan-timeline、web-diary、web-canvas-layout、web-canvas-quick-create、web-space-manage、web-mobile、web-conversations、web-memories，11 项通过。独立预览库登录验证通过，360、390、768、1024、1280 像素宽首页无横向溢出。手机为触控模拟，未验 Android 真机。

## 2026-12-26 · ZT-052 知识库

- 从 codex/zt051-violet 的 7c0ac3d 建立 codex/zt052-knowledge。实现多库分区、页面树、文档、自由画布、逻辑网络、搜索定位、引用与来源、子画布和 Markdown 导入导出。旧记忆未迁移或删除。升级服务前运行 `python -m alembic -c backend/alembic.ini upgrade head`，前端按锁文件安装依赖。
- 修正移动端缺少 randomUUID 时的初始化、解散子画布时的卸载顺序和连线端点重绘。生产构建通过，原有模块仍有 ESLint 警告。隔离验收 20261226-141357-7c0ac3d 共 12 项通过。验证导入两页一窗口一条关系、缺失 ID 报行号和禁用确认、双窗口缩放、公式图片与卡片尺寸恢复、拖动不改文章顺序、收拢解散后原始端点、跨页引用、成长笔记回写、历史记忆与手机触控。
- 后端知识库、V1 API、附件、记忆、成长空间、画布连线与布局、迁移一致性共 31 项通过。TypeScript、知识库 ESLint、改动文件 Ruff、V1 类型同步检查通过。使用 SQLite 和 Chromium，移动端为 390×844 触控模拟，未测试 PostgreSQL、Android 真机或大体量并发编辑。
- 验收入口为「知识库 → 导入」。粘贴第 05 节示例后确认，在子页的三视图之间切换。成长空间中保存文本节点后可从详情收录。旧记忆在页面目录底部。当前冲突时手动下载草稿，未提供自动合并。

## 2026-12-26 · ZT-053 统一画布和删除操作

- 保留文档和自由画布。自动显示模式在缩放低于 75% 时显示摘要和关系，低于 46% 时只显示标题。恢复原始比例后卡片位置和尺寸不变。调整逆向和纵向连线的端点。
- 补全节点、多选、引用、窗口、页面及子画布的删除确认和撤销。删除原件前列出受影响的入口和引用。移除最后一个窗口后，可从目录打开原件。
- 生产构建及 Chromium 隔离验收 20261226-150929-f356bd0 共 15 项通过，覆盖桌面与手机触控模拟。类型同步、TypeScript、知识库 ESLint 和相关后端 Ruff 通过。未验 Android 真机。按负责人最终要求只交付从 7c0ac3d 开始的 Git 增量包，未推送远程。

## 2026-12-26 · ZT-053 知识库节点中文输入修复

- 自由画布卡片节点的 React Flow 节点数据比知识库状态晚一帧，受控 textarea 在拼音组合期间被旧值回写，导致候选窗闪烁并只留下拼音。节点编辑器改为本地草稿，仅在未聚焦且未组合时同步外部值；斜杠菜单、选区操作和失焦拆标题行为保持不变。
- 使用 Chromium CDP 模拟组合输入，标题、文档正文和画布节点的中文提交均正常；新增回归用例 `canvas node keeps Chinese IME composition` 通过。类型检查、知识库 ESLint 通过，未改后端。真实 Windows 输入法仍由负责人在本地窗口验收。

## 2026-12-26 · ZT-054 公式与交互演示节点

- 导入 Markdown 支持 `$`/`$$`、`\(...\)`、`\[...\]` 和 equation、align 等 LaTeX 环境，公式在文档与自由画布中直接显示。新增公式节点（LaTeX 草稿、实时 KaTeX 预览、符号面板）和交互演示节点（HTML/CSS/JS 分栏、沙盒 iframe 实时运行），两类节点写入知识库，支持撤销与刷新恢复。
- 移除自由画布底部重复工具栏，缩放继续使用滚轮或手势，键盘 `0` 恢复 100%；页面删除保留在页面操作中。隔离环境知识库 6 项用例和手机触控用例通过；TypeScript、ESLint、相关后端测试与 Ruff 通过。
- 负责人反馈移除底部工具栏后找不到添加入口。自由画布改为单击空白处弹出添加菜单，提供文本、公式、交互演示、子页面、局部画布、引用知识、嵌入已有画布、图片和文件；双击空白处仍直接写文本。新增空白画布菜单用例通过。

## 2026-12-26 · ZT-055 画布文本节点标题与正文

- 自由画布双击空白改为创建小尺寸文本节点，先编辑标题（支持中文组合输入），按 Enter 进入正文并扩展到常用正文尺寸；新增可选 `title` 字段，旧节点继续使用原 `text`。单击添加菜单中的「文本节点」使用相同行为。
- 移除随缩放切换标题、摘要、全文和放大字号的逻辑，节点内容与尺寸不再随缩放变化；节点菜单移除「画布展示」设置。自由画布仍保留缩放、逻辑连线与键盘 `0` 恢复 100%。
- 隔离环境知识库 12 项浏览器用例与手机触控用例通过；TypeScript、ESLint、知识库后端测试与 Ruff 通过。

## 2026-12-26 · ZT-056 知识库画布节点边框

- 移除普通文本节点的透明样式及其判断，所有卡片统一使用灰紫色实线边框，选中时增加主题色外轮廓。
- 首轮隔离测试因未设置 V1_WEB_ORIGINS 导致注册受阻。配置独立测试来源后，桌面中文输入、标题正文与缩放、390×844 手机触控模拟共 3 项通过（40.1 秒）。未验证 Android 真机。

## 2026-12-26 · ZT-057 知识库体验优化清单

- 对比远程分支，以 codex/zt052-knowledge 的 a3d2b01 为基线。核对中文输入、公式、演示、添加菜单、标题正文、缩放和边框等改动。依据 ADR-024 记录当前缩放行为。
- 调用项目解析器复核信息论示例，得到 4 页、3 个窗口、20 条关系。演示导出 Markdown 再导入得到普通文本。两个观察独立记录，未将其认定为用户反馈的原因。本次仅改文档，未重新运行界面和真机测试。

## 2026-12-26 · ZT-058 首轮知识库体验反馈

- 远程知识库分支仍为 a3d2b01。将 UX-005 拆为七项可跟踪反馈，核对画布手势、菜单、标题正文尺寸、文档编辑、连线与分区操作。沿用既有编号，保留原设计依据。
- 仅维护清单和看板。未在浏览器中复现公式跳变及平移受阻，连线语义和顶部标签删除范围暂未定案，未变更 ADR 或产品行为。

## 2026-12-26 · ZT-059 画布与目录交互

- 基于 GitHub codex/zt052-knowledge 的 a3d2b01 和本地两次体验清单提交。按 ADR-025 调整框选、菜单、平移、文字自适应、阅读稳定性、右键连线、目录与标签删除。前后端配套更新，新增可选 autoSize 字段，数据库结构不变。
- 首轮发现标题转正文时，空白输入框会被占位文字撑高。改用短提示和单行高度。目录点击居中，普通视图切换保留可见卡片的位置。长按框选测试按实际卡片位置拖动。
- 最终生产构建与 Chromium 隔离验收 20261226-193325-3c5ee83 共 23 项通过。使用《信息论－离散与连续的信息度量》导入，检查 03 量化最后一条公式在单击和等待保存时保留同一元素与位置。另以 390×844 触控模拟核对顶部新建、删除、撤销与菜单开关。未验证 Windows 和 Android 真机，尚不能覆盖导致跳变的所有环境。
- 后端知识库、API、附件、记忆、成长空间、画布和迁移一致性 32 项通过。TypeScript、知识库 ESLint、相关 Ruff 与生成类型同步检查通过。按负责人要求交付 Git 增量包，未推送。

## 2026-12-26 · ZT-060 节点阅读、右键与目录

- 基于 ZT-059（2b6f095）继续修改，增补包从 GitHub 的 codex/zt052-knowledge（a3d2b01）起包含尚未推送的更新。
- 画布右键拖线期间及松开后短暂拦截原生菜单和辅助点击，保留输入区菜单。扩展或系统手势抢占时可用 Alt + 左键拖线。
- 双击有内容的节点打开渲染详情，可切换全屏，显式进入编辑。左侧目录支持分支和子页面折叠、全部收展、12–20 px 字号调整，刷新后恢复默认。
- 生产构建与 25 项浏览器测试通过（20261226-195050-2b6f095）。类型、静态检查和生成文件同步检查通过。用信息论示例复核文档与画布公式阅读、关闭回位，并在 390×844 触控模拟下复核全屏与目录。未在 Windows 或 Android 真机复核。

## 2026-12-26 · ZT-061 画布自动整理

- 以 ZT-060（e52c6b8）为基础。Markdown 导入按页计算布局，旧画布按需整理。多选时带上同组成员并避开未选择的节点。缩放和编辑不重新排列。
- 信息论示例「01 离散度量」导入形成四层，核对六张卡片重复整理、保存重载后坐标一致。实际多选两张卡片整理，其他四张坐标不变，撤销后恢复。类型检查、生成文件检查、ESLint 和 Ruff 通过。
- 生产构建及 28 项浏览器验收通过（20261226-195919-e52c6b8），含 390×844 手机触控模拟。未在 Windows 和 Android 真机复核。密集网络和循环边仍可能交叉。

## 2026-12-26 · ZT-062 文档与节点编辑

- 基于 ZT-061（569247f）。文档提供段落前后插入和 Markdown 段内标题、块公式附近的快捷插入。卡片补充铅笔、选中工具栏及 F2。详情页和全屏留在原地编辑，宽屏全屏并排预览。
- 前后端区分目录线名称与端点。新增可选 parentLabel，随现有 JSON 保存，更新时需同时重启前后端，无需迁移。文档按同级有向连线顺序阅读。自动整理调整同层相对次序和分支中心，独立区域按实测尺寸换行。
- 后端知识库 5 项测试、类型生成检查、TypeScript、ESLint、Ruff 通过。首轮发现文档主干多显示一条返回箭头，已按阅读次序过滤；水平线的自动测试改用曲线中点点击。
- 使用信息论「03 量化」在全屏编辑公式前的解释，核对预览、保存、重载。用「01 离散度量」核对末端分支同列、重复整理和重载坐标。未测试 Windows 或 Android 真机。循环图无法保证每条边顺向，密集图可能有交叉。
- 最终生产构建与 32 项浏览器验收通过（20261226-201927-569247f），包括 390×844 触控编辑、重命名与刷新、前后插入、全屏预览和分支对齐。

## 2026-12-27 · ZT-063 连线同步、空知识库和主干结构

- 以 ZT-062（fb25879）为基础处理 UX-025 至 UX-030。卡片与线端共用当帧坐标，四边和四角按起始尺寸、指针位移及画布倍率计算。删除最后一页可保留空库。
- 实线用于文章结构，虚线只表示关联，支持切换旧线。增加文档主干、局部关系筛选和分层整理。文档点击标题、正文、公式或表格可直接编辑。
- 在隔离生产构建中导入信息论样例，加入两条虚线并截图比较主干与全部关系。无法读取用户本机画布。旧版测试中未稳定复现截图里的持续脱线，新增逐帧测量覆盖拖动、组合移动和缩放尺寸。设备倍率 1.25、画布倍率约 1.20 时，十步拉伸最大误差小于 0.02 CSS 像素。
- 静态检查通过，后端知识库测试 6 项通过。首轮生产验收知识库测试通过，手机视口在进入知识库前的时间轴缩放断言失败。未修改时间轴。
- 生产验收 20261226-162156-fb25879（UTC）通过 34/35，知识库用例全部通过。193 帧中端点最大误差约 0.017 CSS 像素，未丢帧内端点。单测手机流程 20261226-102513-fb25879 仍在时间轴首个日期未变化处失败。未在真实 Windows 或 Android 设备验收，密集交叉关联仍可能相交。

## 2026-12-26 · ZT-064 文档原位书写与目录折叠

- 移除正文逐段操作栏和折叠入口。原位输入沿用原节点，公式等排版对象保留 Markdown 原文。双击公式可进入详情。目录仍可独立收展。普通换行与补充内容不拆分旧笔记的已有章节。
- 首轮发现 Chromium 多行粘贴会生成分行元素，已修复换行保存。批量注册触发测试环境限流后，仅隔离测试后端采用项目验收配置。开发服务器知识库和手机触控模拟 28 项通过。增加旧笔记保护后复测 5 项通过，含中文组合输入、行内公式与持久化。TypeScript 和相关 ESLint 检查通过。未验证 Android 真机与生产构建。

## 2026-12-27 · ZT-063 与 ZT-064 本地合并验证

- 将补丁 d099dba 与本地原位编辑 d5c8221 合并。云端任务沿用 ZT-063 和 ADR-029，本地原位书写改记 ZT-064 和 ADR-030。保留普通正文原位输入、公式渲染和目录独立收展。独立公式与演示节点支持单击编辑，虚线不生成正文关联行。
- 在隔离开发环境通过后端知识库 6 项、TypeScript 和 ESLint。首轮浏览器测试 30 项通过，另两项在重启本地预览后因测试服务路由缓存缺失中断。重建测试服务复核后知识库共 31 项通过，包含触控编辑及自动整理。
- 手机综合流程在进入知识库之前复现时间线缩放后的首个刻度仍为 12/23，与补丁记录一致。未改动时间线和该断言，未测 Android 真机。个人库已备份，本机服务已更新。

## 2026-12-27 · ZT-065 共享空间与区域视野

- 基于 ZT-063（d099dba），核对远端知识库 a3d2b01。旧页面和原有子画布保留，不强制迁移。区域字段随知识库 JSON 保存，前后端需同步更新。
- 完成区域创建、嵌套、标题拖动、留白、颜色、折叠、解散、目录定位和视野标签。聚焦支持局部整理、原文编辑与 Markdown 导出。全局整理将各区域视为独立占位。手动自由摆放仍可能重叠，可使用自动整理。
- 移除文档行选择框，保留 Ctrl / ⌘ 选择。滚轮围绕指针连续缩放，网格与标题随倍率调整，概览折叠区域并汇总关系。新增边缘吸附与连接预览，保留实线和虚线语义。
- 首轮用例漏计空白卡片，纠正后生产构建 20261227-010906-d099dba 知识库 31 项通过。后端知识库 7 项通过，生成类型同步、Ruff、ESLint、TypeScript 检查通过。另用信息论样例复核嵌套、拖动、视野历史与折叠。发现窄屏适应全部漏掉区域标题，改用实时容器尺寸及含区域的包围框。
- 最终生产构建 20261227-011143-d099dba 针对区域、缩放、触屏与端点复测 8 项通过。另用 390×844 模拟触控测试双层区域适应全部、点击聚焦。尚未在 Windows 或 Android 真机验证。

## 2026-12-27 · ZT-065 区域补丁本地集成

- 将 ZhiTu-UX-064.bundle（646cbc8）与本地 7a26e62 合并。原位书写沿用 ZT-064、ADR-030，补丁的共享画布区域改记 ZT-065、ADR-031。文档区域筛选保留正文完整显示，Ctrl 或 ⌘ 点击可多选。拆分标题和提取节点时继承所属区域。
- 个人数据库已备份并通过 SQLite 快速检查，前后端已更新。本机隔离开发环境 11 项浏览器用例通过，覆盖区域聚焦与重载、连线端点、缩放、多选、文档编辑、模拟触控。后端知识库 7 项、TypeScript 和 ESLint 通过。未运行全量生产验收、手机综合时间线流程或 Android 真机测试。

## ZT-066 · 基线与续做记录

- 起点 766a1e6，分支 codex/zt066-spaces，已包含 646cbc8。保留工作区已有的空间字段、后端校验和测试五个文件。已验证个人库备份。先以 web-knowledge.spec.ts 的 ZT066 用例实现 planSpace，再接入交互并运行隔离验收。本地提交，不推送。

- 2026-12-27 已实现空间预览、融合、复制、已有目标、窗口静态预览与双向转换、跨空间汇总和定位、文档筛选与局部导出。服务端校验与前端契约已同步。首轮浏览器检查发现回环在筛选后重排，改为先计算完整顺序再投影。修正示例虚线标记与缩小时预览消失的问题。
- 隔离生产构建 20261227-021116-766a1e6 的 web-knowledge 37 项通过。后端知识库 8 项、类型生成检查、Ruff、TypeScript 及 ESLint 通过。随后完善完整选区的子层级映射，新增两项测试。最新代码在 5196/8096 隔离开发环境复验 ZT066、区域和子画布共 9 项通过，含副本编辑后刷新、删除及撤销。最终 TypeScript 和 ESLint 通过。截图保存在 logs/region.png、logs/canvas.png、logs/document.png。
- 本地体验使用 http://127.0.0.1:5173/workspace/memory 。先建测试页，选中正文或画布卡片，试用创建区域、转为独立画布、外部关联、返回原视野与展开。多入口须先移除其他入口。390×844 仅为模拟触控，Android 真机、超大库性能及实际多端同时修改待验。100 节点测试检查尺寸和邻居坐标。回退代码可对 ZT-066 的本地提交执行 git revert。先导出最新知识库，旧版不识别新增字段，勿直接覆盖个人数据。状态 REVIEW，未推送。

## 2026-12-27 · ZT-067 直线与手动控制节点显示

- 从 GitHub codex/zt066-spaces 的 25648b8 开发。移除缩放触发的标题和区域自动折叠。视野工具栏手动切换，按本机页面及区域记忆。切换保持中心，全文恢复原尺寸。手动折叠和窗口预览保留。
- 正式线与吸附预览均为直线，多分支调整出线顺序与层间距。普通连线名仅悬停显示。原有布局不强制重排。密集图中完全遮挡的直线仍可能经过卡片下方。
- 初次检查发现按钮挡住区域标题，移到左下角后重跑。生产构建 20261227-115041-25648b8 知识库 40 项全部通过，含手动切换、刷新、直线分支、区域和触控回归。类型同步、Ruff、ESLint、TypeScript 通过。额外导入信息论一对七样例，截图并验证拖动后切回全文中心偏差小于 1 CSS 像素。未在 Windows 真机验证。

## 2026-12-27 · ZT-068 局部显示与分支整理

- 接续 22de6bf。左下角支持当前选择或全部普通节点切换标题与全文，记忆混合偏好。右上角支持向右与向下整理。树形分支分配连续空间，多上游保留汇合布局，虚线不参与分层。
- 生产构建 20261227-120129-22de6bf 知识库 42 项全部通过，含单选刷新、框选、向右汇合、不均衡树及虚线、区域和触控。类型同步、Ruff、ESLint、TypeScript 通过。另用 12 节点信道示例实测向右展开和两节点全文。未使用用户本地原图数据，未在 Windows 真机验证。

## 2026-12-27 · ZT-067、ZT-068 补充包本地集成

- Windows 本地从 25648b8 接入 ZhiTu-UX-068.bundle 的 22de6bf 和 33bbc13，沿用 codex/zt068-layout 分支。个人版前端已重新编译，5173 知识库页面和 8000 后端接口均返回 200。未变更个人数据库。
- 隔离开发环境选跑 15 项，首轮 10 项通过、5 项超时。单进程复测这 5 项全部通过。覆盖手动详略与刷新、框选、直线端点、向右整理、分支和汇合、撤销、区域及模拟触控。TypeScript 和 ESLint 通过。未在本地重跑全量生产测试，Android 真机待验收。

## 2026-12-27 · ZT-069 直接编辑与画布操作

- 基线 1016b7d，分支 codex/zt069-editing。已先将五项反馈记录为 UX-042 至 UX-046。保留用户数据库与原 5173 体验端口，浏览器测试使用独立数据库 8096 和前端 5196。
- 已实现卡片文字落点、可直接编辑的文本详情、公式原位排版、标题样式和退格、分支拖动、连线选择与反转。初测 10 项中 8 项通过，失败的是桌面和触控下多行粘贴的公式显示。已调整对多行 DOM 的识别。复验命令使用 Playwright web-knowledge.spec.ts，覆盖 ZT069、direct document、touch editing 等。
- 末行公式后增加光标停靠点，避免触控替换正文时保留旧公式。最终 19 项专项测试通过，输出 logs/zt069-accepted.txt。TypeScript、ESLint 通过。原体验端口页面和脚本、后端接口均返回 200，脚本已包含分支拖动与原位编辑。未运行全量生产验收或 Android 真机测试。待负责人验收，未推送。

## 2026-12-29 · ZT-070 文档目录与顶部导航

- 基线 fb138bc。文档目录始终展开，画布目录保留收起状态。移除顶部返回原视野以及临时视野历史，保留标签、上一级与区域导航。UX-049 待讨论。
- 4 项隔离浏览器测试通过，覆盖目录切换、节点详情、连线、跨空间导航和模拟触控编辑。TypeScript、ESLint 通过。已核对 5173 页面和脚本，8000 接口正常。未做真机和全量回归。

## 2026-12-29 · ZT-071 文档直接构建节点树

- 基线 fb138bc，沿用工作区 ZT-070。按 C、A、B 实现行首井号加空格建标题、标题末回车建同级、取消标题合并至前一节点并提升子级。无可合并对象时原位保留正文。父子、阅读顺序和虚线关联各自独立。
- 验收时在文档输入两级标题，切到画布核对父子关系，再返回文档删除节点并按 Ctrl+Z 恢复。隔离环境 11 项定向测试通过（logs/zt071-final.txt），含附件、引用、撤销和模拟触控。TypeScript、ESLint 通过。已核对 5173 页面与脚本和 8000 接口。未做全量回归和安卓真机测试，未推送。

## 2026-12-29 · ZT-072 连线排序与文档精简

- 按 ADR-037，同页跨分支递进线在两条路径分叉处调整分支顺序，保留父子归属。祖先与后代之间不倒置，逻辑关联不排序。文档去掉顶部选中栏及行侧三点，保留删除和 Ctrl 主动选择后的底部批量操作。
- 画布从乙节连向甲节，切回文档并刷新，核对乙章、乙节、甲章、甲节的目录和正文顺序。隔离环境 8 项测试通过，含模拟触控（logs/zt072-report.txt）。TypeScript 和 ESLint 通过。个人版 5173、8000 恢复并返回 200。未测安卓真机和全量回归。

## 2026-12-29 · ZT-073 目录即时跟随与结构校正

- 目录跟随正在编辑的节点和新增、改父级、递进变化的目标，按需展开目标路径。按父级索引遍历目录与文档，避免为每个节点重复扫描全页。
- 本机个人库先检查版本，发现并发变更后停止首轮写入。重读最新版本并在事务内校验和备份，按授权修正 3 处标题标记和 4 处父级，复核内容及连线无变化。个人备份仅在本地，不纳入 Git。
- 隔离环境 8 项定向测试通过（logs/zt073-report.txt），覆盖 36 个标题的长文档即时输入与定位、折叠后跨章节连线、模拟触控等。TypeScript、ESLint 通过。5173、8000 均返回 200。未覆盖安卓真机或全量回归。

## 2026-12-29 · ZT-074 文档与画布交互演示

- 完整 HTML 脚本页面及显式标注的演示在导入时转换为可运行卡片，预览提示演示数量。复用现有演示编辑器，支持全屏、隔离执行、导出再导入。普通代码片段不转换。
- 两个实际实验先用本地副本在文档及画布操作验证，备份个人库后在事务内拆出 2 张子卡。复核 HTML 与原稿一致，原有连线保持。个人数据及副本不纳入 Git。
- 两轮各 5 项通过（logs/zt074-report.txt、logs/zt074-final.txt），含实际实验临时用例、模拟手机触控、独立卡、刷新与导出回读。移除依赖本地个人素材的临时用例，保留通用测试。TypeScript、ESLint 通过。个人端口 5173 和 8000 返回 200。未覆盖安卓真机、全屏切换及全量回归。

## 2026-12-29 · ZT-075 文档目录收纳与顶部标签换位

- 恢复文档目录分支与整体收纳，使用加减号。按页面和视角分别保存会话内折叠状态。顶部画布和区域各自在同类标签间支持鼠标拖放、触控手柄、Alt 加方向键换位。
- 隔离库 8 项通过（logs/zt075-final.txt），含目录与正文独立、跨章连线、跨标签换位、刷新、撤销、模拟手机触控和既有区域导航。TypeScript 与 ESLint 通过，5173 和 8000 返回 200。未做安卓真机、区域标签互换专项和全量回归。未改个人库或推送。

## 2027-01-01 · ZT-076 画布节点颜色

- 基线 891b7ef。知识库、成长空间共用六色色板与默认选项。卡片使用浅底、左侧色条和边框。验收时右键两张卡片分别选红色和蓝色，刷新检查，再选默认清除。手机从节点设置或更多操作选色。
- 后端知识库、成长空间、布局及边测试共 22 项通过。生产构建及隔离浏览器 8 项通过（apps/web/artifacts/runs/20270101-164344-891b7ef/summary.txt），覆盖两套画布选色、刷新、恢复默认、知识库撤销和仅标题、原有连线及模拟手机触控。旧测试固定落点碰到第二张卡，按实际边界改为拖至空白。测试服务收尾等待，单独停止临时前端后报告正常生成。类型生成检查、TypeScript、Ruff 通过，ESLint 无错误，成长空间保留 5 条既有警告。未做安卓真机、PostgreSQL 和全量回归。
- 经授权在本机备份至 data/zhitu_personal.before-zt076-20270101-164353.db，再执行 e55f66778899 到 f660778899aa 的单步升级。完整性检查通过，51 张表的原有列数据与备份一致。重启个人版后端，核对 8000 就绪、5173 代理接口及两份页面脚本。个人数据及备份不纳入 Git，未推送。

## 2027-01-01 · ZT-077 节点操作和局部文字强调

- 从 GitHub codex/zt076-node-colors 的 99af8e8 开发。知识库画布取消单击字进入编辑，扩大边缘拖动范围，双击文字按落点编辑。文档保持单击编辑。成长空间普通正文改为整卡拖动，保留链接和详情操作。两套正文共用选词工具和渲染规则，不需要数据库迁移。
- 首轮隔离验收 20270101-165941-99af8e8 通过 59/63。修复 plaintext-only 不触发 React 选区事件，恢复 Ctrl 拖动从按下处计算位移。按截图将原位工具移到卡片下方，目录隐藏强调符号。框选测试按当前两卡位置取值，原文引用测试从画布进入节点设置、从文档删除。
- 第二轮 20270101-170318-99af8e8 通过 18/19，含新增单击、拖动、右键、文字强调、持久化和模拟手机选区测试。剩余一个引用测试仍按旧入口删除，更新该步骤后单独复测。类型同步、Ruff、TypeScript 通过，ESLint 无错误，成长空间保留原有 5 条警告。未做 Windows 或 Android 真机验证。正文限单行选词，标题字段不支持局部格式，Markdown 原位编辑保留源码。
- 最终专项复测 20270101-170530-99af8e8 通过 6/6，覆盖引用、子画布及 ZT-077 新增流程。首轮失败项均已复测通过，未重跑全量。

## 2027-01-01 · ZT-078 画布可视编辑

- 基线为 ZT-077 的 95ef98d。画布直接编辑标题和正文，支持跨行加粗、颜色及清除。文字标记和公式原文以 Markdown 保存，目录保留可读标题。成长空间同步使用可视标题与正文。引入 MathLive 0.112.1，在 apps/web 执行 npm ci 后重启前端，数据库无需变更。
- 首次构建发现 MathLive 无服务端入口，改为浏览器按需加载。首轮浏览器测试发现菜单初始化早于挂载、标题边缘误开详情及空正文高度异常，修正后用生产构建 20270101-171346-95ef98d 复测，25 项全部通过。包含可视公式、跨行和标题强调、刷新、触控、中文输入、文档结构、成长空间和共享引用。另用浏览器实际改写公式并核对渲染内容。
- 类型同步、Ruff、TypeScript 通过，ESLint 无错误，成长空间保留 5 条既有警告。未做 Windows 和 Android 真机验证、全量回归或用户个人数据迁移。

## 2027-01-01 · ZT-077、ZT-078 Windows 本机更新

- 校验下载的 ZhiTu-UX-078.bundle，基线与 99af8e8 一致。切换到包内 codex/zt078-visual 分支，保留 95ef98d、782bb96 两个提交。按锁文件校验并安装 MathLive 0.112.1，5173 自动重启，知识库、成长空间和公式脚本均能加载，8000 就绪。未变更个人库或推送。
- 隔离生产构建首轮 26/27 通过（apps/web/artifacts/runs/20270101-172139-782bb96/summary.txt）。复现行内公式双击被正文接收，改用独立的行内块点击区域。沿用原测试复测 8/8 通过（apps/web/artifacts/runs/20270101-173025-782bb96/summary.txt），含行内公式改写与刷新、独立公式、标题与多行强调、中文输入、模拟手机触控和成长空间。首轮另覆盖原有右键选色、连线和共享引用。TypeScript 通过，变更文件 ESLint 无错误，保留 5 条原有警告。未做 Android 真机或全量回归。

## 2027-01-01 · ZT-079 画布缩放、文档加粗与网页图标

- 基线 4524285。知识库将倍率及网格的视口订阅从整张画布分离，合并滚轮动画期间的视野保存。成长空间按帧合并滚轮输入。文档 Ctrl+B 即时读取选区，也支持先开启粗体再输入。网页及主屏幕复用紫色纸飞机图形。
- 隔离生产构建首轮 11 项通过，增加小幅连续滚动、空格、成长空间及模拟手机操作后 13 项通过（apps/web/artifacts/runs/20270101-192508-4524285/summary.txt）。100 节点连续五次滚动只在结束后更新一次库快照，刷新恢复 44% 倍率。确认本机两处页面、SVG 和 Apple 图标均正常响应。成长空间仍有 5 条既有 lint 警告。未测个人大库帧率、安卓真机或全量回归。未改个人库，未推送。
