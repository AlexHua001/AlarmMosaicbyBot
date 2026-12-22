# Alarm Mosaic 复刻 / Alarm Mosaic Replica (H5 Demo)

一个在 Chrome 中打开的 H5 浏览器应用，复刻 Emerson DeltaV Alarm Mosaic 的报警显示界面，界面全部为英文，方便操作员保持 DeltaV 的使用习惯。包含第一至第三阶段的功能，演示数据来自 Excel 文件。

An H5 browser app that runs in Chrome and replicates the alarm display of Emerson DeltaV Alarm Mosaic. The UI is entirely in English so operators can keep their DeltaV habits. It includes the features of phases 1–3 and uses demo data from Excel files.

> 演示“当前时间”固定为 **2026-12-21 12:00（北京时间，UTC+8）**，即 `2026-12-21T04:00:00.000Z`，时间轴不会随真实时间走动。
> The demo "current time" is fixed at **2026-12-21 12:00 (Beijing time, UTC+8)** = `2026-12-21T04:00:00.000Z`; the timeline does not move with real time.

## 目录结构 / Layout

```
app/         应用程序 / the application (index.html, js/, css/, assets/, config/, vendor/, sample/, tools/, start.sh, start.bat)
demo-data/   演示数据 / demo data (alarm_demo_data.xlsx and its generator/validator scripts)
_upload_tmp/ 二进制文件的临时上传包（见下文）/ temporary upload package of the binary files (see below)
```

详细说明见 `app/README.md`（中文）和 `demo-data/README.md`。
See `app/README.md` (Chinese) and `demo-data/README.md` for details.

## 还原二进制文件 / Restore the binary files

`app/assets/icons/` 下的 96 个 PNG 图标和 3 个 Excel 文件（`demo-data/alarm_demo_data.xlsx`、`app/sample/alarm_demo_data.xlsx`、`app/sample/alarm_demo_data_flood.xlsx`）以 base64 分块形式存放在 `_upload_tmp/` 中。另外，`app/vendor/xlsx.full.min.js` 和 `app/start.bat` 虽然已作为文本上传，但上传时内容被改动（前者中的 HTML 实体（如引号实体）被解码，后者的 Windows 换行 CRLF 变成了 LF），所以这两个文件的原始版本也放进了同一个压缩包，解压后会覆盖为原样。压缩包共 101 个文件。首次使用前，在仓库根目录执行：

The 96 PNG icons under `app/assets/icons/` and the 3 Excel files (`demo-data/alarm_demo_data.xlsx`, `app/sample/alarm_demo_data.xlsx`, `app/sample/alarm_demo_data_flood.xlsx`) are stored as split base64 chunks in `_upload_tmp/`. In addition, `app/vendor/xlsx.full.min.js` and `app/start.bat` were uploaded as text but were altered in transit (HTML entities (such as the entity for a quote character) were decoded in the former, and CRLF line endings became LF in the latter), so their original versions are included in the same archive and overwrite the altered copies when extracted. The archive holds 101 files in total. Before first use, run from the repository root:

```sh
# macOS
cat _upload_tmp/binaries.tar.gz.b64.part* | base64 -D | tar -xzf -
# Linux
cat _upload_tmp/binaries.tar.gz.b64.part* | base64 -d | tar -xzf -
# 校验 / verify
shasum -a 256 -c _upload_tmp/manifest.sha256     # macOS
sha256sum -c _upload_tmp/manifest.sha256         # Linux
```

Windows（PowerShell）/ Windows (PowerShell):

```powershell
$b64 = (Get-ChildItem _upload_tmp\binaries.tar.gz.b64.part* | Sort-Object Name | ForEach-Object { Get-Content $_.FullName -Raw }) -join ''
[IO.File]::WriteAllBytes("$PWD\binaries.tar.gz", [Convert]::FromBase64String($b64))
tar -xzf binaries.tar.gz
```

`demo-data/alarm_demo_data.xlsx` 的 MD5 应为 `395413d85894e860f2b4aa37a6663daa`。
The MD5 of `demo-data/alarm_demo_data.xlsx` should be `395413d85894e860f2b4aa37a6663daa`.

## 运行 / How to run

需要 Python 3 和 Chrome，不需要联网。/ Requires Python 3 and Chrome; no internet connection is needed.

**macOS / Linux**

```sh
cd app
sh start.sh          # 默认端口 8080 / default port 8080; sh start.sh 9000 可换端口 / to use another port
```

然后在 Chrome 打开 / then open in Chrome: `http://localhost:8080/`

**Windows**

双击 `app\start.bat`，然后在 Chrome 打开 `http://localhost:8080/`。
Double-click `app\start.bat`, then open `http://localhost:8080/` in Chrome.

**直接打开（file://）/ Open directly (file://)**

用 Chrome 直接打开 `app/index.html`，点击右上角 **Open Excel...**，选择 `demo-data/alarm_demo_data.xlsx`。
Open `app/index.html` directly in Chrome, click **Open Excel...** at the top right, and choose `demo-data/alarm_demo_data.xlsx`.

通过本地服务器打开时，优先读取 `demo-data/alarm_demo_data.xlsx`。/ When served by the local server, `demo-data/alarm_demo_data.xlsx` is used first.

## 功能 / Features

**第一阶段 / Phase 1 – 实时视图 / live (updating) view**
- 报警图标显示在时间轴上，最新的在右侧，最多 500 个；容器间隔 1 秒到 4 小时，默认 1 分钟。/ Alarm icons on a time axis, newest on the right, up to 500; container interval 1 s to 4 h, default 1 minute.
- 图标：Critical 红色圆、Warning 黄色上三角、Advisory 紫色下三角；已确认显示对勾，不活动未确认变暗。/ Icons: Critical red circle, Warning yellow up-triangle, Advisory purple down-triangle; acknowledged shows a check, inactive unacknowledged is dimmed.
- 报警列表、特征筛选（7 种特征）、溢出图标、悬停提示、右键菜单、浅色/深色主题。/ Alarm list, characteristic filter (7 traits), overflow icons, hover tooltips, context menus, light/dark themes.
- 搁置、抑制、停用的报警不显示。确认报警按钮显示但不可用，不回写 DCS。/ Shelved, suppressed and out-of-service alarms are not shown. Acknowledge is shown but disabled; nothing is written back to the DCS.

**第二阶段 / Phase 2 – 控制操作与激活历史 / control actions and activation history**
- 控制操作列表（默认隐藏）和时间轴上的事件计数图标。/ Control actions list (hidden by default) and event count icons on the timeline.
- 激活历史视图，最多 1000 个激活事件；可在实时视图与历史视图之间切换。/ Activation History view with up to 1,000 activations; switching between the live and history views.

**第三阶段 / Phase 3 – 设置与用户首选项 / settings and user preferences**
- 系统配置文件 `app/config/system-settings.json` 和 Application Settings 设置对话框。/ System config file `app/config/system-settings.json` and the Application Settings dialog.
- 未确认报警闪烁（默认关闭）。/ Blinking of unacknowledged alarms (off by default).
- 自定义优先级图标。/ Custom priority icons.
- 报警特征值的显示/隐藏。/ Show/hide alarm characteristics.
- 报警列表列的显示、隐藏和左右顺序调整（只改变显示的字段，不改变任何报警记录）。/ Show, hide and reorder the columns (fields) of the alarm list; this only changes displayed fields, never any alarm record.
- 用户首选项的保存与重置。/ Saving and resetting user preferences.
