# Alarm Mosaic 演示数据说明

- 数据文件：`demo-data/alarm_demo_data.xlsx`（三个工作表：LiveAlarms、HistoryAlarms、OperatorActions）
- 生成脚本：`demo-data/generate_demo_data.py`（固定随机种子，重复运行结果相同）
- 校验脚本：`demo-data/validate_demo_data.py`（检查列名、格式、取值范围、状态组合、两表一致性，并输出各场景数量）
- 重新生成：`cd demo-data && python3 generate_demo_data.py && python3 validate_demo_data.py`

## 1. 演示基准时间与时间范围

- **演示基准时间（"当前时间"）：2026-12-21T04:00:00.000Z**（北京时间 2026-12-21 12:00）。所有事件都早于该时间。
- 主时间段：基准时间前 4 小时，即 2026-12-21T00:00Z ～ 04:00Z。
- LiveAlarms 的 ActiveTime：2026-12-20T21:30:07.199Z ～ 2026-12-21T03:58:56.293Z（含 5 条持续 4 小时以上的老报警）。
- HistoryAlarms 与 OperatorActions 另外向前延伸约 3 天，用于测试历史视图向前滚动：最早 2026-12-18T04:12Z，最晚 2026-12-21T03:59:26Z。
- 所有时间为 ISO 8601 UTC、带毫秒，例如 `2026-12-21T03:58:56.293Z`，在 Excel 中以文本保存。布尔值为 TRUE/FALSE。所有数据值为英文。

## 2. 各工作表行数

| 工作表 | 行数（不含表头） | 说明 |
|---|---|---|
| LiveAlarms | 682 | 当前快照，每条报警一行；其中可见 662 条，应隐藏 20 条 |
| HistoryAlarms | 3861 | 每个事件一行，共 1629 条报警（AlarmId）；Active 1629、Acknowledged 1147、ReturnToNormal 1085 |
| OperatorActions | 426 | CHANGE 343、DOWNLOAD 83；不含报警确认 |

## 3. LiveAlarms 场景

**优先级（按 D23 分档）**

| 优先级 | 全部 | 可见 |
|---|---|---|
| Critical（667–1000） | 118 | 113 |
| Warning（334–666） | 440 | 430 |
| Advisory（1–333） | 124 | 119 |

**状态**

| 状态（Active / Acked） | 全部 | 可见 |
|---|---|---|
| 活动未确认（TRUE / FALSE） | 279 | 273 |
| 活动已确认（TRUE / TRUE） | 265 | 258 |
| 未活动未确认（FALSE / FALSE） | 138 | 131 |
| 未活动已确认 | 0（按 R4.17 不出现在实时快照中） | 0 |

三种优先级 × 三种状态共 9 种组合都有数据（可见数据中最少的一组为 Critical / 未活动未确认，21 条）。

**严重度边界值（均为可见报警）**

| Severity | 条数 | AlarmId |
|---|---|---|
| 1 | 1 | ALM-00713 |
| 333 | 2 | ALM-00952、ALM-01376 |
| 334 | 3 | ALM-00816、ALM-00971、ALM-01252 |
| 666 | 2 | ALM-00941、ALM-01228 |
| 667 | 2 | ALM-01064、ALM-01268 |
| 1000 | 1 | ALM-01289 |

**500 条显示上限 / Older Alarms（D5）**
- 可见报警 662 条 > 500。按 ActiveTime 从新到旧，第 500 条的 ActiveTime 为 2026-12-21T01:10:35.391Z；更早的 162 条可见报警应只计入 Older Alarms（其中 Critical 41、Warning 90、Advisory 31，未确认 99）。

**搁置 / 抑制 / 停用（D20，应不显示）：共 20 条**
- Shelved = TRUE：9 条（其中 1 条同时 Suppressed = TRUE，ALM-01219）
- Suppressed = TRUE：7 条（含上面那条）
- OutOfService = TRUE：5 条
- 这 20 条分布在三种状态中；如果应用错误地把它们显示出来，可见数会变成 682。

**报警洪流**
- 场景：加热炉 HTR-4410 燃料气总管跳闸，03:20:00 ～ 03:22:53Z（基准时间前约 40～37 分钟）内大量相关报警。
- 该窗口内 LiveAlarms 有 59 条（HTR-4410 35、BOILER-1 11、RX-2100 6、DIST-3100 5，另有 2 条背景报警），其中专门生成的洪流报警 56 条：活动未确认 31、活动已确认 18、未活动未确认 7。
- HistoryAlarms 中该窗口共有 76 次激活（含之后已结束的 12 条相关报警）。
- 洪流后操作员响应：03:21:54 ～ 03:26:51Z 有 16 条操作（切 MAN、改 OUT、下装）。

**容器溢出**
- 默认容器间隔 1 分钟。03:35Z 这一分钟有 39 条可见报警，02:25Z 这一分钟有 33 条，用于测试容器顶部的溢出图标及双击缩小间隔。

**特征取值（LiveAlarms）**
- PlantArea（6）：HEATER_AREA 185、REACTION_AREA 131、UTILITIES 111、SEPARATION_AREA 106、TANK_FARM 94、WASTEWATER 55
- Unit（11）：HTR-4410 95、BOILER-1 90、RX-2100 68、UTIL-AIR 65、RX-2200 63、TK-1100 62、DIST-3100 62、WW-5100 55、UTIL-CW 46、DIST-3200 44、LOAD-1200 32
- Display（11）：与 Unit 一一对应，如 HTR4410_OVERVIEW、RX2100_REACTOR
- Classification（5）：Process 486、Environmental 102、Safety 54、Equipment 35、System 5
- AlarmType（12）：LO 181、HI 166、LO LO 88、HI HI 72、DEV HI 45、DEV LO 34、BAD PV 32、DISC 28、CMD DO 24、TRIP 7、COMM 3、FAILED 2
- SourceName：一般为模块位号（如 TI-1352A），共 343 个不同值；安全联锁逻辑为 "SIS Logic"（6），硬件节点为 "Hardware"（5）
- HasAlarmHelp：TRUE 390、FALSE 292
- Quality：Good 576、Uncertain 49、Bad 32（BAD PV 报警）、空 25
- AutoAcknowledged = TRUE：14 条（均为活动已确认）
- OperatorAreas：多数为所属区域；79 条为两个区域（用分号分隔，如 `HEATER_AREA;UTILITIES`）；53 条为空

**空的建议字段（LiveAlarms）**：Description 60、ChangeFromNormal 40、Quality 25、OperatorAreas 53。未确认的报警 AckTime 为空（417 条）。

## 4. HistoryAlarms 场景

- 每条报警一个 AlarmId，同一次报警的各事件共用该 AlarmId；AlarmId 按激活时间顺序编号。
- 事件序列：
  - Active → Acknowledged → ReturnToNormal：616 条
  - Active → ReturnToNormal → Acknowledged：280 条
  - Active → Acknowledged：251 条（仍活动已确认）
  - Active → ReturnToNormal：189 条（未活动未确认，含自动确认后恢复的）
  - 仅 Active：293 条（仍活动未确认）
- 自动确认：65 条报警 AutoAcknowledged = TRUE（共 116 个事件）。自动确认的报警在激活事件上即 Acked = TRUE、AckTime = ActiveTime，没有单独的 Acknowledged 事件。
- 与 LiveAlarms 一致：682 个 LiveAlarms 的 AlarmId 全部出现在历史中，且其最后一条历史事件与 LiveAlarms 对应行完全相同；其余 947 条报警已结束（未活动已确认），只出现在历史中。
- 主时间段（最近 4 小时）内有 1019 次激活，略多于历史视图 1000 个图标的上限，可用于测试"已达到最大显示数量"提示。
- 更早的历史中另有一次洪流：2026-12-19T15:00 ～ 15:04Z，RX-2200 / UTIL-CW 冷却水故障，47 次激活。
- 按日期的激活次数：12-18 158、12-19 246、12-20 206、12-21 1019。

## 5. OperatorActions 场景

- 只有 CHANGE 和 DOWNLOAD，没有报警确认。
- CHANGE 示例：SP `96 -> 101 degC`、`23 -> 28 %`，MODE `AUTO -> MAN`，OUT `50 -> 30 %`，GAIN、RESET、阀门/泵的 SP_D `OPEN -> CLOSED`、`RUN -> STOP`。DOWNLOAD 的 Parameter 为 MCOMMAND，Change 为 `Download`。
- 时间聚集（用于测试容器顶部的事件计数图标），均在 1 分钟内：
  - 01:30Z：11 条
  - 02:45Z：9 条
  - 03:48Z：11 条
  - 洪流响应：03:21 ～ 03:26Z 共 16 条
- 最近 4 小时 190 条，其余分布在前 3 天。
- 空的建议字段：Node 12 条、ModuleDescription 15 条。

## 6. 假设

1. LiveAlarms 中每行的 EventId、Time、Transition 取该报警最近一次事件，与 HistoryAlarms 中该报警的最后一条事件一致。
2. 自动确认报警：激活事件本身即为已确认（ACT/ACK），Transition 仍写 Active，Acked = TRUE。
3. AlarmId 表示"一次报警发生"（从激活到结束）。同一 ModuleParameter 再次报警时使用新的 AlarmId；同一 ModuleParameter 的多次发生在时间上不重叠。
4. 一个 AlarmId 只对应一次激活，没有"再次激活"事件。
5. Shelved / Suppressed / OutOfService 表示报警当前的状态，同一报警的各历史事件上取值相同（字段中没有搁置等变化的事件类型）。
6. 已结束的报警（未活动已确认）不放在 LiveAlarms 中。
7. 历史数据向前延伸约 3 天：按更新后的要求，主时间段为基准时间前后几小时；延伸部分用于满足最初要求中的"跨多天，便于历史滚动"。
8. SourceName 使用位号（与字段需求中的示例 TI-HTR4413A 一致）；安全逻辑和硬件来源使用 "SIS Logic"、"Hardware"。
9. 位号采用 TI-1352A 这类编号形式，没有使用示例中的单元前缀（HTR4413A）。

## 7. 校验结果

`validate_demo_data.py` 结果：通过，0 个错误。检查内容：
- 工作表名和列名、列顺序与字段需求第 2、3 节完全一致；
- 时间格式、布尔类型、Severity 为 1–1000 的整数；
- Transition、EventType、Quality 取值合法；
- 必需字段不为空；数据值中没有中文；
- LiveAlarms 中 AlarmId 和 ModuleParameter 不重复，没有"未活动已确认"的行，Transition 与状态一致；
- 历史事件序列合法，Active 事件的 Time = ActiveTime，AckTime 与确认事件一致；
- LiveAlarms 与 HistoryAlarms 的 AlarmId 和最后状态一致；历史中未结束的报警都在 LiveAlarms 中；
- OperatorActions 只有 DOWNLOAD / CHANGE。
