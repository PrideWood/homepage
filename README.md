# Homepage

复古个人主页，当前已经包含 Vercel Functions 风格的本地 API。

## 本地开发

不要使用 `python3 -m http.server` 启动。这个项目需要同时运行静态页面和 `/api/*` 函数。

第一次启动前：

```sh
cp .env.example .env
npm install
```

把 `.env` 中的 Baserow 和 owner 配置填好，然后启动：

```sh
npm run local
```

默认访问：

```text
http://localhost:3000
```

`npm run local` 会执行 `vercel dev --local --listen 3000`。这里使用 `--local` 是为了避免读取远端 Vercel Project Settings 中可能配置过的 Development Command，从而避免递归调用。

## 必需环境变量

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

Vercel 后台至少需要填写：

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
