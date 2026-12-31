# 贡献指南 (Contributing to School Guide)

感谢你关注并愿意参与 **School Guide（校园智答）** 的建设！无论是反馈问题、补充校园知识库资料、完善文档，还是提交前后端代码与评测用例，我们都非常欢迎。

---

## 1. Issue 提交规范

提交新 Issue 前，请先在仓库 Issues 中搜索是否已有类似问题，避免重复提交。

- **Bug 反馈**：请写明问题现象、最小复现步骤、预期行为、运行环境（操作系统、Python / Node.js 版本、PostgreSQL 版本）以及关键错误日志或截图。
- **功能建议**：请说明使用场景、希望解决的痛点与大致实现思路（例如新检索策略、前端交互优化或知识库解析能力）。
- **知识库或评测数据纠错**：请注明涉及的文件路径（如 `backend/data/raw/` 或 `backend/evals/`）及官方权威依据。

---

## 2. Pull Request 贡献流程

请遵循标准的 Fork & Pull Request 工作流：

1. **Fork 仓库并克隆到本地**：
   ```bash
   git clone https://github.com/<你的用户名>/school-guide.git
   cd school-guide
   git remote add upstream https://github.com/yee211/school-guide.git
   ```
2. **基于最新 `main` 创建特性分支**：
   ```bash
   git checkout main
   git pull upstream main
   git checkout -b feat/your-feature-name   # 或 fix/issue-desc、docs/update-readme
   ```
3. **完成修改并在本地通过验证**（见第 4 节）。
4. **按规范提交并推送分支**：
   ```bash
   git add <修改的文件>
   git commit -m "feat(rag): describe your change clearly"
   git push -u origin feat/your-feature-name
   ```
5. **发起 Pull Request**：
   - 目标分支为 `main`，标题清晰概括本次改动；
   - 在 PR 描述中说明改动背景、核心修改点、本地测试结果，并通过 `Closes #<Issue编号>` 关联对应 Issue；
   - 确保 GitHub Actions 工作流 `Evaluation offline` 全部通过后，等待维护者评审与合并。

---

## 3. 提交信息与分支规范

项目统一采用 **Conventional Commits** 约定式提交格式：`<type>(<scope>): <subject>`。

| 类型 (`type`) | 适用场景 | 示例 |
| :--- | :--- | :--- |
| `feat` | 新增功能 | `feat(frontend): add source citation preview` |
| `fix` | 缺陷修复 | `fix(rag): preserve structured fallback` |
| `refactor` | 代码重构（无行为变化） | `refactor: unify agentic retrieval flow` |
| `docs` | 文档更新 | `docs: add contributing guide` |
| `test` | 补充或调整测试与评测 | `test(eval): add retrieval regression cases` |
| `chore` | 依赖、构建或 CI 维护 | `chore(frontend): upgrade vite dependencies` |

---

## 4. 开发环境与提交前验证

### 4.1 后端离线单元测试与评测校验（与 CI 一致）

无需配置真实云端 API Key，设置离线占位变量后即可运行全套离线回归测试：

```bash
pip install -r requirements.txt
cd backend
python -m unittest \
  scripts.test_agentic_rag \
  scripts.test_answer_requirements \
  scripts.test_query_router \
  scripts.test_knowledge_presets \
  scripts.test_evaluation_contracts \
  scripts.test_bug_regressions
python -m scripts.evaluate_answers
python -m scripts.evaluate_retrieval_ab
```

### 4.2 前端类型检查与构建验证

```bash
cd frontend
npm install
npm run build
```

---

## 5. 代码规范与安全要求

- **代码风格**：后端遵循 PEP 8 与类型注解规范；前端遵循 Vue 3 Composition API 与 TypeScript 严格类型校验，保持最小必要 Diff。
- **严禁提交敏感信息**：切勿将包含真实 `LLM_API_KEY`、数据库密码或私钥的 `.env` 文件纳入版本控制，仅在 `.env.example` 中维护配置模板。
- **许可协议**：向本项目提交的贡献将默认依据仓库根目录的 [MIT License](LICENSE) 进行开源分发。
