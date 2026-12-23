# Alarm Mosaic 复刻：实时数据库 / 历史数据库 API 字段需求

> 编写：uysa · 2026-12-21 · 草案，待 Alex 审阅
> 用途：交给数据库 API 提供方，说明 Alarm Mosaic 需要哪些数据。字段按 OPC A&E 数据模型命名，通信面向 OPC UA（实时用第 9 部分 Alarms & Conditions，历史用第 11 部分 Historical Access）。
> 说明文档用中文写给 Alex 看；字段名和取值用英文，与接口一致。

## 1. 接口能力要求

| # | 要求 | 说明 |
|---|---|---|
| A1 | 获取当前报警 | 启动或重新连接时，能一次取回当前所有活动报警，以及已恢复正常但尚未确认的报警 |
| A2 | 实时推送 | 报警发生、确认、恢复正常、搁置、抑制、停用等变化发生时，主动推送给我们 |
| A3 | 按时间段查询历史 | 给定开始时间和结束时间，返回这段时间内的报警事件；结果多时可以分次取 |
| A4 | 按时间段查询操作员操作 | 给定开始时间和结束时间，返回操作员的下装（DOWNLOAD）和修改（CHANGE）操作记录；不包括报警确认 |
| A5 | 时间格式 | 所有时间带毫秒，并标明时区（建议用 UTC，例如 2026-12-21T04:30:15.123Z） |
| A6 | 唯一标识 | 同一条报警的发生、确认、恢复正常事件，能通过同一个报警标识关联起来 |
| A7 | 操作员区域 | 能知道当前操作员负责哪些区域，用于只显示其管辖范围内的报警和操作（可单独提供） |

## 2. 报警字段（实时报警和历史报警共用）

“必需”表示没有这个字段界面就无法正常显示；“建议”表示缺少时对应的列或特征为空。

| 字段名 | 含义 | 取值 / 格式 | 必需程度 | 用在哪里 |
|---|---|---|---|---|
| AlarmId | 报警唯一标识 | 字符串 | 必需 | 关联同一条报警的各次状态变化 |
| EventId | 事件唯一标识 | 字符串 | 必需 | 区分每一次事件 |
| SourceName | 报警来源 | 字符串，如 TI-HTR4413A | 必需 | Source 特征 |
| ModuleParameter | 模块/参数 | 字符串，如 XV-BV2102/DISC_ALM | 必需 | 报警列表 Module/Parameter 列、悬停提示 |
| Description | 描述 | 字符串 | 建议 | 报警列表 Description 列 |
| Message | 报警消息 | 字符串 | 必需 | 报警列表 Message 列 |
| AlarmType | 报警类型 | 如 LO、LO LO、HI、HI HI、BAD PV | 必需 | Type 特征、报警列表 Type 列 |
| Severity | 严重度 | 整数 1–1000 | 必需 | 换算优先级：667–1000 Critical，334–666 Warning，1–333 Advisory |
| ActiveTime | 报警变为活动的时间 | 时间，精确到毫秒 | 必需 | 时间轴定位、报警列表 Date/Time 列 |
| Time | 本次事件发生的时间 | 时间，精确到毫秒 | 必需 | 历史事件排序 |
| Transition | 本次事件的状态变化类型 | Active / Acknowledged / ReturnToNormal | 必需（历史） | 历史视图只画激活事件 |
| Active | 是否活动 | TRUE / FALSE | 必需 | 决定图标状态 |
| Acked | 是否已确认 | TRUE / FALSE | 必需 | 决定图标是否带勾、Ack 列 |
| AckTime | 确认时间 | 时间，可为空 | 建议 | 历史记录 |
| Shelved | 是否搁置 | TRUE / FALSE | 必需 | 为 TRUE 时暂不显示 |
| Suppressed | 是否抑制 | TRUE / FALSE | 必需 | 为 TRUE 时暂不显示 |
| OutOfService | 是否停用 | TRUE / FALSE | 必需 | 为 TRUE 时暂不显示 |
| AutoAcknowledged | 是否为自动确认的报警 | TRUE / FALSE | 建议 | 历史视图判断是否画 ACT/ACK 事件 |
| PlantArea | 工厂区域 | 字符串 | 必需 | Plant Area 特征 |
| Unit | 单元 | 字符串 | 必需 | Unit 特征、报警列表 Unit 列 |
| Classification | 分类 | 字符串，如 Safety、Environmental | 必需 | Classification 特征 |
| Display | 所属画面 | 字符串，画面名称或标识 | 必需 | Display 特征、后期画面联动 |
| HasAlarmHelp | 是否有报警帮助内容 | TRUE / FALSE | 建议 | 报警列表 Help 列图标 |
| ChangeFromNormal | 偏离正常值的描述 | 字符串，如 0 | 建议 | 悬停提示 |
| Quality | 数据质量 | Good / Bad / Uncertain | 建议 | 备用 |
| OperatorAreas | 可见该报警的区域（如适用） | 字符串或列表 | 建议 | 按操作员管辖范围过滤 |

## 3. 操作员操作字段（控制操作列表）

| 字段名 | 含义 | 取值 / 格式 | 必需程度 | 用在哪里 |
|---|---|---|---|---|
| EventId | 事件唯一标识 | 字符串 | 必需 | 区分事件 |
| Time | 操作发生时间 | 时间，精确到毫秒 | 必需 | Date/Time 列、时间轴上的事件计数图标 |
| EventType | 操作类型 | DOWNLOAD / CHANGE | 必需 | 只显示这两类，不显示报警确认 |
| Area | 区域 | 字符串 | 必需 | Area 列 |
| Node | 节点 | 字符串 | 建议 | Node 列 |
| Unit | 单元 | 字符串 | 必需 | Unit 列 |
| Module | 模块 | 字符串 | 必需 | Module 列 |
| ModuleDescription | 模块描述 | 字符串 | 建议 | Module Description 列 |
| Parameter | 参数 | 字符串 | 必需 | Parameter 列 |
| User | 操作用户 | 字符串 | 必需 | User 列 |
| Change | 变更内容 | 字符串，如从 10 改为 12 | 必需 | Change 列 |

## 4. 演示数据

演示用的 Excel 按上面第 2、3 节的字段作为列，分为三个工作表：实时报警、历史报警、操作员操作。这样演示数据的格式和将来真实 API 的格式一致。
