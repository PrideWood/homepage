# Homepage

复古个人主页，当前已经包含 Vercel Functions 风格的本地 API。

## 用 Markdown 更新工具箱

工具箱可以读取笔记仓库里的一篇 Markdown。保存笔记并通过原有同步流程推送到 GitHub 后，重新打开首页即可读取更新。仅配置读取权限时，首页的工具列表缓存 5 分钟。

- 笔记路径为 `quartz-content/01_Project/我的工具箱.md`，格式见 [Markdown 模板](toolbox.example.md)。
- 保留「做过」「在做」「想做」三个二级标题，分区可以为空。每个工具用一个三级标题，同一分区的工具名须唯一。
- 简介、链接、标签、日期均可省略，标签用逗号分隔，日期格式为 `YYYY-MM-DD`。多行简介的续行缩进至少两个空格。
- 在分区间移动整段可更改状态。网页的默认排序仍按日期从新到旧，同日期的工具按笔记顺序展示。
- 可在切换数据源前从现有公开接口导出笔记。导出会跳过未发布的记录。

```sh
node scripts/export-toolbox.mjs https://dacnote.com/api/entries > 工具箱导出.md
```

确认笔记已经推送到 GitHub 后，在 Vercel 的 Production 环境设置以下变量，并部署一次首页：

| 变量 | 值 |
| --- | --- |
| `TOOLBOX_GITHUB_REPOSITORY` | `PrideWood/quartz-content` |
| `TOOLBOX_GITHUB_PATH` | `01_Project/我的工具箱.md` |
| `TOOLBOX_GITHUB_REF` | `main`，留空时读取仓库默认分支 |
| `TOOLBOX_GITHUB_TOKEN` | 私有仓库需要，只授予目标仓库的 Contents 读取权限 |
| `TOOLBOX_GITHUB_WRITE_TOKEN` | 可选。授予目标仓库的 Contents 读写权限，让站长从网页编辑笔记 |

启用写入后，站长在首页新增、修改、移动、删除和排序工具的操作会提交到同一篇笔记。首页保存前会核对 GitHub 上的文件版本。如果笔记已更新，页面会提示重新加载。若从网页保存后继续在 Obsidian 编辑，先把 GitHub 的最新提交同步到本地。

只配置读取权限时，工具列表可浏览，站长仍可修改个人资料。日常笔记更新无需重新部署首页，也无需配置 Baserow。清空两个 Markdown 来源变量并重新部署即可切回 Baserow。

## 本地开发

不要使用 `python3 -m http.server` 启动。这个项目需要同时运行静态页面和 `/api/*` 函数。

第一次启动前：

```sh
cp .env.example .env
npm install
```

把 `.env` 中的 Markdown 或 Baserow 来源配置填好，个人资料编辑需要 owner 配置。启动：

```sh
npm run local
```

默认访问：

```text
http://localhost:3000
```

`npm run local` 会执行 `vercel dev --local --listen 3000`。这里使用 `--local` 是为了避免读取远端 Vercel Project Settings 中可能配置过的 Development Command，从而避免递归调用。

## Baserow 模式和 owner 环境变量

- `BASEROW_ENTRIES_TABLE_ID`: Baserow entries 表 id
- `BASEROW_TOKEN`: 服务端使用的 Baserow token
- `OWNER_PASSWORD`: owner 登录密码
- `OWNER_SESSION_SECRET`: session cookie 签名密钥，建议使用长随机字符串

可选环境变量：

- `BASEROW_API_BASE_URL`: Baserow API 地址，默认 `https://api.baserow.io/api`
- `BASEROW_FIELD_TITLE`: 标题字段名，默认 `title`
- `BASEROW_FIELD_DESCRIPTION`: 描述字段名，默认 `description`
- `BASEROW_FIELD_SECTION`: 分区字段名，默认 `section`
- `BASEROW_FIELD_DATE`: 日期字段名，默认 `date`
- `BASEROW_FIELD_TAGS`: 标签字段名，默认 `tags`
- `BASEROW_FIELD_LINK`: 链接字段名，默认 `link`
- `BASEROW_FIELD_SORT_ORDER`: 排序字段名，默认 `sort_order`
- `BASEROW_FIELD_IS_PUBLISHED`: 发布字段名，默认 `is_published`
- `BASEROW_FIELD_TYPE_TAGS`: 标签字段类型，默认 `text`

## API

- `GET /api/entries`: 公开读取记录
- `POST /api/entries`: owner-only 新增记录
- `PATCH /api/entries`: owner-only 更新记录
- `DELETE /api/entries?id=<row_id>`: owner-only 删除记录
- `POST /api/login`: owner 登录
- `GET /api/session`: 查询当前是否 owner
- `POST /api/logout`: owner 退出

## 部署前检查

push 到 GitHub 前确认：

- `.env` 不要提交，只提交 `.env.example`
- `.vercel` 不要提交
- `node_modules/` 不要提交
- 前端配置文件中不要出现真实 Baserow token 或 owner 密码

使用 Baserow 模式时，在 Vercel 后台填写以下变量：

- `BASEROW_ENTRIES_TABLE_ID`
- `BASEROW_TOKEN`
- `OWNER_PASSWORD`
- `OWNER_SESSION_SECRET`

部署完成后优先测试：

1. 游客打开首页能读取记录。
2. 游客看不到“新增记录”和编辑/删除/排序控件。
3. 游客直接请求写接口会返回 401。
4. 点击“编辑”后用 owner 密码登录成功。
5. owner 可以新增、编辑、删除记录，刷新后以 Baserow 数据为准。
