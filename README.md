# HumanText（人话实验室）

**HumanText（人话实验室）** 是一款面向自媒体创作者、内容编辑、商业文案工作者和日常写作者的 AI 文章自然化优化平台。

> 核心原则：**保护原文思想，优化表达，而非机械替换词汇。**  
> 本工具仅针对文风特征进行诊断与润色，不提供虚假的 AI 检测概率，也不承诺绕过任何 AI 检测器。

---

## 核心功能

- **双栏极简文字工作台**：支持直接粘贴与 TXT / Markdown 导入导出、字数统计、撤销、重新生成、实时流式输出与一键取消任务。
- **6 种优化模式 & 7 类平台适配**：覆盖轻度润色、深度润色、口语化、深度文章、商业文案与自定义模式；支持通用文章、X / Twitter、小红书、微信公众号、知乎、抖音口播与英文博客的字数/段落/标题/空行/Emoji 精细控制。
- **13 维 AI 文风诊断**：自动识别模板化开头、宏大空话、机械排比、翻译腔、抽象词堆砌、段落均质化等 13 类问题，在原文中精准高亮并给出修改建议。
- **多阶段六步优化引擎**：事实清单抽取 → 表达问题编辑计划 → 结合风格档案润色（支持实时流式输出）→ 机械表达独立复查 → 事实与语义一致性校验 → 输出终稿、逐段对照与 5 维质量评估。超长文章自动启用全文结构规划、分段处理与跨段衔接。
- **个人风格库（9 维可编辑特征）**：支持导入 1–5 篇本人原创文章，提取常用词汇、句长节奏、标点习惯、叙事视角等 9 维可编辑风格档案，不直接复制参考原文。
- **DeepSeek 官方 API 管控台**：支持管理员调整各任务模型路由、API 连通性测试、Token 实测用量统计、美元/人民币费用估算、分钟级限流与单日调用上限保护。

---

## AI 服务架构（仅接入 DeepSeek 官方 API）

本项目所有 AI 能力均已统一迁移至 **DeepSeek 官方 API**（通过官方 OpenAI 兼容 SDK `openai` 在服务端调用），**不接入任何其他模型供应商，也禁止自动回退至其他供应商**。

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| Base URL | `https://api.deepseek.com` | 强制校验官方域名 |
| 主模型（Pro） | `deepseek-v4-pro` | 默认用于深度润色、深度文章、商业文案、自定义润色及个人风格提取 |
| 快速模型（Flash） | `deepseek-flash` | 默认用于 13 维文章诊断、轻度润色、口语化及结构审查 |
| 思考模式 | 默认关闭 | 普通写作任务默认关闭，降低响应延迟与成本；管理员可在设置页按需为深度任务开启 |

管理员可在应用内「设置 → 管理员模型路由策略」中实时调整文章诊断、普通润色、深度润色和个人风格提取所对应的 DeepSeek 模型（仅限官方 `deepseek-flash` / `deepseek-v4-pro`）。

---

## 环境变量配置

复制 `.env.example` 为 `.env.local`（切勿提交 `.env.local` 到版本库）：

```bash
# 必填：DeepSeek 官方 API Key（仅服务端读取，严禁使用 NEXT_PUBLIC_ 前缀）
DEEPSEEK_API_KEY="your_deepseek_api_key"

# 可选：官方接口地址与模型 ID
DEEPSEEK_BASE_URL="https://api.deepseek.com"
DEEPSEEK_PRO_MODEL="deepseek-v4-pro"
DEEPSEEK_FLASH_MODEL="deepseek-flash"

# 可选：限流与单日调用配额保护
DEEPSEEK_RATE_LIMIT_PER_MIN="18"
DEEPSEEK_DAILY_CALL_LIMIT="300"

# 可选：参考估算单价（美元 / 1M Tokens）
DEEPSEEK_PRO_INPUT_USD_PER_1M="0.55"
DEEPSEEK_PRO_OUTPUT_USD_PER_1M="2.19"
DEEPSEEK_FLASH_INPUT_USD_PER_1M="0.14"
DEEPSEEK_FLASH_OUTPUT_USD_PER_1M="0.28"
```

---

## 安全与隐私约定

1. **密钥隔离**：`DEEPSEEK_API_KEY` 仅在 Next.js 服务端 API Routes（`app/api/*`）中读取，前端代码、客户端 Bundle、服务端日志与 Git 仓库均不暴露任何密钥。
2. **输入防护**：所有用户输入在服务端执行长度与格式校验，并通过系统提示隔离边界防止 Prompt 注入。
3. **无明文留存**：服务端不记录完整文章正文，文章历史记录与个人风格档案默认保存在用户本地浏览器 `localStorage` 中，可随时一键清除。
4. **超时、取消与重试**：服务端与前端均通过 `AbortController` 联动取消在途请求，内置请求超时保护、瞬时故障指数退避重试、每分钟滑动窗口限流及单日总调用次数上限。

---

## 本地开发与测试

```bash
# 安装依赖
npm install

# 运行单元测试（分段逻辑、逐段对照、限流与单日配额、DeepSeek 模型路由与费用估算）
npx tsx --test lib/text-utils.test.ts lib/diff.test.ts lib/rate-limit.test.ts lib/config.test.ts

# 代码检查与生产构建
npm run lint
npm run build

# 启动开发服务器（端口 3000）
npm run dev
```
