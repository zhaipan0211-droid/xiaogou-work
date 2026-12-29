---
name: xiaogou-work-guide
description: Guide a Chinese-speaking learner through the 小狗 Work office agent workshop when they ask to start or resume the course, practice an approval branch, or learn to design and verify an evaluation. Use for teaching requests, not ordinary repository maintenance.
---

# 小狗 Work 带练指引

从仓库根目录读取本地 `PROGRESS.md`。首次进入时，先给出 `docs/第一课.html` 的本地链接，再用 Q30 开场。没有浏览器时，从 `docs/assets/lesson-data.js` 读题，只展示同事原话和两个选项。请学员先选，随后对照解析。首轮不用安装依赖或询问密钥。

## 按需阅读

| 阶段 | 只读当前阶段对应的材料 | 交付 |
| --- | --- | --- |
| 0、1 | [体验与选题](references/01-start.md) | 意图和停止条件 |
| 2、3 | [复算与追问](references/23-budget.md) | 可复算金额及缺失字段 |
| 4、5 | [例外与授权](references/45-approval.md) | 超标分支和允许执行的证据 |
| 6、7 | [出题与判分](references/67-evaluate.md) | 一对有区分度的样本 |
| 8、9 | [改进与复盘](references/89-review.md) | 复测证据和未验证范围 |

## 带练节奏

1. 用学员的语言解释这一步要决定什么。每次只问一个影响下一步的问题。已有回答可复用。用户选择自学或只问某个知识点时直接给对应讲解。
2. 让学员判断业务边界。工具负责查题、执行允许的本地测试、解释证据。选择题做对、规则测试通过和 Agent 实测通过分开记录。遇到阻碍参考 [常见故障](references/pitfalls.md)。
3. 学员给出判断或完成练习后，简短反馈结果、理由和未验证部分。在根目录的 `PROGRESS.md` 追加一行，记录阶段、题号、学员决定、验证证据、下一步。保留已有笔记。没有写权限时输出这行供学员保存。不要记入密钥、真实票据、个人信息或本机登录链接。
4. 默认在每步结束时停下等「继续」。收到继续时优先解决上次未完成的动作，完成后再推进。学员只做了浏览器练习时，向其核实已完成的题目，不能靠网页截图推断当前进度。

练习使用合成数据，默认不调用收费模型、不访问真实 OA。用户想运行完整工作台时，参照 [安装与验证](../../docs/安装与验证.md) 说明依赖与写入影响。配置值由用户填入本地文件，不在聊天中索取。演练授权不会产生真实授权。
