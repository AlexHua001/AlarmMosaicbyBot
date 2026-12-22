# Alarm Mosaic 复刻 —— 第一、二、三阶段：实时视图 + 控制操作与激活历史视图 + 系统级设置与用户首选项

依据《需求文档 v2.0》第 18 节“MVP：实时视图”开发。浏览器应用（H5），界面全部英文，从头开发，未使用旧原型代码。

## 1. 启动并在 Chrome 中打开

需要：Python 3（只用标准库，不用安装其他软件）和 Chrome。Excel 解析库 SheetJS 已放在 app/vendor/ 中，运行时不需要联网。

**Linux / macOS**

    cd /workspace/alarmmosaic/app
    ./start.sh            # 默认端口 8080；./start.sh 9000 可换端口

**Windows**

    双击 start.bat

**或者手动启动**

    cd /workspace/alarmmosaic/app
    python3 tools/server.py 8080

然后在 Chrome 地址栏输入：

    http://localhost:8080/

### 为什么要用本地小服务器
浏览器出于安全原因不允许网页直接读取本地文件。tools/server.py 是一个很小的静态服务器（Python 标准库），负责：
- 提供 app 目录下的网页文件；
- 提供 /api/datasource，告诉应用应该读取哪个 Excel；
- 以只读方式提供 ../demo-data/ 下的文件。

**备用方式（直接双击 index.html / file:// 打开）：** Chrome 出于安全限制不允许 file:// 页面使用 ES 模块或自动读取本地文件。本应用已内置兼容脚本 `js/bundle.js`（由 `tools/build_bundle.sh` 生成）和默认配置（含演示基准时间 `2026-12-21T04:00:00.000Z`）。直接双击 `index.html` 打开后，点击右上角的 **Open Excel...** 手动选择 `alarm_demo_data.xlsx` 即可正常使用，并自动应用演示基准时间（不会产生控制台错误）。修改 `js/app.js` 或 `js/data/datasource.js` 后请运行 `sh tools/build_bundle.sh` 更新打包脚本。

## 2. 数据文件

读取顺序：
1. ../demo-data/alarm_demo_data.xlsx（数据测试同事制作的演示数据）——存在时优先使用；
2. 不存在时使用 app/sample/alarm_demo_data.xlsx（开发用样例，由 tools/make_sample_data.py 生成）。

工具栏右侧会显示当前使用的是哪个文件。也可以用网址参数指定文件，例如：
http://localhost:8080/?data=sample/alarm_demo_data.xlsx

读取全部三个工作表：LiveAlarms（实时视图）、HistoryAlarms（激活历史视图，仅绘制 Transition = Active 事件）和 OperatorActions（控制操作列表与时间轴事件计数图标，仅显示 DOWNLOAD 和 CHANGE 事件）。
支持的格式：布尔值 TRUE/FALSE（Excel 布尔或文本）、ISO 8601 时间文本（带毫秒和时区）、Excel 日期序列号。

### 演示“当前时间”
demo-data 的演示基准时间是 2026-12-21T04:00:00.000Z（北京时间 12:00）。配置文件 config/system-settings.json 中：

    "demoReferenceTime": "2026-12-21T04:00:00.000Z",
    "demoTimeMode": "auto"

- demoTimeMode = "auto"（默认）：加载 demo-data 文件时，把“当前时间”固定在 demoReferenceTime，时间轴不随真实时间走动；加载开发样例时使用真实时间。
- "reference"：总是固定在 demoReferenceTime。
- "asis"：使用真实时间，数据时间不变。
- "shift"：把所有数据时间平移，使最新报警出现在当前时间前 10 秒。

网址参数可临时覆盖：?time=asis、?time=shift、?time=reference、?ref=2026-12-21T04:00:00.000Z

数据文件每 5 秒重新读取一次（与三个区域的 5 秒同步一致），修改 Excel 后页面会自动更新。

## 3. 目录结构

    app/
      index.html              主页面
      alarm-help.html         演示用的英文 Alarm Help 页面
      css/app.css             样式（浅色 / 深色主题）
      js/app.js               界面与交互
      js/bundle.js            file:// 模式兼容打包脚本（由 tools/build_bundle.sh 生成）
      js/data/datasource.js   数据层（独立）：Excel 读取、字段标准化、预留 OPC UA 推送接口
      config/system-settings.json  系统级设置与演示时间设置（管理员修改，R13.3）
      assets/icons/           手册中的图标（“未活动未确认”图标已去掉浅色底，便于深色主题显示）
      vendor/                 SheetJS（xlsx.full.min.js）
      sample/                 开发用样例数据
      tools/server.py         本地静态服务器
      tools/make_sample_data.py 生成开发样例
      tools/build_bundle.sh   重新生成 js/bundle.js
      REQUIREMENTS_CHECKLIST.md 第一阶段（MVP）需求核对清单
      tests/capture_screenshots.py 用无头 Chrome 截图并检查控制台错误
      screenshots-review/     检查用截图
      start.sh / start.bat

## 4. 数据层与将来的 OPC UA 接口

界面只通过数据源接口获取数据：
- getCurrentAlarms()：启动时取回当前报警（相当于 OPC UA 的 ConditionRefresh，A1）；
- subscribe(listener)：接收 snapshot（整体刷新）或 update（增量 upserts / removed，对应实时推送 A2）；
- getHistoryEvents()、getOperatorActions()：第二阶段使用。

js/data/datasource.js 中的 OpcUaPushAlarmSource 是预留给 OPC UA 第 9 部分（Alarms & Conditions）实时推送的位置。浏览器不能直接连接 OPC UA，将来需要服务器端网关转发（R14.17）。接入时实现该类，并在 app.js 中替换 ExcelAlarmSource 即可，界面不用改。

## 5. 主要操作（与手册一致）
- 工具栏选择容器时间间隔（1s … 4h），>| 回到当前时间；底部滚动条可向前查看更早的时间。
- 报警列表只显示时间轴当前展示时间范围内画出的报警（含溢出图标后面的报警），不含 Older/Newer Alarms；滚动时间轴、按 >|、改变间隔或筛选时列表随之变化。状态栏 Total Alarms 统计全部可见报警。
- 单击报警图标或列表行：选中该报警；Ctrl+单击多选；在图上拖出矩形框选；单击空白处取消选择。
- 鼠标悬停在图标上：显示模块/参数、Change From Normal Value、时间、Age。
- 在选中的报警上右键：Acknowledge Alarm(s)（显示但不可用）、Control/Faceplate/Detail Display...（预留，不可用）、Alarm Help...（打开演示页面）。多选时只显示 Acknowledge Alarm(s)（不可用）。
- 特征筛选区域：单击特征名展开；单击子项高亮具有该特征的报警；右键子项 Hide Selected / Hide Unselected；右键特征名 Show All；有过滤时显示状态横幅和 Clear all filters。
- 溢出图标：单击选中被遮住的报警；双击缩小容器时间间隔。
- 面板标题上的图钉可隐藏特征筛选区域或报警列表；拖动分隔条调整大小；拖动列标题边缘调整列宽。
- 深色/浅色切换、重置用户首选项；首选项保存在浏览器本地（R13.6）。

## 6. 检查
    /workspace/.pwvenv/bin/python tests/capture_screenshots.py
（需要 playwright；也可以用任何安装了 playwright 的 Python 运行。）截图保存在 screenshots-review/。


## 第二阶段新增功能（控制操作列表、事件计数图标、激活历史视图）

1. **控制操作列表（Control Actions (Demo Data)）**：
   - 默认隐藏，可点击底部标签 `Control Actions (Demo Data)` 固定显示，使用中间滑块调整与报警列表的高度比例。
   - 列为 `Date/Time, Area, Node, Unit, Module, Module Description, Parameter, User, Change`，支持列宽调整与列头拖拽重排，保存于用户首选项并可通过重置首选项恢复默认。
   - 与报警列表保持一致，仅显示当前时间轴时间跨度内的控制操作，按时间降序排列。
2. **事件计数图标**：
   - 时间轴每个容器顶部显示该时段内的控制操作数量（仅数量 > 0 时显示），改变容器间隔时自动重分配。
   - 单击图标高亮对应控制操作并至少将首条高亮行滚动到列表顶部；若控制操作列表当前隐藏，会临时展开以便查看高亮（不改变用户的固定首选项）。
3. **激活历史视图与视图切换**：
   - 点击工具栏 **Activation History** 按钮在同一窗口内切换至激活历史视图（背景变色并显示时钟水印），沿用当前时间范围与容器间隔，可向前滚动至 2026-12-18。
   - 仅绘制 `Transition = Active` 激活事件（含自动确认报警），图标仅标记发生时间，无状态/确认勾/变暗。
   - 所示时间段内最多绘制 1,000 个最新激活图标；超过 1,000 条时状态横幅提示已达最大显示数量，其余计入 Older Alarms。
   - 点击状态横幅中的 **Return to updating view** 或再次点击 **Activation History** 按钮返回实时视图。
   - 按 D20 约定，历史视图同样隐藏搁置/抑制/停用报警（`config/system-settings.json` 中 `"historyHideShelvedSuppressedOos": true`，15m 间隔下 1,050 条触发 1,000 条上限演示）。
4. **“对应事件”高亮与分组排序（R8.6、R8.7、R6.8）**：
   - 采用**方案 A（同模块匹配）**：当操作记录的 `Module`（非空）等于报警 `ModuleParameter` 中 `/` 前的模块名（或报警的 `SourceName`）时判定为对应事件；模块名为空的操作不对应任何报警；不加时间窗口，也不回退到单元级匹配。**注意：方案 A 为演示阶段的约定规则，待对接真实数据源后再最终确认。**
   - 单击左侧特征筛选子项（R8.6）或单击时间轴溢出图标（R6.8）时，控制操作列表中对应事件高亮并集中排在列表顶部（组内按时间从新到旧），其余事件按时间从新到旧排在下方（R8.7）；取消选中（点击空白图表、再次点击该子项、按 Escape 或改选其他报警/事件图标）后恢复原时间降序。
   - 若触发时控制操作列表处于隐藏状态，将临时展开以展示高亮结果，不改变默认隐藏的用户首选项。


## 第三阶段新增功能（系统级设置、用户首选项、列显示/隐藏与重排、闪烁与自定义图标）

1. **系统级设置：配置文件与 Application Settings 对话框（R13.1–R13.3、R13.2 五项）**：
   - `config/system-settings.json` 仍是系统级设置的正式来源，由管理员修改，刷新后生效。
   - 点击工具栏的 **Application Settings**（齿轮图标）可打开设置对话框（布局参照 DeltaV 手册）：
     - **Alarms** 页：允许在本应用中确认报警（显示此项，但本期确认入口仍禁用，无实际作用）、未确认报警图标闪烁（R7.6）、各优先级报警图标（R7.7）、报警列表显示的列（R10.5，至少保留 1 列）。
     - **Alarm Characteristics** 页：7 种特征（Priority、Type、Plant Area、Unit、Classification、Source、Displays）的显示勾选（R8.12）；取消勾选仅从左侧特征面板隐藏，不隐藏任何报警。
   - **配置文件与浏览器覆盖层规则**：
     - 在设置对话框中点击 **OK** 后，修改会保存在浏览器本地（`localStorage` 键 `alarmMosaic.systemSettingsOverlay.v1`）作为覆盖层，并附带当时 `config/system-settings.json` 内容指纹；**重新加载页面后生效**（与手册“重启后生效”一致）。
     - 对话框提供 **Restore from Config File** 按钮，可清除浏览器覆盖层并恢复为配置文件设置（重新加载后生效）。
     - 若之后管理员修改了 `config/system-settings.json`，页面重新加载时检测到文件指纹变化，将**以修改后的配置文件为准，并自动丢弃旧的浏览器覆盖层**。
     - 通过 `file://` 打开时无法读取配置文件，应用使用内置默认配置，对话框依然可用（按钮显示 **Restore Built-in Defaults**，覆盖层同样在重新加载后生效）。
2. **未确认报警闪烁（R7.6）**：
   - 默认不闪烁（`blinkUnacknowledged: false`）。开启后，仅在实时视图中对未确认报警（包括活动未确认与不活动未确认）应用闪烁效果；激活历史视图中的图标仅标记发生时间，不闪烁。
3. **自定义优先级图标（R7.7）**：
   - 已将 DeltaV 手册图标库 `chm/OOB_icons.png` 拆分为 72 个透明背景独立图标，存放于 `assets/icons/oob/oob_01.png`–`oob_72.png`（原图亦保留于 `assets/icons/oob/OOB_icons.png`）。
   - 默认保持 R7.5 图标样式。为任意优先级选定自定义图标后：活动未确认按原色显示；活动已确认在图标上叠加带白边黑勾以清晰标识确认状态；不活动未确认降低饱和度与不透明度以体现变暗状态（浅色与深色主题均清晰可辨）。激活历史视图仅显示激活样式，无确认勾与变暗。
4. **报警列表列的显示/隐藏与左右重排（R10.4、R10.5）**：
   - 仅限手册中的 9 列（`Ack, Date/Time, Unit, Module/Parameter, Description, Type, Message, Help, Priority`），且至少保留 1 列。
   - **重要说明**：此功能只控制报警列表显示哪些字段列以及列的左右排列顺序，绝不增加、删除或修改任何报警记录。
   - 操作方式：拖动报警列表列头可调整列的左右顺序；右键单击任意列头可勾选显示或隐藏各列，或选择 **Reset Columns to System Default**。
   - **与系统级设置的优先级关系（uysa 决定：系统设置优先）**：系统级设置（配置文件 `alarmListColumns` 或 Application Settings 对话框，重新加载后生效）决定允许显示的列。系统设置中取消勾选的列不会出现在报警列表列头的右键菜单中，用户也无法重新显示这些列；即使旧的用户首选项中保存过这些列处于显示状态，也不会因此重新显示。在系统设置允许显示的列中，用户可以通过右键列头隐藏或重新显示列，并拖动列头调整左右顺序，这些调整保存在用户首选项中。系统设置中的列一旦变化，就按新的系统设置显示，并清除用户之前对列显示和隐藏的调整。系统设置至少保留 1 列。点击 **Reset User Preferences** 恢复为系统设置中的列和默认顺序。列的显示、隐藏和重排只改变显示的字段及其排列，不会增加、删除或修改任何报警记录。
   - **系统重新允许显示的列的位置（uysa 决定）**：系统设置只管显示哪些列，不管列顺序；列顺序属于用户首选项。系统设置的列发生变化时，保留用户调整过的顺序。系统重新允许显示的列不会加在最后，而是按默认顺序（Ack、Date/Time、Unit、Module/Parameter、Description、Type、Message、Help、Priority）插回：在当前顺序中，找到默认顺序里排在它前面、并且当前正在显示的最后一列，放在这一列后面；如果前面没有这样的列，就放在最前面。多列同时重新允许时，按默认顺序依次插入，这些列之间也符合默认顺序。
   - **重新出现的列统一按默认顺序插回（uysa 决定）**：凡是重新出现的列，不论是系统重新允许显示的列、因系统设置变化而恢复显示的用户隐藏列，还是用户通过右键列头重新显示的列，都按上面同一条默认顺序规则插回它应在的位置，不再加在最后；用户调整过的其他列顺序继续保留。系统设置的列发生变化时，会清除用户之前的显示/隐藏调整，并且这些旧调整不会在系统列设置以后改回原样时再次生效。
5. **用户首选项（R13.4–R13.6）**：
   - 逐项支持 R13.5 表的各项用户首选项并在关闭/重新打开后保留（“应用打开时所在的显示器”不做）：容器时间间隔（默认 `1m`）、结束日期时间（默认当前时间）、事件服务器节点（默认 `Local (Demo Data)`，点击状态栏服务器名称可切换）、深色/浅色主题（默认浅色）、特征筛选面板布局（大小与固定/隐藏，默认固定）、时间轴面板布局（固定）、报警列表布局（大小与固定/隐藏，默认固定）、控制操作面板布局（大小与固定/隐藏，默认隐藏）、报警列表与控制操作列表列宽及列序。
   - 点击工具栏 **Reset user preferences** 可将上述全部用户首选项恢复为系统默认值。
