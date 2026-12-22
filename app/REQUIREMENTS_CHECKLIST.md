# Alarm Mosaic 第一阶段（MVP：实时视图）需求核对清单

核对依据：《需求文档 v2.0》（定稿）、《冲突确认表-已确认.md》、DeltaV Alarm Mosaic CHM 手册、uysa 分派范围说明。
验证方式：无头 Chrome 实际运行 `http://localhost:8080/` 与 `file:///workspace/alarmmosaic/app/index.html`，加载 `/workspace/alarmmosaic/demo-data/alarm_demo_data.xlsx`（演示基准时间 `2026-12-21T04:00:00.000Z`），控制台错误为 0。

状态说明：**已完成** / **部分完成** / **未完成** / **非MVP范围**（属于第二/三阶段或需求明确不做/预留）。

---

## 1. 界面语言（R1.3）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R1.7 | 软件界面全部英文（标签、菜单、右键、悬停、横幅、状态栏、假 Alarm Help 页面） | 已完成 | Chrome 实测主页面及 Alarm Help 弹窗可见文本中文字符数均为 0。 |
| R1.8 | 沿用手册英文原文 | 已完成 | 使用 `Clear all filters`、`Hide Selected`、`Hide Unselected`、`Show All`、`Older Alarms`、`Newer Alarms`、`Activation History`、`Container Time Interval` 等手册原文。 |

## 2. 实时视图（R4.1）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R4.1 | 实时显示当前活动报警，最多显示 500 条 | 已完成 | 662 条可见报警在 5m 间隔下时间轴显示 500 条（427 图标 + 73 溢出），其余 162 条计入 Older Alarms。 |
| R4.2 | 显示“活动或等待确认”的报警 | 已完成 | `isLiveVisible()` 过滤掉不活动且已确认的报警。 |
| R4.3 | 数据层按 OPC UA Part 9 模型设计，预留接口，演示阶段读 Excel | 已完成 | `js/data/datasource.js` 独立数据层：`ExcelAlarmSource` + 预留 `OpcUaPushAlarmSource`（含 `getCurrentAlarms` / `subscribe` 增量 `update` 钩子）。 |
| R4.4 | 实时视图报警操作（确认不可用、画面预留、Alarm Help 假页面、硬件汇总不做、特征多选与过滤） | 已完成 | 右键与工具栏已按 D7/D11/D12/D13 实现。 |
| R4.17 | 按 ActiveState × AckedState 组合得出状态（活动未确认/活动已确认/未活动未确认/隐藏） | 已完成 | `normalizeAlarm()` 派生 3 种显示状态，不活动+已确认隐藏。 |
| R4.18 | 被搁置、抑制、停用的报警不显示 | 已完成 | 实测 LiveAlarms 682 行中隐藏 20 行（Shelved 9、Suppressed 7、OutOfService 5，含 1 条重叠），可见 662 行，且不计入 500 上限和特征统计。 |

## 3. 界面布局（R5）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R5.1 | 三个区域（时间轴含 Older/Newer、左侧特征筛选、下方报警列表），每 5 秒同步 | 已完成 | 三区域布局完整，`SYNC_MS = 5000` 定时同步。控制操作列表属第二阶段。 |
| R5.2 | 特征筛选与下方窗格可固定/取消固定（隐藏），滑块调整大小 | 已完成 | Chrome 实测 `#char-pin` / `#char-tab` 折叠展开正常；左右/上下分隔条可拖动调整并写入用户首选项。 |
| R5.3 | 报警列表列宽可调整 | 已完成 | 列标题右侧拖动条可调宽并持久化到 `localStorage`。 |
| R5.4 | 控制操作列表默认隐藏 | 已完成（第二阶段） | 默认隐藏，可从底部标签固定显示，见下方第二阶段清单。 |
| R5.5 | 顶部工具栏、底部状态栏、条件状态横幅 | 已完成 | 位置与显隐条件均已验证。 |
| R5.6 | 支持深色和浅色主题，默认浅色 | 已完成 | 工具栏按钮切换 `theme-light` / `theme-dark`，默认浅色；未活动未确认图标及列表 Help 图标（`HelpIcon.png`）均已透明化去浅色方底，深浅主题下无底框突兀（截图 17_dark_theme_help_icon_1920x1080 / 17_min_res_1280x1024_dark）。 |
| R5.7 | 不做多显示器首选项 | 已完成 | 按要求未实现。 |

## 4. 时间轴与容器（R6）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R6.1 | 图标按年龄排列，新报警在右，向左移动 | 已完成 | 0 号容器在最右侧（`endTime`），随时间/滚动向左排列。 |
| R6.2 | 报警排在竖列容器中，可见容器数随窗口空间变化 | 已完成 | `computeGeometry()` 按可用宽度计算容器数（1920×1080 默认 38 列）。 |
| R6.3 | 容器时间间隔默认 1 分钟，可在工具栏修改 | 已完成 | 默认 `1m`（`00:01:00`）。 |
| R6.4 | 间隔档位：1s、5s、15s、30s、1m、5m、15m、30m、1h、2h、4h | 已完成 | 11 个档位按钮均已实现并可用。 |
| R6.5 | 改变间隔改变总时间跨度，容器宽度不变 | 已完成 | 1m 跨度 `00:38:00`，5m 跨度 `03:10:00`，容器宽度保持 `40px`。 |
| R6.6 | 容器内按时间堆叠，最新报警在最上面，与优先级无关 | 已完成 | 已在本次核对中修正：容器内最旧在底、最新在顶，Chrome 实测确认 `topTime >= bottomTime`。 |
| R6.7 | 溢出图标显示堆叠顶部之外的报警数 | 已完成 | 1m 下 1 列溢出（13 条），5m 下 3 列溢出（共 73 条），顶部显示 `OverflowNumber.png` 与数字。 |
| R6.8 | 单击溢出图标选中并高亮对应报警及对应控制操作 | 已完成 | Chrome 实测单击 1m（03:35Z）溢出图标选中 13 条溢出报警，在报警列表高亮滚动，并按方案 A（同模块匹配，演示阶段约定规则，对接真实数据时再确认）高亮控制操作列表中 3/49 条对应事件、置顶分组排序（截图 `19_ruleA_overflow_0335.png`、`19_r87_grouped_order.png`）。 |
| R6.9 | 双击溢出图标缩小容器时间间隔 | 已完成 | Chrome 实测双击溢出图标间隔从 `60000ms (1m)` 缩小至 `30000ms (30s)`。 |
| R6.10 | 容器顶部控制操作事件计数图标 | 已完成（第二阶段） | 见下方第二阶段清单。 |
| R6.11 | 右边界默认当前时间，滚动条可看更早时间，`>|` 重置为当前时间 | 已完成 | 底部滚动条与 `#btn-now` 均已验证（截图 11 展示回滚后的 Older/Newer 计数）。 |
| R6.12 | 总时间跨度由间隔和横向空间决定 | 已完成 | `spanMs = nContainers * intervalMs`。 |
| R6.13 | Older / Newer Alarms 显示图标、各优先级数量及未确认数（方括号）、总数 | 已完成 | 5m 下 Older Alarms 实测：Critical 41 [23]、Warning 90 [59]、Advisory 31 [17]、Total 162 [99]；基准时间提前时 Newer Alarms 正常显示。 |
| R6.14 | 调整窗口大小时容器间隔和宽度不变，高度影响每列图标数、宽度影响容器数 | 已完成 | 1920×1080 与 1280×1024 实测自适应，无工具栏溢出。 |
| R6.15 | 超过 500 条时不删除数据 | 已完成 | `state.liveAlarms` 保留全部 662 条。 |
| R6.16 | 时间轴最多画最新 500 条，更早的计入 Older Alarms，往前滚动可看 | 已完成 | 5m 间隔下时间轴 500 条（427+73），更早 162 条计入 Older Alarms，完全吻合演示数据说明。 |

## 5. 报警图标与状态（R7）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R7.1–R7.5 | 三级优先级颜色/形状（红圆/黄正三角/紫倒三角）与三种状态（实心/带勾/变暗） | 已完成 | 9 种组合全部对应；已适当加深未活动未确认 Warning 图标（`AlarmIcon_Warning_Inact_UnAck.png`）的填充色与描边，浅色背景下对比度清晰且与活动 Warning 保持明显“变暗”区分（截图 17_light_warning_inact_zoom）。 |
| R7.6 | 可配置“未确认报警图标闪烁” | 已完成（第三阶段） | 默认关闭（`blinkUnacknowledged: false`）；可在 `config/system-settings.json` 或 Application Settings 对话框开启，重新加载后生效。仅对实时视图中未确认报警（活动未确认与不活动未确认）闪烁，历史视图不闪烁。 |
| R7.7 | 系统级设置中修改各优先级图标 | 已完成（第三阶段） | 已将 `chm/OOB_icons.png` 拆分为 72 个独立图标放入 `assets/icons/oob/`；可在 Application Settings → Alarm Priority Icons 中选择自定义图标或恢复 R7.5 默认图标。自定义图标在活动已确认状态叠加白边黑勾，在不活动未确认状态变暗，历史视图仅显示激活样式。 |
| R7.8 | 选中图标显示高亮框 | 已完成 | 选中与特征高亮均显示蓝色高亮框（截图 04/07/08）。 |
| R7.9 | 激活历史视图图标不表示状态 | 已完成（第二阶段） | 历史视图图标统一使用活动未确认样式，无确认勾、不变暗，见下方第二阶段清单。 |
| R7.10–R7.13 | 严重度换算优先级：667–1000 Critical，334–666 Warning，1–333 Advisory | 已完成 | `priorityFromSeverity()` 严格按三档换算；演示数据 662 条可见报警统计为 Critical 113、Warning 430、Advisory 119，与 `demo-data/README.md` 一致。 |

## 6. 特征筛选区域（R8）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R8.1–R8.2 | 左侧特征筛选区域，提供 7 种特征（Priority、Type、Plant Area、Unit、Classification、Source、Display） | 已完成 | 7 种特征全部列出。 |
| R8.3 | 特征名后显示子项数量，仅列出包含报警的子项 | 已完成 | 动态按可见报警计算子项数。 |
| R8.4 | 展开显示条形图，含子项报警数，按数量降序，相邻不同色，按比例显示，空间够时显示标签 | 已完成 | 展开的特征按可用面板竖向空间均分并按比例分配各段高度，空间够（≥16px）时显示数量与名称：1920×1080 下 Priority 与 Unit 同展开时 WARNING 262px / ADVISORY 73px / CRITICAL 69px 全部显示数字与标签；Classification 单独展开时 Process 577px / Environmental 120px / Safety 64px / Equipment 43px 均显示数字与标签，仅 0.75% 的 System 6px 省略标签（截图 17_priority_expanded_1920x1080 / 17_classification_expanded_1920x1080）。 |
| R8.5 | 统计每 5 秒计算一次，统计活动报警数 >= 1 的子项 | 已完成 | 随 5 秒同步刷新；统计基数为当前可见报警（已排除 20 条搁置/抑制/停用报警，如 Plant Area 总计 662，HTR-4410 为 92）。 |
| R8.6 | 单击子项高亮时间轴、报警列表及控制操作列表中对应事件 | 已完成 | Chrome 验证（截图 08、`19_ruleA_unit_htr4410.png`、`19_ruleA_priority_critical.png`）。控制操作列表采用方案 A（同模块匹配，演示阶段约定规则，对接真实数据时再确认）。 |
| R8.7 | 选中子项后报警列表滚动到最新高亮报警，控制操作列表高亮事件集中置顶排序 | 已完成 | 报警列表 `scrollListToNewestHighlighted()` 已实现；控制操作列表高亮事件集中排在顶部（组内按时间从新到旧），其余事件按时间从新到旧排在下方，取消选中恢复原时间排序，隐藏时临时展开（截图 `19_r87_grouped_order.png`、`19_r87_cleared_order.png`）。 |
| R8.8 | 右键子项 Hide Selected / Hide Unselected，右键特征名 Show All | 已完成 | Chrome 验证菜单及过滤结果（截图 03/13）。 |
| R8.9 | 右键子项包含 Acknowledge Alarms，显示但不可用（D11） | 已完成 | Chrome 实测显示 `Acknowledge Alarms`（disabled）。 |
| R8.10 | Display 特征子项右键包含 Control Display...，预留不可用（D7） | 已完成 | Chrome 实测 Display 子项右键含 `Control Display...`（disabled）。 |
| R8.11 | 悬停子项显示标签和数量提示 | 已完成 | Chrome 实测悬停 Display 首项显示 `HTR4410_OVERVIEW: 92`。 |
| R8.12–R8.13 | 系统级设置控制显示哪些特征，不隐藏报警本身 | 已完成（第三阶段扩展对话框） | 可通过 `config/system-settings.json` 的 `characteristics` 或 Application Settings → Alarm Characteristics 页勾选 7 种特征；取消勾选仅从左侧面板隐藏，不隐藏任何报警（Total Alarms 仍为 662）。 |

## 7. 选择、悬停与右键菜单（R9）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R9.1 | 单击图标单选，并在报警列表高亮 | 已完成 | 已验证（截图 04/07）。 |
| R9.2 | Ctrl+单击多选；左键拖出矩形框选 | 已完成 | Chrome 实测 Ctrl+单击多选与矩形框选（框选出 7 条）均正常。 |
| R9.3 | 点击图表空白处取消选择 | 已完成 | 已实现并验证。 |
| R9.4 | 报警列表支持 Ctrl 多选，与时间轴联动高亮 | 已完成 | 已实现并验证。 |
| R9.5 | 报警列表保持完整，选中的高亮 | 已完成 | 选中报警不缩减列表，仅高亮行。 |
| R9.6 | 悬停提示显示模块/参数、Change From Normal Value、时间、Age，且不改变当前选择 | 已完成 | 截图 04 验证提示内容与选择状态保持不变。 |
| R9.7–R9.10 | 单选/多选右键菜单内容与禁用状态（确认不可用、画面预留、Alarm Help 可用、无硬件状态汇总） | 已完成 | Chrome 实测单选菜单 5 项（仅 `Alarm Help...` 可用），多选菜单仅 `Acknowledge Alarm(s)`（disabled）；无硬件状态汇总项。 |

## 8. 报警列表（R10）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R10.1 | 显示报警详细文字信息，类似经典 DeltaV 报警列表 | 已完成 | 按 uysa 决定（2026-12-21）：报警列表只显示时间轴当前展示时间范围内被画出的报警，包括藏在溢出图标后面的报警；只计入左侧 Older Alarms 或右侧 Newer Alarms 的报警不进列表。特征筛选生效时在此范围基础上再过滤；滚动时间轴、按 >|、改间隔、调整窗口大小时列表随之更新。Chrome 实测（1920×1080）：1m 默认 列表 138 行 = 图标 125 + 溢出 13；5m 列表 500 行 = 图标 427 + 溢出 73（不含 Older Alarms 162）；1m 向前滚动到 50% 列表 81 行 = 图标 81 + 溢出 0；滚动到最早 列表 1 行 = 图标 1；>| 回到当前时间后 列表 138 行 = 125 + 13；1m + Priority Hide Selected (WARNING) 列表 42 行 = 42 + 0；5m + Unit Hide Unselected (HTR-4410) 列表 85 行 = 75 + 10。各情况下列表中的报警 ID 均属于时间轴当前画出的集合。截图 16。 |
| R10.2 | 按时间排序，最新在最上面 | 已完成 | `liveAlarms` 按 `activeTime` 降序排列。 |
| R10.3 | 9 列：Ack、Date/Time、Unit、Module/Parameter、Description、Type、Message、Help、Priority | 已完成 | 9 列按手册默认顺序 `Ack, Date/Time, Unit, Module/Parameter, Description, Type, Message, Help, Priority` 展示（已同步更新 `config/system-settings.json` 与 `js/app.js` / `js/bundle.js`）；忽略旧首选项列序且 Reset User Preferences 恢复新默认顺序与列宽；HTTP 与 `file://` 均已验证。 |
| R10.4 | 显示/隐藏并重新排列报警列表的列（仅改变显示字段与排列，不增删报警记录） | 已完成（第三阶段，按 uysa 列优先级决定修改） | 仅限手册 9 列，至少保留 1 列。右键列头菜单只列出系统设置允许显示的列；系统设置中取消勾选的列不在菜单中，用户不能重新显示。在允许的列中，用户可隐藏、重新显示并拖拽调整左右顺序，保存在用户首选项中。系统设置列变化后按新系统设置显示并清除用户之前的显示/隐藏调整。Reset User Preferences 恢复系统设置中的列和默认顺序。截图 `21_01`–`21_07`。 |
| R10.5 | 系统级设置中选择显示哪些列 | 已完成（第三阶段扩展对话框） | 可通过 `config/system-settings.json` 或 Application Settings → Alarms 页的 Alarm List Columns 勾选（至少保留 1 列），重新加载后生效。系统设置优先：取消勾选的列（例如 Message，分别通过配置文件和对话框验证）不在列表中显示，也不在右键列头菜单中列出，旧用户首选项不能将其恢复显示。 |
| R10.6 | 列表保持完整，选中的高亮 | 已完成 | 按 uysa 对 C10 的解释：“完整”指选中某些报警时列表不缩减、只高亮，不是包含时间范围之外的报警。列表内容按 R10.1 限于当前时间轴范围；选中列表行、图标或溢出图标时列表行数不变，只高亮。选中的报警离开当前范围（如向前滚动）后，其选中状态被取消，避免工具栏 Alarm Help 对列表中看不到的报警可用。 |

## 9. 工具栏、状态横幅与状态栏（R12）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R12.1–R12.2 | 顶部工具栏及实时视图相关按钮 | 已完成 | 已含：11 档容器时间间隔、`>|`、确认报警（disabled）、面板/主控制/详细画面（预留 disabled）、Alarm Help（单选时可用）、移除筛选、重置用户首选项、应用设置（三阶段 disabled）、Activation History（二阶段 disabled）、深浅主题切换、帮助（保留位置 disabled）、以及演示用 `Open Excel...`。不含硬件状态汇总（D13）和事件服务器按钮（二阶段/D17）。 |
| R12.3–R12.4, R12.7 | 过滤时显示状态横幅与 `Clear all filters`，右侧 `X` 可关闭、条件再满足时重现 | 已完成 | Chrome 实测过滤时显示、点 `X` 关闭、新增/变更过滤时重现（截图 03）。 |
| R12.5–R12.6 | 历史视图横幅与 1000 条上限提示 | 已完成（第二阶段） | 见下方第二阶段清单。 |
| R12.8–R12.9 | 状态栏：报警总数、未确认数、时间跨度、容器间隔、Connected to Demo Data、用户名、当前日期时间 | 已完成 | 实测：`Total Alarms: 662 | Unacknowledged: [404] | Time Span: 00:38:00 | Container Time Interval: 00:01:00 | Connected to Demo Data | User name: OPERATOR | 12/21/2026 12:00:00 PM`。 |

## 10. 限制与刷新（R15）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R15.1, R15.3 | 实时视图最多显示 500 条，超限不删除数据 | 已完成 | 实测 5m 下时间轴 500 条、Older Alarms 162 条，总数保持 662。 |
| R15.2 | 历史视图最多 1000 个图标 | 已完成（第二阶段） | 所示时段内最多画 1000 个最新激活图标，超出部分计入 Older Alarms 且横幅提示。 |
| R15.4–R15.5 | 三区域与特征统计每 5 秒同步/计算一次 | 已完成 | `setInterval(syncTick, 5000)` + 数据源 5 秒轮询。 |
| R15.6 | 多选时右键仅“确认报警”且不可用 | 已完成 | 已验证（截图 06）。 |
| R15.7 | 搁置、抑制、停用报警不显示 | 已完成 | 20 条全部隐藏。 |

## 11. 非功能要求（R16）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R16.1–R16.2 | H5 浏览器应用，Chrome 可打开，从头开发不复用旧原型 | 已完成 | 原生 HTML/CSS/JS + 本地 SheetJS，零框架构建依赖，Chrome 运行 0 控制台错误。 |
| R16.3, R16.6 | 1920×1080 为主，最低 1280×1024，窗口自适应 | 已完成 | 1920×1080 与 1280×1024 均实测无页面溢出及横向滚动；报警列表 9 列默认总宽调整为 967px，在 1280×1024（容器宽 1037px）下全部 9 列含 Help 与 Priority 完整可见，用户手动调宽仍持久化并在重置首选项后恢复默认（截图 17_min_res_1280x1024_light / 17_min_res_1280x1024_dark）。 |
| R16.4 | 布局、图标、交互与手册一致 | 已完成 | 沿用 CHM 图标与操作逻辑。 |
| R16.7 | 界面全英文 | 已完成 | 主界面与 Alarm Help 假页面均无中文。 |

---

## 已确认的问题

1. **报警列表显示范围（R10.1）**：uysa 已决定列表只显示时间轴当前范围内被画出的报警（含溢出图标后的报警），不含 Older/Newer Alarms；已按此修改并验证。
2. **R7.6 与 R10.4**：uysa 已同意放到第三阶段。

## 说明

- 状态栏 Total Alarms 按 uysa 要求保持现状：统计全部可见报警（无筛选时 662），不改为列表行数。特征筛选生效时，它统计筛选后的可见报警（如 Priority Hide Selected (WARNING) 后为 232，Unit Hide Unselected (HTR-4410) 后为 92）。


---

# 第二阶段需求核对清单（控制操作列表、事件计数图标、激活历史视图）

| 编号 | 要求摘要 | 状态 | 说明与验证依据 |
|---|---|---|---|
| R11.1–R11.4 | 控制操作列表只显示 DOWNLOAD / CHANGE，不含报警确认，数据来自 OperatorActions | 已完成 | 加载全部 426 条（CHANGE 343、DOWNLOAD 83），显示当前时间轴跨度内的操作（1m=49、5m=165、15m=210），按时间降序排列。 |
| R11.5 | 9 列：Date/Time, Area, Node, Unit, Module, Module Description, Parameter, User, Change | 已完成 | 顺序完全一致；1280×1024 下全部 9 列完整可见无横向滚动（截图 `18_phase2_1280x1024_light.png`）。 |
| R11.6, R5.3 | 控制操作列表列宽可调、列可拖拽重排，持久化并支持重置首选项 | 已完成 | 已实测列重排持久化与 Reset User Preferences 恢复默认。 |
| R11.7, R5.2, R5.4 | 控制操作列表默认隐藏，可固定显示，滑块调大小 | 已完成 | 默认隐藏；点击底部标签固定显示，双列表同时显示时提供中间水平滑块调整比例（截图 `18_control_actions_shown_1920x1080.png`）。 |
| R11.8 | 标题显示 "Control Actions (Demo Data)" | 已完成 | 标题栏与底部标签均为 "Control Actions (Demo Data)"。 |
| R11.2, A4 | 操作记录查询接口预留 | 已完成 | `js/data/datasource.js` 中 `ExcelAlarmSource.getOperatorActions(start, end)` 实现按时间段查询，`OpcUaPushAlarmSource` 预留同名接口。 |
| R6.10 | 容器顶部事件计数图标、随间隔重分配、点击高亮并滚至顶部 | 已完成 | 位于 `#tl-top`，与下方溢出图标 0 碰撞；1m 实测 03:48Z=11、02:45Z=9、01:30Z=11、03:22–03:26Z=4/1/5/3/4；切换 5m/15m 正常重分配（和=165/210）；隐藏时点击图标临时展开列表并高亮滚动至首行（截图 `18_event_count_icons_1m.png`、`18_event_count_clicked_highlight.png`）。 |
| R8.6–R8.7, R6.8 | 单击特征子项/溢出图标时高亮控制操作列表中“对应事件”并置顶分组排序 | 已完成 | 按 uysa 决定采用**方案 A（同模块匹配）**：`action.Module`（非空）等于报警 `ModuleParameter` 中 `/` 前的模块名（或 `SourceName`），不加时间窗口、不回退单元级匹配。**注：此规则为演示阶段约定规则，对接真实数据时再确认。** R8.7 高亮事件集中排在控制操作列表顶部（组内从新到旧），其余从新到旧排在下方，取消选中恢复时间序；列表隐藏时临时展开不改默认隐藏偏好。实测：Unit HTR-4410 15/49（1m）、29/165（5m）；Priority CRITICAL 15/49（1m）、38/165（5m）；03:35Z 溢出图标 3/49（1m，对应被选中的 13 条溢出报警，而非整个容器全部 39 条报警）。截图：`19_ruleA_unit_htr4410.png`、`19_ruleA_priority_critical.png`、`19_ruleA_overflow_0335.png`、`19_r87_grouped_order.png`、`19_r87_cleared_order.png`。 |
| R4.5–R4.7, R7.9, R15.2 | 激活历史视图：只画 Transition=Active（含自动确认），不表示状态、无确认勾不变暗，最多 1000 个图标 | 已完成 | 从 `HistoryAlarms` 读取 1,629 条 Active（含 65 条 AutoAcknowledged=TRUE & Acked=TRUE）。搁置/抑制/停用过滤由 `config/system-settings.json` 中 `historyHideShelvedSuppressedOos` 控制（默认 `true`，共 1,609 条；设为 `false` 共 1,629 条）。15m 跨度下均触发 1,000 上限（1,050/1,070 → 绘制 1,000，其余计入 Older Alarms）。 |
| R4.8 | 历史视图背景变色并显示时钟水印 | 已完成 | 浅色/深色主题均有独立历史背景色与居中时钟水印；深色主题水印已加深至 `rgba(175, 212, 255, 0.28)`，轮廓清晰且不盖过报警图标，浅色主题不变（截图 `18_history_view_light_1920x1080.png`、`19_dark_history_watermark.png`）。 |
| R4.9, A3 | 历史查询接口预留（OPC UA Part 11 HA） | 已完成 | `js/data/datasource.js` 中 `ExcelAlarmSource.getHistoryEvents(start, end)` 实现按时间段查询，`OpcUaPushAlarmSource` 预留同名接口。 |
| R4.10, R12.2 | 历史视图不提供确认报警，画面跳转预留，Alarm Help 可用，无硬件汇总 | 已完成 | 历史视图隐藏工具栏确认按钮，右键菜单无 Acknowledge 项，Alarm Help 可打开演示页。 |
| R4.12 | 进入历史视图沿用实时视图时间范围和容器间隔，可向前滚动至 2026-12-18 | 已完成 | 实测进入沿用 1m，向前滚动至 2026-12-19 正常显示历史激活与操作记录。 |
| R4.13–R4.15, R12.3, R12.5–R12.7 | 工具栏 Activation History 同窗切换、横幅提示与超 1000 条提示、Return to updating view 返回 | 已完成 | 同窗切换无弹窗；横幅显示 "This is not an updating view." 及超 1000 条提示和 "Return to updating view" 按钮；再次点击 Activation History 按钮也可返回（截图 `18_history_over_1000_banner.png`、`18_returned_to_live_view.png`）。 |


## 13. 第三阶段：系统级设置与用户首选项（R13）

| 需求编号 | 需求要点 | 状态 | 说明 / 实测结果 |
|---|---|---|---|
| R13.1–R13.3 | 系统级设置（配置文件 + Application Settings 对话框覆盖层，重新加载后生效） | 已完成 | `config/system-settings.json` 为正式来源；对话框保存为浏览器本地覆盖层（`alarmMosaic.systemSettingsOverlay.v1`），重新加载后生效；提供 Restore from Config File；若配置文件被修改，重新加载时自动丢弃旧覆盖层并以修改后的配置文件为准；`file://` 模式使用内置默认配置且对话框可用。 |
| R13.2 (1) | 是否允许在本应用中确认报警 | 已完成（演示禁用） | 在 Alarms 页显示并可保存，但本期确认功能仍禁用，不起实际作用。 |
| R13.2 (2) | 未确认报警是否闪烁（R7.6） | 已完成 | 默认不闪烁；开启并重新加载后，实时视图 1m 下 75/125 个时间轴图标及 83/138 行列表 Ack 图标闪烁，历史视图 0 个闪烁。 |
| R13.2 (3) | 各优先级的报警图标（R7.7） | 已完成 | 72 个 OOB 图标已拆分至 `assets/icons/oob/`；默认保持 R7.5 图标；自定义图标支持活动已确认勾与不活动未确认变暗（浅色/深色主题均验证）。 |
| R13.2 (4) | 报警列表显示哪些列（R10.5） | 已完成 | 仅限手册 9 列，至少保留 1 列（对话框与右键菜单均做保护）。 |
| R13.2 (5) | 特征筛选区域显示哪些特征（R8.12） | 已完成 | Alarm Characteristics 页 7 项勾选；取消勾选 Classification 与 Display 后，面板仅显示其余 5 项，Total Alarms 仍为 662、1m 列表仍为 138 行。 |
| R13.4–R13.6 | 用户首选项本地持久化与 Reset User Preferences | 已完成 | 逐项核对 R13.5 表（容器时间间隔、结束日期时间、事件服务器节点、深色/浅色主题、特征面板布局、时间轴布局、报警列表布局、控制操作面板布局、两表列宽与列序），关闭重开均保留，Reset 后全部恢复默认；“应用打开时所在的显示器”不做。 |


## 第三阶段补充：列显示优先级（uysa 决定）

系统设置优先于用户的列显示/隐藏调整。系统设置取消勾选的列不在右键列头菜单中列出，用户不能重新显示；在系统设置允许的列中，用户可以隐藏、重新显示和调整左右顺序，并保存在用户首选项中；系统设置列变化时按新系统设置显示并清除用户之前的显示/隐藏调整；系统设置至少保留 1 列；Reset User Preferences 恢复系统设置中的列和默认顺序。自定义图标状态显示方式已获 uysa 同意，未改动。


## 第三阶段补充：系统重新允许显示的列的插入位置（uysa 决定）

系统设置只管显示哪些列，列顺序属于用户首选项；系统设置的列变化时保留用户调整过的顺序。系统重新允许显示的列按默认顺序插回：放在当前顺序中“默认顺序里排在它前面且当前正在显示”的最后一列之后；没有这样的列时放在最前面；多列同时重新允许时按默认顺序依次插入。实测：示例（Message 重新允许）结果为 `Ack, Date/Time, Priority, Unit, Module/Parameter, Description, Message, Help`（配置文件与对话框两种方式一致）；Ack 重新允许后位于最前面；Ack、Unit、Message 同时重新允许后为 `Ack, Priority, DateTime, Unit, Help, ModuleParameter, Description, Type, Message`。截图 `22_*`。


## 第三阶段补充：重新出现的列统一按默认顺序插回（uysa 决定）

系统重新允许显示的列、因系统设置变化而恢复显示的用户隐藏列、用户通过右键列头重新显示的列，都按默认顺序插回：放在当前顺序中“默认顺序里排在它前面且当前正在显示”的最后一列之后；没有这样的列时放在最前面。用户调整过的其他列顺序保留。实测：用户隐藏 Type、系统关闭 Message、再重新允许 Message 后为 `Ack, Date/Time, Priority, Unit, Module/Parameter, Description, Type, Message, Help`（配置文件与对话框一致）；Priority 移到 Unit 前、隐藏 Unit 再重新显示后为 `Ack, Date/Time, Unit, Priority, Module/Parameter, Description, Type, Message, Help`。系统列变化时清除的用户显示/隐藏调整不会在系统列设置改回时再次生效。截图 `23_*`。
