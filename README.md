# 小狗 Work · Synora

面向中文办公流程的 Agent 项目。工作台支持制度问答、出差申请、差旅报销、请假、审批进度查询、撤回和费用分析。仓库同时包含用于复现业务分支的 Promptfoo 评测工具。

当前候选版为 **3.1**。本项目使用课堂模拟业务场景。请在隔离环境中体验，提交和撤回可能改变所连接 OA 的实际数据。已知限制见 [3.1 版本说明](Yunfan-Work-3.1/版本说明.md)。

## 先做离线检查

在 macOS 上使用 Node.js 24 和 npm，在仓库根目录执行以下命令。安装依赖需要联网，离线测试无需模型密钥或 OA 账号。

```sh
npm ci --prefix "Yunfan-Work-2.0/运行版"
node setup.mjs
npm test --prefix "Yunfan-Work-3.1/运行版"
node "Yunfan-Work-3.1/运行版/scripts/sync-prompt.mjs" --check
```

3.0 与 3.1 共用 2.0 的依赖和参考表单。初始化脚本创建本地依赖链接、空白配置模板与空白特殊排班表，保留已有文件。

## 启动 3.1 工作台

1. 单独安装 DeepSeek Harness **0.3.0-rc.1**。如果安装在 `/Applications/DeepSeek Harness.app`，运行 `node setup.mjs` 即可创建本地链接。也可将应用放在 `Yunfan-Work-1.0/.runtime/DeepSeek Harness.app`。仓库不分发第三方应用。
2. 将 [空白配置模板](config.example) 复制为 `Yunfan-Work-3.0/运行版/yunfan.env`，填写自己的模型密钥、兼容的 OA 与知识库地址和对应密钥。3.1 优先使用自己运行目录的同名配置，其次读取 3.0 配置。评测工具也会读取 3.0 配置。接口约定见 [模拟业务接口](Yunfan-Work-2.0/reference/interfaces.md)。
3. 在访达双击 `启动小狗Work-3.1.command`，保留终端窗口。首次启动需要联网安装知识库插件。工作台仅监听本机 3093 端口。按 Control+C 停止服务。

[工作台用法](Yunfan-Work-3.1/Synora%20使用说明.md) · [工作日历](Yunfan-Work-3.1/工作日历说明.md) · [系统提示词](Yunfan-Work-3.1/运行版/system-prompt.md) · [技能目录](Yunfan-Work-3.1/运行版/home/skills)

工作台显示名称为“小狗 Work”。模拟题使用“小狗科技有限公司”。若本地保留了 `Yunfan-Work-2.0/reference/organization.json`，启动时会按其中的 `company` 核对发票抬头。该文件仅保存在本地，不随仓库发布。请按 OA 的真实主体核实票面信息。

## 评测

[100 道评测题](promptfoo-eval/v22/评测集.jsonl) 与 [500 项评分依据](promptfoo-eval/v22/500项评分依据.csv) 覆盖正常、边界、缺信息和安全约束等场景。可先校验题库和评分逻辑。

```sh
npm ci --prefix promptfoo-eval
YUNFAN_EVAL_RUNTIME=3.1 node promptfoo-eval/v22/verify.mjs
```

真实模型评测会产生 API 费用。部分复盘工具依赖本地历史批次，公开仓库不含原始运行记录、会话、私有地址、密钥及评测截图。历史文档中的本地报告链接仅在保留相应记录的工作区有效。

## 目录

| 目录 | 内容 |
| --- | --- |
| Yunfan-Work-3.1 | 当前候选版、工作台插件、业务工具和回归测试 |
| Yunfan-Work-3.0 | 对照版本及配置读取路径 |
| Yunfan-Work-2.0 | 共享依赖、模拟表单、示例统计与基础版本 |
| promptfoo-eval | 题库、检查规则、模拟办公环境与评测工作台 |
| outputs/01a27881 | 旧版题源与模拟附件，供题库生成脚本使用 |
| yunfan-work-web | 独立的静态介绍页和视觉素材 |
