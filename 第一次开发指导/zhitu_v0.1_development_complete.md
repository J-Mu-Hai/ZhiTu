# 知途 V0.1 — 第一次开发

## 阶段目标

第一个阶段我们要找到开发的感觉，真正完成一个没有 AI 驱动，但是可以由人去驱动的数据载体。用户能够独立完成记录、组织资料、制定计划、执行与维护个人信息的操作，数据真实持久化并在不同视图间同步。V0.1 不接入大语言模型，不实现自动记忆或自动规划，不伪造 AI 回复。

## 1. 功能范围

### 用户系统
负责用户身份管理、个人设置及个人数据的安全隔离。
- 用户注册、登录与退出。
- 个人基础信息管理。
- 个人设置管理。
- 不同用户之间的数据访问隔离。

### 日记系统
以时间为主要组织方式，承载用户的经历、思想、感受和反思。
- 支持 Markdown 文档编辑。
- 支持多级标题、列表、图片等基础文档元素。
- 支持日记的创建、保存、修改与删除。
- 支持按照日期查看历史日记。
- 支持关键词检索与标签分类。

### 成长空间
以具体事情为中心，组织相关知识、资料、思考与计划。
- 支持成长空间的创建、编辑、删除与归档。
- 支持无限画布的平移与缩放。
- 支持文本、图片、文件等多种节点。
- 支持节点移动、缩放、删除与连线。
- 支持框选多个节点并创建递归子空间。
- 支持子空间的进入、退出与层级导航。
- 根据空间层级与节点信息自动生成目录。
- 支持通过目录定位画布中的对应内容。
- 支持查看当前成长空间关联的计划与时间线。

### 计划系统
统一管理不同时间跨度、不同内容粒度的计划事项。
- 支持计划的创建、编辑与删除。
- 支持通过父子关系递归组织计划。
- 支持设置计划的时间范围、优先级、预期成果等属性。
- 支持计划执行状态管理。
- 支持计划之间的前置依赖与普通关联。
- 支持通过逻辑关系图展示计划之间的依赖。
- 支持独立计划及关联成长空间的计划。
- 支持长期、月、周、日等不同时间范围的计划列表。

### 时间线
从时间维度呈现用户的长期目标、阶段安排和具体计划。
- 支持长期、月、周、日等时间尺度的切换。
- 支持不同层级计划的展开与折叠。
- 支持全局时间线与指定成长空间的时间线。
- 支持展示计划的时间范围与执行状态。
- 与计划系统共享同一数据源，保持信息同步。

时间线属于计划系统的信息呈现方式，不建立独立的计划数据实体。

### 对话系统
为后续智能体功能接入建立基础结构。
- 预留统一的对话页面与交互入口。
- 建立会话与消息的数据实体。
- 预留历史会话管理能力。
- 预留对话与成长空间的关联能力。

V0.1 暂不接入大语言模型，不实现实际的 AI 对话功能。

### 个人记忆
为后续 AI 理解用户建立可管理的长期记忆基础设施。
- 支持手动创建、查看、编辑与删除记忆。
- 支持记忆分类。
- 支持记录记忆的信息性质、重要程度与有效状态。
- 支持记忆与原始信息来源的关联。

V0.1 暂不实现 AI 自动提炼、更新、检索及使用记忆的能力。

## 2. 前端设计

> 来源说明：以下是根据本阶段功能范围及 API 契约中已记录的页面要求整理的交互摘要，不是原始前端设计文件。原始页面实例未随本次上传；本次飞书导出件主要为数据库设计，具体视觉布局、尺寸、组件及样式需要以原型为准。

| 页面 | 核心交互 |
|---|---|
| 注册/登录、个人设置 | 身份认证、个人资料、时区、默认首页视图、导航收缩设置 |
| 首页 | 日、周、月及总体时间线切换；计划递归展开、编辑、状态更新 |
| 日记 | 日期/标签导航、关键词搜索、Markdown 编辑、自动目录定位、图片插入 |
| 成长空间列表 | 创建主题空间、进入主题、编辑、归档、删除 |
| 成长空间内部 | 画布、计划、时间线视图；画布平移缩放、节点编辑连线、框选成组、递归进入子空间及层级返回；自动目录定位 |
| 计划 | 递归计划列表、独立与主题计划、时间范围、状态、依赖关系图 |
| 对话 | 全局及空间会话、历史会话、用户消息保存；明确提示 AI 尚未接入 |
| 个人记忆 | 分类筛选、手工编辑、有效状态、来源关联与定位 |

交互约束：一级与二级导航独立收缩；主题空间先创建主题再进入无限画布；所有计划视图共享同一计划 ID 与状态；目录和时间线由真实数据派生；自动保存冲突时保留用户未保存内容；禁止仅以 Mock 或局部状态冒充持久化功能。具体页面结构与原型文件待核对。

## 3. 数据库设计

来源：《关于AI时代下，个体开发的思考.docx》（飞书原始导出，20页）。以下将可见表格转写为文本，保留原始字段命名；截图截断的字段不冒充原始完整表格，API 补充项另列。V0.1 功能范围优先于原文未来构想。

### 3.1 原始数据字典（可见字段）

#### diaries (第2页)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 日记唯一标识 |
| user_id | UUID | 所属用户 |
| title | TEXT | 日记标题 |
| content | TEXT | 完整 Markdown 原文 |
| diary_date | DATE | 日记所属日期 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 修改时间 |
| ai_access | BOOLEAN | 是否允许 AI 使用 |

#### workspaces (第5页)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 成长空间 ID |
| user_id | UUID | 所属用户 |
| name | TEXT | 空间名称 |
| description | TEXT | 空间描述 |
| status | VARCHAR | 活跃、暂停、归档 |
| settings | JSONB | 空间个性化配置 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 修改时间 |

#### canvases (第5页)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 画布 ID |
| workspace_id | UUID | 所属成长空间 |
| parent_node_id | UUID / NULL | 进入该画布的父节点 |
| settings | JSONB | 背景、网格等配置 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 修改时间 |

#### nodes (第6页，截图下部截断)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 节点 ID |
| canvas_id | UUID | 节点所在画布 |
| type | VARCHAR | 节点类型 |
| title | TEXT | 节点显示名称 |
| content_id | UUID / NULL | 引用的内容 |
| x | DOUBLE PRECISION | 横坐标 |
| y | DOUBLE PRECISION | 纵坐标 |
| width | DOUBLE PRECISION | 节点宽度 |
| properties | JSONB | 正文明确用于节点特有展示配置 |

#### contents (第9页，截图下部可能截断)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 内容 ID |
| user_id | UUID | 所属用户 |
| type | VARCHAR | 内容类型 |
| title | TEXT | 内容标题 |
| markdown_text | TEXT / NULL | Markdown 正文 |
| asset_id | UUID / NULL | 文件资源引用 |
| metadata | JSONB | 类型特有的内容属性 |
| version | INTEGER | 内容版本 |
| created_at | TIMESTAMPTZ | 创建时间 |

#### assets (第10页)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 文件 ID |
| user_id | UUID | 文件所有者 |
| filename | TEXT | 原始文件名称 |
| mime_type | TEXT | 文件类型 |
| size_bytes | BIGINT | 文件大小 |
| storage_key | TEXT | 文件存储位置标识 |
| checksum | TEXT | 文件校验值 |
| created_at | TIMESTAMPTZ | 上传时间 |

#### edges (第11页)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 连线 ID |
| source_node_id | UUID | 起点节点 |
| target_node_id | UUID | 终点节点 |
| relation_type | VARCHAR | 关系类型 |
| label | TEXT | 连线文字 |
| directed | BOOLEAN | 是否具有方向 |
| properties | JSONB | 线条、颜色等配置 |

#### plans (第13页，截图截断)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 计划唯一标识 |
| user_id | UUID | 所属用户 |
| workspace_id | UUID，可空 | 所属成长空间 |
| parent_plan_id | UUID，可空 | 上级计划 ID |
| title | TEXT | 计划名称 |
| description | TEXT | 详细描述，支持 Markdown |
| start_date | DATE，可空 | 预计开始日期 |
| end_date | DATE，可空 | 预计结束日期 |
| deadline | TIMESTAMPTZ | 截止时间（正文确认语义） |

#### plan_relations (第15页)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | UUID | 关系唯一标识 |
| source_plan_id | UUID | 起点计划 ID |
| target_plan_id | UUID | 终点计划 ID |
| relation_type | VARCHAR | 关系类型 |
| description | TEXT，可空 | 关系说明 |
| created_at | TIMESTAMPTZ | 创建时间 |

#### memories (第19页，截图截断且未列类型)

| 字段 | 类型 | 含义 |
|---|---|---|
| id | 未展示 | 记忆唯一标识 |
| user_id | 未展示 | 所属用户 |
| category | 未展示 | 记忆类别 |
| title | 未展示 | 记忆标题 |
| content | 未展示 | 记忆正文 |
| epistemic_type | 未展示 | 客观事实、用户自述或 AI 推断 |
| importance | 未展示 | 重要程度 |
| confidence | 可空，类型未展示 | 推断置信程度 |

### 3.2 原始设计的业务规则与 API 差异（开发前核对）

| 项目 | 原始设计 | API 草案 / 处理要求 |
|---|---|---|
| 计划状态 | draft、pending、active、paused、completed、cancelled | API 为 pending、in_progress、completed、cancelled；不得静默丢弃 draft/paused，负责人确认映射与范围 |
| 前置依赖方向 | dependency：source 为前置，target 为后续 | depends_on：source 为后续，target 为前置；必须明确反向映射，不能直接复制端点 |
| 节点类型 | markdown、image、file、subcanvas、conversation、task；chart/code 为未来 | text、image、file、subspace、conversation_ref、plan_ref；明确映射，未来类型不纳入本期 |
| 空间状态 | 活跃、暂停、归档 | API active/archived；暂停是否保留待确认 |
| 内容字段 | type、markdown_text、title、metadata、version | API kind、markdown、revision 等；物理字段与 DTO 可映射，不直接改列 |
| 画布及空间配置 | settings JSONB | API 未完整暴露 settings；保留原设计，是否开放编辑待确认 |
| 连线 | relation_type 与 directed 分离，允许自定义标签 | API related/directed；映射前确认，不丢失方向及属性 |
| 资产 | filename、storage_key、checksum | API file_name、download_url；私有路径不得外泄 |
| 共享内容 | 创建引用与创建副本为不同操作，可跨成长空间共享同用户内容 | API 支持 content_id 或新 content；副本交互与权限需验证 |
| 依赖强度 | 前置完成后后续才能开始；无环 | API 还限制完成、前置恢复等；额外限制待确认 |

### 3.3 原始设计正文（保留相关段落）

以下是原始导出中与 V0.1 数据载体有关的正文；嵌入电子表格可见字段已转写在 3.1，原始未来研究内容不作为实现要求。

画布和时间线

1、画布可以加入常见文件、图片

2、画布是无限的，可以自由框选创建新的子空间进行递归

3、时间线也是一种信息的呈现模式。

Workspace

一件事情的整体工作环境

Canvas

一张可以自由平移、缩放的无限画布

Node

画布上的一个可操作对象

Content

节点背后实际承载的信息

成长空间表：workspaces

这一张表非常简单。它描述用户正在进行的一件事情。

画布表：canvases

这是实现递归结构的关键数据表之一。

节点表：nodes

这应该是整个无限画布系统最核心的数据表。

通用节点结构

无论是图片、文本、文件，还是子空间，都具有一部分共同属性。

多态节点设计

markdown

Markdown 文本内容

image

图片资源

file

普通文件资源

subcanvas

另一张无限画布

conversation

对话会话

task

正式任务对象

chart

未来的图表内容

code

未来的代码节点

所有这些节点共享同一张 nodes 表。

未来我们增加一个视频节点，或者一个可以运行 Python 的代码节点，不需要重新设计画布的基础数据结构。

只需要增加相应的节点类型、内容结构以及前端渲染组件。

这就是这种抽象带来的扩展性。

其中 properties 使用 JSONB 保存不同节点特有的展示配置，但正式任务 ID、对话 ID 等重要业务引用，后续应采用明确的外键字段或关联表，而不是全部塞入 JSONB。

递归节点究竟如何实现？

我觉得这个地方值得单独分析一下，因为它是你整个设计中最有意思的部分。

假设我们在人工智能学习空间中创建了三个节点。

根画布子画布第三层

人工智能学习 / C001

当前画布的数据库记录

返回上一级进入子画布

整个递归关系实际上只依靠两个字段：

nodes.canvas_id：说明一个节点属于哪张画布。

canvases.parent_node_id：说明一张子画布通过哪个节点进入。

你会发现，我们在数据库中根本不需要专门建立一个子空间表。

子画布和根画布使用的是同一张表，子画布中的节点和根画布中的节点也使用的是同一张表。

不过，我们必须禁止循环嵌套。例如，不能把一张画布移动到它自己的后代画布中，否则目录遍历就会出现循环。这需要在移动节点时进行校验。

七、框选多个节点创建子空间，数据库发生了什么？

这个功能正好可以帮助我们检验前面的数据库设计是否合理。

创建前创建后

后端实际上只需要完成五项操作：

在原画布中创建一个 subcanvas 类型的节点 N020。

创建一张新的画布 C020。

将新画布的 parent_node_id 设置为 N020。

将被选中节点的 canvas_id 全部修改为 C020。

重新计算这些节点在新画布中的相对坐标，并更新目录顺序。

这些数据库操作应该放在同一个事务中，要么全部成功，要么全部失败。

原来的文本内容、图片文件、节点 ID 都不需要改变。

因此，我们甚至可以提供一个反向操作——解散子空间，将其中的所有节点重新放回上一级画布。

八、内容表：contents

前面讨论的 Node 只是内容在画布上的呈现形式，现在我们讨论内容本身。

例如：

这里采用的设计原则是内容与呈现分离。

画布 A · N001

智能体学习笔记

坐标：(120, 240)

尺寸：320 × 200

画布 B · N032

智能体学习笔记

坐标：(500, 100)

尺寸：600 × 400

共享内容 · T001

同一篇 Markdown 文档

两个节点引用同一份实际内容。

用户可以将同一篇笔记放入两个不同的成长空间，并赋予它不同的位置和展示尺寸。

但是用户修改其中一份笔记时，另一份也会同步更新，因为它们实际上引用的是同一个内容对象。

当然，我们也应该提供两种不同的操作：

删除一个引用节点也不应该直接删除原始内容，因为其他空间可能仍然在使用它。

这个设计未来对于日记引用、知识复用、任务引用都有价值。

九、文件资源表：assets

对于用户上传的图片、PDF、Word 等文件，我不建议将大量文件二进制数据直接存入关系型数据库。

数据库负责保存文件信息，文件存储系统负责保存实际文件。

PostgreSQL

保存文件元数据

文件 ID：A001

名称：Agent.pdf

大小：2.4 MB

位置：files/A001.pdf

文件存储

Agent.pdf

实际文件内容

第一版可以使用服务器上的本地文件系统，并通过统一的文件服务进行上传、下载和权限检查。

未来用户数量增加后，可以迁移至对象存储。只要提前抽象好文件存储接口，就不需要改变画布和节点的设计。

十、节点关系表：edges

无限画布不能只有节点，还应该具有节点之间的关系。

否则它只是一个自由摆放文件的白板，而无法真正承载复杂的思考。

每一根连线在数据库中都是一条独立的记录。

关系类型可以包括包含、依赖、引用、解释、因果、相关、自定义等。

第一版甚至只需要普通连线和自定义标签即可。

我建议允许同一成长空间内不同画布的节点建立关联。这样，当用户把几个节点移动到子画布时，它们原有的逻辑关系不会丢失。至于跨画布连线如何展示，可以后续通过子空间入口或关联面板解决。

这里存在一个非常重要的结构区别：

递归树结构

负责内容归属、目录和空间嵌套。

关系图结构

负责知识关联、思考逻辑与内容连接。

树结构可以让信息保持有序，而图结构可以让信息之间形成自由的联系。

知途的成长空间可以同时具备树和图两种信息组织能力，而且两者都可以通过关系型数据库实现。

计划管理与时间线系统——数据库初步设计

1. 核心设计思想

系统采用 PostgreSQL 关系型数据库，通过统一的计划实体承载不同时间跨度、不同内容粒度的计划事项。

不单独区分长期计划、阶段计划、月计划、周计划及具体任务，而是将它们统一抽象为 Plan（计划事项）。

一个计划可以独立存在，也可以递归分解为多个子计划。

计划系统需要支持三个维度的信息组织：

层级关系： 描述一件事情由哪些子事项组成。

时间关系： 描述各项计划的执行时间跨度。

逻辑关系： 描述不同计划之间的依赖、支持及其他关联。

计划列表、时间线和逻辑关系图均基于同一套底层数据生成，不重复存储业务信息。

2. 计划表（plans）

用于存储所有计划事项，通过父计划 ID 实现递归组织。

2.1 递归组织机制

通过 parent_plan_id 引用 plans 表中的其他记录，实现任意层级的计划组织。

例如：

掌握人工智能工程开发能力

软件工程基础

后端开发学习

前端开发学习

智能体开发

工具调用实验

长期记忆实验

所有计划均使用相同的数据结构，不限制固定的分解层级。

独立的短期任务可以不关联上级计划，也可以不属于任何成长空间。

系统应禁止计划之间出现循环归属关系。

2.2 时间属性

需要区分三个不同的时间概念：

计划时间跨度： 预计开始日期至预计结束日期。

实际预计投入： 完成计划预计需要花费的时间。

硬性截止时间： 必须完成计划的最后期限。

例如，一项计划可以在一周内完成，预计实际投入四小时，截止时间为周日晚上。

尚未确定执行时间的计划进入待安排计划池。

2.3 计划状态

初步支持以下状态：

draft：草稿

pending：待执行

active：进行中

paused：已暂停

completed：已完成

cancelled：已取消

逾期状态根据计划时间和当前完成状态动态判断，不作为独立的执行状态。

3. 计划关系表（plan_relations）

除递归归属关系之外，计划之间还可能存在复杂的逻辑关系，因此建立独立的关联表。

3.1 关系类型

第一版建议优先支持前置依赖和普通关联，其余关系类型保留扩展能力。

3.2 关系示例

以知途项目开发为例：

计划之间可以建立多对多的逻辑关系。

层级归属关系和逻辑依赖关系相互独立，不同层级、不同成长空间中的计划也可以建立关联，但必须满足用户的数据访问权限。

前置依赖关系应禁止循环，避免出现无法满足的执行条件。

4. 计划的信息呈现方式

基于 plans 和 plan_relations 两张核心数据表，系统提供三种主要视图。

4.1 分层计划列表

根据计划的父子关系、时间范围及执行状态组织信息。

支持：

长期计划

阶段计划

月计划

周计划

每日计划

待安排计划

月、周、日计划首先作为不同时间范围的展示视图，而不是独立的数据实体。

每日计划不强制生成，用户可以自行决定当天执行哪些事项，也可以接受 AI 推荐。

4.2 分层时间线

根据计划的开始日期、结束日期及父子关系生成时间线。

支持不同时间尺度的切换，以及不同层级计划的展开与折叠。

用户可以查看全部成长空间的整体时间安排，也可以查看某个特定成长空间的计划。

时间线本身不需要独立的数据表。

4.3 计划逻辑关系图

以计划为节点，以计划之间的逻辑关系为连线，生成计划关系图。

用于展示：

计划之间的前置依赖。

可以并行推进的计划。

尚未满足前置条件的计划。

不同计划之间的支持与关联。

某项计划延期可能影响的后续计划。

计划列表、时间线和逻辑关系图共享同一套数据，任何视图中的修改都应反映到其他视图中。

5. 与成长空间系统的关联

通过 workspace_id 将计划与成长空间建立关联。

成长空间负责承载围绕某件事情形成的知识、资料、思考和对话。

计划系统负责承载围绕该事情形成的时间安排、执行事项与逻辑依赖。

无限画布中的计划节点可以引用 plans 表中的实际计划，而不需要复制计划数据。

6. 扩展性设计原则

使用递归结构支持不同粒度的计划分解。

使用独立关系表支持复杂的计划逻辑关系。

使用统一数据源支持多种信息呈现方式。

不将时间线、月计划、周计划分别建立为独立数据系统。

保持计划系统与成长空间系统相对独立，通过 ID 建立关联。

能够通过传统程序确定的状态、时间和依赖关系，由传统程序负责处理。

7. 暂未确定的设计内容

以下内容需要后续结合产品设计及智能体实验进一步确定：

AI 如何生成长期计划及子计划。

AI 如何建立计划之间的逻辑依赖关系。

AI 如何协调多个成长空间的计划。

上下级计划的时间约束及跨月、跨周计划的展示规则。

每日任务推荐、确认及具体时段安排机制。

AI 候选计划与正式计划的确认机制。

计划进度计算与执行历史记录。

计划修改、延期及动态重规划机制。

当前阶段仅确定信息存储结构及基本呈现逻辑，不提前确定智能体的规划与决策机制。

### 3.4 API 契约补充的实体及字段（非原始表格确认项）

- users、user_settings、tags、diary_tags、conversations、messages、memory_sources：原始导出未给出完整物理表结构，按第4章契约与仓库核对。
- nodes 的 height、z_index、sort_order、schema_version 等及 plans 的 estimated_minutes、expected_outcome、priority、status、created_at、updated_at、completed_at：见 API 草案；其中部分原始截图被截断，不声称已逐字段核实。
- revision、幂等、认证、引用约束、记忆有效状态与来源等实现细节仍属契约建议，先核对迁移。
- 手机行为采集、向量检索、AI 自动记忆、自动规划、自动推荐及图表/代码节点不属于 V0.1。

原始飞书链接：https://my.feishu.cn/wiki/HoTfwW6dHiGnUfkzG9ncDeDPn6N 。本次依据上传的 Word 导出件读取，未直接读取飞书在线电子表格。原始前端实例仍未提供。Codex 应先检查现有仓库并报告冲突，不擅自选定上述互斥方案。

## 4. API 契约

以下完整保留上传的《知途 V0.1 API 接口契约》内容，仅调整 Markdown 标题层级以纳入本文档。草案中的待确认项仍为待确认项，不因合并而视为批准。

### 知途 V0.1 API 接口契约

版本：0.1-draft ｜ 日期：2026-12-03 ｜ 状态：待与现有代码及数据库迁移核对

#### 0. 依据与边界

本契约依据 2026-11-26 的新版数据建模讨论以及随后确认的前端设计：主题空间、递归画布、统一递归计划、日记与独立记忆。较早的 PlanningBrief / PlanNode / Proposal / PlanRevision / ScheduledSession 等方案不是本契约的默认实现依据。若仓库仍使用旧模型，先提交差异清单与迁移建议，不直接删表、改表或覆盖旧数据。

- 已恢复的核心设计：PostgreSQL；`diaries` 存 Markdown；`workspaces/canvases/nodes/contents/assets/edges`；`canvases.parent_node_id`、`nodes.canvas_id`；`plans.parent_plan_id`；`plan_relations`；`memories/memory_sources`；全局和主题对话。
- 已确认的后续页面要求：日期/标签/目录日记导航；首页日/周/月/总体时间线；主题列表→空间内部；画布/计划/时间线；统一计划状态；导航独立收缩。
- 本次提出的契约决策（尚未等同于已确认物理数据库）：路径、字段枚举、序列化类型、分页、错误码、认证方式、并发版本、删除规则、文件流程、目录排序、时间筛选和原子操作。需要核对现有代码和迁移。
- V0.1 不接入模型、向量检索、自动记忆、AI 提案审批、手机行为采集。对话只保存会话和用户手动输入；不伪造模型回复。目录、时间线、依赖图均从业务数据派生，不建重复业务表。
- 本文件是供前后端共同使用的 REST 契约草案，不是已经运行的接口清单，也不是最终 OpenAPI 文件。未检查仓库、数据库迁移或实际运行接口。

#### 1. 公共协议

##### 1.1 路径与数据格式

基地址 `/api/v1`，下文路径均相对该基地址。JSON 使用 snake_case，UTF-8。`ID` 为不透明字符串（建议 UUID；旧库整数 ID 可序列化为字符串，避免强制迁移）。`Date` 为 `YYYY-MM-DD`，`DateTime` 为 RFC3339 UTC（如 `2026-12-03T07:00:00Z`）。日期范围均首尾包含。用户时区使用 IANA 名称，例如 `Asia/Shanghai`，由个人设置确定。日期字段是用户日历日期，不得按 UTC 时间戳重新转换。

本文使用 TypeScript 风格定义 HTTP JSON 数据结构：`?` 表示字段可省略；`| null` 表示允许显式空值；`[]` 表示数组。POST 请求仅允许声明字段；PATCH 为声明的可写字段的部分更新，未出现字段不变，只有可空字段可清空。服务端拒绝未知字段与越权字段。所有 ID、owner、派生字段和审计时间由服务端产生或校验。

```ts
type ID = string;
type Date = string; // calendar date
type DateTime = string; // RFC3339 UTC
type Page<T> = { items: T[]; next_cursor: string | null };
type Data<T> = { data: T };
type ErrorBody = { error: { code: string; message: string; details?: Record<string, unknown>; request_id: string } };
```

普通成功响应为 `Data<T>`；列表成功响应为 `Data<Page<T>>`，明确标注为数组/树/图的接口除外。GET/PATCH/命令成功 200，POST 新建资源 201，DELETE 204 无响应体。文件下载与认证 cookie 为例外。列表公共参数 `limit`（默认 50，最大 100）、`cursor`（不透明；与筛选条件绑定）。排序使用稳定二级 ID，禁止前端自行拼接游标。非分页的树和图接口在规模超限时返回 `RESULT_TOO_LARGE`，不默默截断。

错误状态：400 参数逻辑错误；401 未登录；403 对自身资源操作不允许；404 资源不存在或不属于当前用户；409 冲突（循环、版本不符、仍有引用）；413 文件过大；415 类型不支持；422 请求字段验证失败；429 限流；500 内部错误。使用 `error.code` 判断业务错误，不依赖文案。FastAPI 默认验证错误应统一包装。

```json
{"error":{"code":"PLAN_DEPENDENCY_CYCLE","message":"该依赖将产生循环","details":{"source_plan_id":"p1","target_plan_id":"p2"},"request_id":"req-001"}}
```

##### 1.2 认证与一致性（拟定）

所有业务接口从认证上下文取得 user_id；绝不信任客户端提交的 user_id。所有对象引用须校验同一用户、适用的空间范围和存在性。建议保留仓库中已验证的认证方案；若没有，采用 HttpOnly、Secure（生产 HTTPS）、SameSite cookie 的会话认证；写请求校验 Origin 和 CSRF token，登录注册限流。生产禁止宽泛 credential CORS。密码只保存安全哈希，永不返回。

支持 `Idempotency-Key` 请求头用于创建及多实体命令（注册除外）；同用户、方法、路径、键和请求体重复时返回原结果，键相同但载荷不同时返回 409 `IDEMPOTENCY_CONFLICT`。实现可使用已有幂等基础设施。

可变核心对象返回 `revision: number`（建议持久化版本字段，若现有项目有等价机制则复用）。更新、删除和结构命令发送 `If-Match: "<revision>"`，冲突 409 `REVISION_CONFLICT`，返回当前版本。缺少必需版本返回 428 `PRECONDITION_REQUIRED`。单资源为该资源版本，跨节点画布操作为源画布版本并校验所有受影响资源；如涉及多个画布在命令体提供 `expected_revisions`。自动保存收到冲突时不得覆盖用户本地未保存内容。用户设置/认证允许不使用版本检查。各结构命令在一个数据库事务内执行，失败整体回滚。

##### 1.3 公共数据与请求约定

下文 `Audit = { id: ID; created_at: DateTime; updated_at: DateTime; revision: number }`，只读。`Patch<T>` 表示 T 的部分字段。创建 DTO 不包含 ID、审计字段、派生状态；PATCH 仅接受明确指定的 DTO。未确定的 enum 是本次建议，正式实现前映射现有数据库。文件及删除操作不得触发 AI。

#### 2. 用户与设置

对应 `users`、`user_settings`（具体字段为本次契约建议）。

```ts
type User = { id: ID; email: string; display_name: string; created_at: DateTime };
type Settings = { timezone: string; primary_nav_collapsed: boolean; secondary_nav_collapsed: Record<string, boolean>; default_home_view: 'day'|'week'|'month'|'timeline' };
type AuthSession = { user: User; csrf_token?: string };
```

| 方法 | 路径 | 请求 | 返回 |
|---|---|---|---|
| POST | `/auth/register` | `{email,password,display_name}` | AuthSession（建立会话） |
| POST | `/auth/login` | `{email,password}` | AuthSession |
| POST | `/auth/logout` | 无 | 204，撤销当前会话 |
| GET | `/me` | 无 | User |
| PATCH | `/me` | `{display_name?}` | User |
| GET | `/me/settings` | 无 | Settings |
| PATCH | `/me/settings` | `Patch<Settings>` | Settings |

布局设置按页面键保存，推荐 `diary`、`workspace`、`chat`、`memory`。二级导航收缩状态与一级独立；专注模式可为纯前端临时状态。邮箱唯一（规范化规则沿用已有认证）；密码规则、邮件验证及重置流程不在本次确认范围，禁止伪实现。Cookie 方案需要 CSRF 获取/刷新机制，具体由认证实现文档补充。

#### 3. 日记与标签

已恢复 `diaries(id,user_id,title,content,diary_date,created_at,updated_at,ai_access)`；后续已确认用户自定义标签，`tags`、`diary_tags` 多对多。日期不唯一，同一天允许多篇。`ai_access` 仅保留权限表达，V0.1 不执行模型访问。

```ts
type DiaryWrite = { title: string; content: string; diary_date: Date; tag_ids?: ID[]; ai_access?: boolean };
type Tag = Audit & { name: string; color: string | null };
type Diary = Audit & { title: string; content: string; diary_date: Date; tags: Tag[]; ai_access: boolean };
type DiarySummary = Omit<Diary,'content'> & { excerpt: string };
type TagWrite = { name: string; color?: string | null };
```

| 方法 | 路径 | 请求 / 查询 | 返回 |
|---|---|---|---|
| GET | `/diaries` | `date_from?`, `date_to?`, `tag_ids?`（重复参数，AND）, `q?`, 分页 | Page<DiarySummary> |
| POST | `/diaries` | DiaryWrite | Diary |
| GET | `/diaries/{diary_id}` | 无 | Diary |
| PATCH | `/diaries/{diary_id}` | Patch<DiaryWrite> | Diary |
| DELETE | `/diaries/{diary_id}` | If-Match | 204 |
| GET | `/tags` | `q?`, 分页 | Page<Tag & {diary_count:number}> |
| POST | `/tags` | TagWrite | Tag |
| PATCH | `/tags/{tag_id}` | Patch<TagWrite> | Tag |
| DELETE | `/tags/{tag_id}` | If-Match | 204 |

规则：默认按 `diary_date DESC, created_at DESC, id DESC`。`q` 匹配标题/正文/标签名，先使用数据库可支持的检索，具体全文索引待确认。日期和标签筛选可叠加。`tag_ids` 在 PATCH 中出现即完整替换关联，空数组清空。标签用户内名称唯一（去首尾空格；大小写规则需统一）；删除标签只删关联，不删日记。新建默认 `ai_access=false`（建议）。目录由 Markdown 编辑器解析 AST（避免把代码块中的 # 当标题），标题定位 ID、折叠、滚动高亮均在前端维护，不需要目录 API。自动保存 PATCH 合并短时间内变更。

示例：`GET /diaries?date_from=2026-12-01&date_to=2026-12-31&tag_ids=t1`。

```json
{"title":"关于知途的新思考","content":"## 产品进展\n今天完成页面设计。\n### 下一步\n完善接口契约。","diary_date":"2026-12-03","tag_ids":["t1","t2"],"ai_access":false}
```

#### 4. 成长空间与递归画布

已恢复实体 `workspaces`、`canvases(parent_node_id)`、`nodes(canvas_id,type,content_id,x,y,width,height,z_index,sort_order,properties,schema_version)`、`contents`、`assets`、`edges`。每个主题有且仅有一个根画布；每个子空间节点有且仅有一个子画布；画布不可成为自己的祖先。内容和视图节点分离；树层级与逻辑图并存。下文 workspace_id、root_canvas_id、child_canvas_id 等为 API 表达，允许服务端通过现有关系派生，不要求冗余列。

```ts
type WorkspaceWrite = { name: string; description?: string; icon?: string | null; color?: string | null };
type Workspace = Audit & { name: string; description: string; icon: string|null; color:string|null; status:'active'|'archived'; root_canvas_id:ID };
type Canvas = Audit & { workspace_id:ID; parent_node_id:ID|null; title:string };
type Geometry = { x:number; y:number; width:number; height:number; z_index:number; sort_order:number };
type NodeType = 'text'|'image'|'file'|'subspace'|'plan_ref'|'conversation_ref';
type Content = Audit & { kind:'markdown'|'asset'; markdown:string|null; asset_id:ID|null };
type Node = Audit & Geometry & { canvas_id:ID; type:NodeType; title:string; content_id:ID|null; child_canvas_id:ID|null; ref_id:ID|null; properties:Record<string,unknown>; schema_version:number };
type Edge = Audit & { workspace_id:ID; source_node_id:ID; target_node_id:ID; label:string|null; relation_type:'related'|'directed' };
type CanvasData = { canvas:Canvas; nodes:Node[]; contents:Content[]; edges:Edge[] };
type DirectoryItem = { node_id:ID; canvas_id:ID; type:NodeType; title:string; sort_order:number; child_canvas_id:ID|null; children:DirectoryItem[] };
type NodeCreate = { type:NodeType; title:string; geometry:Geometry; content_id?:ID; content?:{markdown:string}|{asset_id:ID}; ref_id?:ID; properties?:Record<string,unknown> };
type NodePatch = { title?:string; geometry?:Patch<Geometry>; properties?:Record<string,unknown> };
type EdgeWrite = { source_node_id:ID; target_node_id:ID; label?:string|null; relation_type?:'related'|'directed' };
type RevisionMap = Record<ID,number>;
```

##### 4.1 主题与导航

| 方法 | 路径 | 请求 / 查询 | 返回 |
|---|---|---|---|
| GET | `/workspaces` | `q?`, `status?` 默认 active, 分页 | Page<Workspace> |
| POST | `/workspaces` | WorkspaceWrite | Workspace（原子创建根画布） |
| GET | `/workspaces/{workspace_id}` | 无 | Workspace |
| PATCH | `/workspaces/{workspace_id}` | Patch<WorkspaceWrite> & `{status?}` | Workspace |
| DELETE | `/workspaces/{workspace_id}` | If-Match | 204 或 409 |
| GET | `/workspaces/{workspace_id}/directory` | 无 | DirectoryItem[]（根画布内容树） |
| GET | `/canvases/{canvas_id}` | 无 | CanvasData |
| GET | `/canvases/{canvas_id}/ancestors` | 无 | `{id:ID,title:string}[]`（根→当前） |

空间删除默认非空拒绝 `WORKSPACE_NOT_EMPTY`，前端建议优先归档。归档仅影响空间入口默认列表，不自动删除/完成计划，不篡改历史；仍可读取和恢复；是否允许归档空间继续编辑待产品确认，本契约建议保持可编辑。不得静默级联删除计划、文档、会话或资产。

##### 4.2 节点、内容、连线

| 方法 | 路径 | 请求 | 返回 |
|---|---|---|---|
| POST | `/canvases/{canvas_id}/nodes` | NodeCreate；If-Match 画布 | `{node:Node,content:Content|null,child_canvas:Canvas|null,canvas:Canvas}` |
| PATCH | `/nodes/{node_id}` | NodePatch；If-Match 节点 | Node |
| DELETE | `/nodes/{node_id}` | If-Match 节点 | 204 或 409 |
| GET | `/contents/{content_id}` | 无 | Content |
| PATCH | `/contents/{content_id}` | `{markdown:string}`；If-Match 内容 | Content |
| POST | `/workspaces/{workspace_id}/edges` | EdgeWrite | Edge |
| PATCH | `/edges/{edge_id}` | `{label?,relation_type?}` | Edge |
| DELETE | `/edges/{edge_id}` | If-Match | 204 |
| POST | `/canvases/{canvas_id}/layout` | `{changes:{node_id:ID,geometry:Patch<Geometry>,expected_revision:number}[]}`；If-Match 画布 | `{canvas:Canvas,nodes:Node[]}` |

创建文本/文件/图片节点时 `content_id` 与 `content` 二选一；文本对应 markdown，图片/文件对应已上传且类型匹配的 asset；子空间节点原子创建子画布，无 content；计划/会话引用仅允许当前空间对应的对象，V0.1 会话引用可预留。共享内容的修改会反映到引用它的节点，删除节点不删除共享内容或被引用计划。几何值必须有限，宽高大于零；禁止通过 PATCH 修改 canvas_id、type、ref_id 或内容归属。`properties` 以类型白名单验证，schema_version 由后端维护。目录按 `sort_order,id` 排序，不依赖 x/y。连线仅允许同主题，默认禁止自环和完全重复；画布普通图可以有环，不等同计划依赖图。CanvasData 的 edges 包含两端在当前画布的连线及与当前画布相接的跨画布连线；远端节点按需从目录定位。删除节点事务内移除与其相连的边；非空子空间禁止直接删除 `SUBSPACE_NOT_EMPTY`。删除空子空间节点原子删除其空子画布。结构修改须递增受影响画布 revision；布局命令需校验各节点版本并一次提交，支持拖拽/框选批量保存。

##### 4.3 递归子空间的关键原子命令

| 方法 | 路径 | 请求 | 返回 |
|---|---|---|---|
| POST | `/canvases/{canvas_id}/group` | `{title:string,node_ids:ID[],geometry:Geometry}`；If-Match 源画布 | `{parent_canvas:Canvas,child_canvas:Canvas,subspace_node:Node,moved_nodes:Node[]}` |
| POST | `/canvases/{canvas_id}/move-nodes` | `{node_ids:ID[],target_canvas_id:ID,positions:{node_id:ID,x:number,y:number,sort_order:number}[],expected_revisions:RevisionMap}`；If-Match 源画布 | `{source_canvas:Canvas,target_canvas:Canvas,nodes:Node[]}` |

`group`：选择至少一个当前画布直属节点，创建子空间节点与子画布，将选中节点的 canvas_id 更新为子画布；保留 ID、内容引用、边、节点间相对位置，位置转换为新画布局部坐标（减选中节点最小 x/y，再加约定内边距 24）。同批内及跨子画布连线保留，不复制节点。源画布版本保证并发结构操作一致。

`move-nodes`：源、目标必须同主题；每个选中节点都提供目标局部坐标。若移动子空间节点将导致画布祖先环，返回 `CANVAS_CYCLE`。验证源/目标画布版本；原子更新两画布及节点版本。子空间的子画布 parent_node_id 保持不变。目录实时重建。该能力可用于把子空间内容移回父画布，再删除空子空间节点。撤销重做先通过前端操作历史调用逆操作，不保证跨会话持久化撤销；禁止只修改本地 UI 而不同步服务端。

示例：`POST /canvases/c-root/group`，`If-Match: "7"`。

```json
{"title":"产品设计","node_ids":["n1","n2"],"geometry":{"x":80,"y":120,"width":300,"height":220,"z_index":3,"sort_order":2}}
```

不能用多个前端 CRUD 请求拼接这一命令，否则刷新或部分失败后会破坏层级一致性。

#### 5. 文件与图片

对应 `assets`（物理字段待核对）。初期文件存储可使用本地私有目录，数据库只存元数据及存储键；不公开服务器真实路径。日记图片与画布文件共用资产服务。

```ts
type Asset = {id:ID; file_name:string; mime_type:string; size_bytes:number; created_at:DateTime; download_url:string};
```

| 方法 | 路径 | 请求 | 返回 |
|---|---|---|---|
| POST | `/assets` | multipart/form-data，字段 `file` | Asset |
| GET | `/assets/{asset_id}` | 无 | Asset |
| GET | `/assets/{asset_id}/download` | 无 | 文件流，带正确 Content-Type 和 Content-Disposition |
| DELETE | `/assets/{asset_id}` | 无 | 204 或 409 `ASSET_IN_USE` |

`download_url` 为需登录的稳定 API 路径或短期授权地址，不是公共静态目录。上传限制、MIME 白名单由后端配置并写进部署说明；实际文件类型检查、安全文件名、禁止目录穿越、危险文件不内联渲染。日记 Markdown 中保存稳定资产引用 `/api/v1/assets/{id}/download`（建议）；解析 Markdown AST 校验内部资产归属，外链不自动由服务端抓取。资产仍被日记或 contents 引用则拒绝删除；无引用清理策略单独实现，不默删。文件与数据库写入出现部分失败需补偿清理。

#### 6. 统一计划系统（首页与成长空间共用）

已恢复字段：`plans(id,user_id,workspace_id,parent_plan_id,title,description,start_date,end_date,deadline,estimated_minutes,expected_outcome,priority,status,created_at,updated_at,completed_at)`；`plan_relations(id,source_plan_id,target_plan_id,relation_type,description,created_at)`。不创建独立的 daily_tasks、weekly_plans 或 timeline 表。

```ts
type PlanStatus = 'pending'|'in_progress'|'completed'|'cancelled';
type Priority = 'low'|'normal'|'high';
type PlanWrite = { title:string; description?:string; workspace_id?:ID|null; parent_plan_id?:ID|null; start_date?:Date|null; end_date?:Date|null; deadline?:DateTime|null; estimated_minutes?:number|null; expected_outcome?:string|null; priority?:Priority; status?:PlanStatus };
type Plan = Audit & { title:string; description:string; workspace_id:ID|null; parent_plan_id:ID|null; start_date:Date|null; end_date:Date|null; deadline:DateTime|null; estimated_minutes:number|null; expected_outcome:string|null; priority:Priority; status:PlanStatus; completed_at:DateTime|null };
type PlanTreeItem = { plan:Plan; matches_filter:boolean; children:PlanTreeItem[] };
type PlanRelationType = 'depends_on'|'related';
type PlanRelation = Audit & { source_plan_id:ID; target_plan_id:ID; relation_type:PlanRelationType; description:string|null };
type PlanRelationWrite = { source_plan_id:ID; target_plan_id:ID; relation_type:PlanRelationType; description?:string|null };
```

##### 6.1 查询、创建与状态变更

| 方法 | 路径 | 请求 / 查询 | 返回 |
|---|---|---|---|
| GET | `/plans` | `workspace_id?`, `unassigned?`, `parent_plan_id?`, `root_only?`, `date_from?`, `date_to?`, `status?`, `priority?`, `q?`, `unscheduled?`, 分页 | Page<Plan> |
| GET | `/plans/tree` | 同上（不分页、不支持 parent_plan_id/root_only） | PlanTreeItem[] |
| POST | `/plans` | PlanWrite | Plan |
| GET | `/plans/{plan_id}` | 无 | Plan |
| PATCH | `/plans/{plan_id}` | Patch<PlanWrite> | Plan |
| DELETE | `/plans/{plan_id}` | If-Match | 204 或 409 |
| GET | `/plans/{plan_id}/relations` | 无 | PlanRelation[]（入边及出边） |
| GET | `/plan-relations` | `workspace_id?`, `plan_id?`, 分页 | Page<PlanRelation> |
| POST | `/plan-relations` | PlanRelationWrite | PlanRelation |
| PATCH | `/plan-relations/{relation_id}` | `{description?:string|null}` | PlanRelation |
| DELETE | `/plan-relations/{relation_id}` | If-Match | 204 |

`depends_on` 方向统一为 **source 是依赖方，target 是前置计划**，即 source 必须在 target 之后才具备执行条件。UI 若画箭头表示执行先后，应由 target 指向 source。禁止自环、重复关系及依赖环；`related` 无向，服务端规范化端点顺序并去重，不参与环检测。允许同一用户跨成长空间建立依赖（本次建议）；空间图中的外部计划显示为引用。计划树和依赖图是不同关系，不互相推断。`PLAN_PARENT_CYCLE` 和 `PLAN_DEPENDENCY_CYCLE` 必须在事务内检查，防止并发写入产生环。

新建默认 pending/normal；带 parent_plan_id 的子计划继承父计划 workspace_id，若客户端明确给出不同归属则 409 `PLAN_WORKSPACE_MISMATCH`。禁止移动仍有子计划的整棵树到不同空间（待独立迁移命令），同空间改父级允许，但不能成环。无归属计划使用 null；空间过滤与 unassigned 互斥。新建和编辑校验 start_date <= end_date，预计时长为非负整数。允许计划无日期，不强制存在每日计划。end_date 缺失时以 start_date 作为单日筛选锚点，start_date 缺失时以 end_date 作为锚点；均缺失但有 deadline，以用户时区转换的截止日作为锚点；三者均缺失为未排期。若有开始或结束日期，deadline 不替代执行区间。日期查询匹配执行区间与查询区间重叠，不只比较截止日期。查询支持一侧边界；日、周、月由前端计算明确范围，周默认周一至周日（建议）。`unscheduled=true` 只查未排期，与日期范围互斥。默认不隐藏历史、已完成、逾期计划；取消可由状态筛选控制。列表排序：有效开始日期升序（未排期最后），再 priority high→low、id。树接口返回匹配计划及其必要祖先，祖先 `matches_filter=false`，不得冒充该日/周执行事项；无日期过滤时返回符合筛选的完整层级。

完成状态：PATCH `{status:"completed"}` 时服务端设置 completed_at；恢复非完成时清空。前置依赖默认阻止进入 in_progress 或 completed，若未完成则 `PLAN_BLOCKED` 并返回阻塞 ID；这是本次建议的硬依赖规则，正式确认前不得暗中新增自动完成/重排。父计划状态不自动等于子计划状态；删除有子计划或仍被依赖/关联/画布引用的计划返回 `PLAN_IN_USE`，前端显式处理关联后再删除。状态修改和依赖检查在事务内完成；已被进行中或完成的计划依赖的前置项，不允许恢复为未完成，添加未完成前置项到已进行/完成计划同样拒绝，以保持约束一致。若希望允许自由记录实际执行情况，可在确认后将硬阻塞改为提示。

##### 6.2 前端各视图的查询方式

| 前端视图 | 同一个 API 的调用 |
|---|---|
| 首页每日 | `GET /plans/tree?date_from=2026-12-03&date_to=2026-12-03` |
| 首页每周 | `GET /plans/tree?date_from=2026-11-30&date_to=2026-12-06` |
| 首页每月 | `GET /plans/tree?date_from=2026-12-01&date_to=2026-12-31` |
| 总体时间线 | `GET /plans/tree?date_from=2026-12-01&date_to=2027-02-28` |
| 当前空间计划 | `GET /plans/tree?workspace_id=w1` |
| 当前空间时间线 | `GET /plans/tree?workspace_id=w1&date_from=2026-12-01&date_to=2027-02-28` |
| 未安排日期的计划 | `GET /plans?unscheduled=true` |
| 逻辑关系图 | `GET /plans` + `GET /plan-relations`（按需分页、读取外部引用） |

不新增时间线 CRUD。前端曲线卡片、甘特排期、递归展开均使用相同计划 ID。跨日期计划在多个视图中显示为同一计划，不复制数据、不自动生成每日任务。时间线密度由树层级展开决定；不把依赖图当作时间线。跨周长计划不代表每日都要执行；第一版没有独立的每日排程/历史快照数据，修改日期后历史视图按当前计划事实计算，不能宣称记录了当时的历史安排。

创建示例 `POST /plans`：

```json
{"workspace_id":"w1","parent_plan_id":"p0","title":"完成 API 契约设计","description":"统一请求与响应结构","start_date":"2026-12-03","end_date":"2026-12-06","estimated_minutes":180,"expected_outcome":"可供 Codex 使用的接口规范","priority":"high"}
```

完成示例 `PATCH /plans/p1`，`If-Match: "2"`：

```json
{"status":"completed"}
```

前端收到返回的 Plan 后按 ID 更新公共缓存，失效所有涉及该计划的列表、树、时间线、关系及空间摘要查询；不能仅更改当前页面的局部 checkbox。

#### 7. 个人记忆

沿用独立原子记忆与来源关系的方向；具体字段/枚举需和最新迁移核对。V0.1 仅用户手工管理，不调用 AI。

```ts
type MemoryWrite = { category:string; title:string; content:string; epistemic_type:'fact'|'self_report'|'inference'; importance:1|2|3|4|5; confidence?:number|null; status?:'active'|'inactive'; valid_from?:Date|null; valid_until?:Date|null };
type Memory = Audit & { category:string; title:string; content:string; epistemic_type:'fact'|'self_report'|'inference'; importance:1|2|3|4|5; confidence:number|null; status:'active'|'inactive'; valid_from:Date|null; valid_until:Date|null; confirmed_at:DateTime|null };
type MemorySourceWrite = { source_type:'diary'|'message'|'plan'|'workspace'|'content'|'manual'; source_id?:ID|null; note?:string|null };
type MemorySource = {id:ID; memory_id:ID; source_type:MemorySourceWrite['source_type']; source_id:ID|null; note:string|null; created_at:DateTime};
```

| 方法 | 路径 | 请求 / 查询 | 返回 |
|---|---|---|---|
| GET | `/memories` | `category?`, `status?`, `epistemic_type?`, `q?`, 分页 | Page<Memory> |
| POST | `/memories` | MemoryWrite & `{sources?:MemorySourceWrite[]}` | `{memory:Memory,sources:MemorySource[]}` |
| GET | `/memories/{memory_id}` | 无 | `{memory:Memory,sources:MemorySource[]}` |
| PATCH | `/memories/{memory_id}` | Patch<MemoryWrite> | Memory |
| DELETE | `/memories/{memory_id}` | If-Match | 204 |
| GET | `/memories/{memory_id}/sources` | 无 | MemorySource[] |
| POST | `/memories/{memory_id}/sources` | MemorySourceWrite | MemorySource |
| DELETE | `/memories/{memory_id}/sources/{source_id}` | 无 | 204 |

category 暂用字符串，默认分类仅为 UI 建议；用户可自定义类别，独立分类表不在本次确认范围。confidence 为 [0,1] 可空，不凭空填写；valid_from <= valid_until。手动创建或明确修改记忆内容即记录用户确认时间（不等同于事实已外部核实）；状态可停用。来源引用验证同一用户及类型；manual 允许 null source_id，其余必填。删除记忆删除来源关联而非原始记录。原始日记/计划等被删除时，在同一业务事务中解除相应记忆来源引用（建议删除对应来源关联，不删除记忆正文，不保存未授权原文副本）。计划有其他业务依赖时仍按第 6 节拒绝。来源列表不提供额外越权访问。

#### 8. 全局对话与空间 AI 协作占位

对应 `conversations`、`messages`。字段契约是建议；保留 global/workspace 区分，不引入 AI 提案、工具调用、流式模型接口。

```ts
type Conversation = Audit & { scope:'global'|'workspace'; workspace_id:ID|null; title:string; status:'active'|'archived' };
type ConversationCreate = { scope:'global'|'workspace'; workspace_id?:ID|null; title?:string };
type Message = {id:ID; conversation_id:ID; role:'user'|'assistant'|'system'; content:string; sequence:number; client_message_id:string|null; created_at:DateTime};
```

| 方法 | 路径 | 请求 / 查询 | 返回 |
|---|---|---|---|
| GET | `/conversations` | `scope?`, `workspace_id?`, `status?`, 分页 | Page<Conversation> |
| POST | `/conversations` | ConversationCreate | Conversation |
| GET | `/conversations/{conversation_id}` | 无 | Conversation |
| PATCH | `/conversations/{conversation_id}` | `{title?:string,status?:'active'|'archived'}` | Conversation |
| DELETE | `/conversations/{conversation_id}` | If-Match | 204 或 409 |
| GET | `/conversations/{conversation_id}/messages` | 分页，sequence 升序 | Page<Message> |
| POST | `/conversations/{conversation_id}/messages` | `{content:string,client_message_id:string}` | Message |

全局对话 workspace_id=null；空间对话 workspace_id 必填且校验归属。第一版只允许客户端创建 user 消息，role/sequence 服务端分配；同会话 client_message_id 唯一，重试返回原消息，不创建重复记录。不会自动返回 assistant 内容，前端明确提示「AI 能力尚未接入」。归档会话只读，恢复后继续记录。删除有画布引用的会话拒绝；其余删除会话时清理消息和相关来源引用。消息历史按稳定 sequence 分页。未来模型上下文选择与固定回答到画布只预留 UI，当前不提供虚假执行接口。

#### 9. 数据一致性、缓存与前端交互映射

| 操作 | 后端调用 | 前端需要刷新 |
|---|---|---|
| 新建日记 | POST diaries | 日期/标签列表、标签计数 |
| 修改文档 | PATCH diaries | 文档正文、目录实时派生、日记摘要 |
| 删除标签 | DELETE tags | 标签列表、有关日记 |
| 新建空间 | POST workspaces | 主题列表、根画布 |
| 新建内容节点 | POST canvases/:id/nodes | 当前画布、目录、空间摘要 |
| 框选创建子空间 | POST canvases/:id/group | 父画布、子画布、目录、祖先路径 |
| 拖拽多个节点 | POST canvases/:id/layout | 画布及目录（若 sort_order 变化） |
| 创建空间计划 | POST plans | 空间计划、首页日周月和时间线 |
| 修改完成状态 | PATCH plans/:id | 全部计划视图、依赖状态 |
| 新建记忆 | POST memories | 记忆列表、详情 |

前端 React 查询缓存或等价公共状态按资源 ID 组织。Mock 与真实 API 应实现同一 DTO，不为每个页面建互不关联的数组。目录由 Markdown/画布层级自动生成；前端不额外持久化派生数据。不要因调用成功后重新读取失败而谎报写入失败，可显示同步状态并重试读取。错误统一映射到可读提示，保持表单输入。

#### 10. 端到端验收与开发顺序

1. 用户系统：未登录 401；跨账户 ID、标签、内容、计划关系、文件下载均返回 404；客户端不能冒充用户。
2. 日记：同日多篇；按日期/标签组合查询；更改标签不复制日记；目录实时变化；删除标签不删除日记；并发自动保存冲突保留输入。
3. 主题空间：创建时恰好一个根画布；目录显示真实层级；节点和内容独立；移动节点 ID 不变；组建子空间成功/失败原子性；多层子空间与循环拒绝；跨画布连线保留。
4. 文件：类型/大小校验、私有访问、已引用资产禁止删除。
5. 计划：独立计划及空间计划共用数据；跨周区间查询正确；无排期计划可查；父子环、依赖环、跨用户关系禁止；状态与 completed_at 同步；不同视图一致；不自动标记失败。
6. 记忆：手动 CRUD 与来源关联；删除来源不误删记忆正文；不执行模型。
7. 对话：区分 global/workspace；消息重试不重复；不生成模拟 AI 回复。
8. 并发：同一版本竞争更新只能有一个成功；多实体命令回滚；分页稳定；重复请求幂等。

建议实现顺序：先认证/共用 DTO/异常/权限 → 日记与标签及文件 → 空间及画布事务 → 计划与依赖 → 记忆及对话 → 全链路联调。计划模块可在公共基础稳定后并行开发。FastAPI 以 Pydantic 请求/响应模型和路由生成 OpenAPI，作为实现阶段的机器可读接口契约；开发过程中与本文件进行差异检查，并生成前端 TS 类型（避免手写重复模型）。不要在未核对现有仓库前生成与其冲突的迁移。

#### 11. 需要产品负责人确认 / 仓库核对的决策清单

| 项目 | 本契约暂定 | 影响 |
|---|---|---|
| 身份与会话 | 保留已有机制；新建时优先安全 cookie | 登录、CSRF、部署 |
| 版本字段与幂等 | revision + If-Match、创建/命令幂等 | 自动保存、批量画布操作、数据库 |
| 计划优先级和状态枚举 | 3 档 priority、4 类 status | UI、校验、旧数据迁移 |
| 前置依赖强度 | 阻塞开始/完成，禁止破坏已满足依赖 | 执行自由度 |
| 计划时间语义 | 日期区间相交；未排期独立；不保存历史排程 | 首页视图、时间线 |
| 空间/计划删除 | 默认保护有引用数据，先归档或显式解关联 | 删除交互 |
| 画布引用 | 同主题；跨画布边保留；内容可复用 | 数据安全、画布可视化 |
| 文件策略 | 私有下载、Markdown 稳定引用、禁止删引用资产 | 存储与部署 |
| 记忆细节 | 手工确认、来源删除仅解除关联 | 记忆可追溯性 |
| 目录与排序 | 画布 sort_order；文档 AST 动态解析 | 编辑器与目录一致性 |

用户、文件、会话、记忆的完整旧版物理字段没有全部恢复，因此此处不能代替数据库数据字典。尤其 revision、状态、ref_id、icon、color、幂等记录、文件引用检查等可能需要迁移或映射。Codex 应先输出当前模型与本契约的差异，标明需要迁移的字段，禁止擅自更改核心实体设计。未发现实际项目代码，当前也未验证任何 API 是否已经存在。
