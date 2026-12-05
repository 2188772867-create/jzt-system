# 记者团综合管理系统（静态版）

单文件 HTML 应用，无构建步骤，可直接部署到任意静态托管。

## Cloudflare Pages 部署设置

| 项目 | 填写 |
| --- | --- |
| Framework preset | None |
| Build command | 留空 |
| Build output directory | `/`（或 `/` 即仓库根目录） |
| Root directory | 留空 |

## 说明

- 页面为单文件，所有 CSS / JS 内联，无需 npm 安装或打包。
- 业务数据通过云端键值接口同步（已允许跨域），两个网址共用同一份数据。
- 附件（图片、PDF）仍保存在各自浏览器本地，不随网址迁移。
- 首次部署后可在 Cloudflare Pages 里绑定自定义域名。