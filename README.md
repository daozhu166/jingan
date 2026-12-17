# 镜案

短视频和社媒文案工作台。同一套界面有两种用法：浏览器里的网页原型，以及装在 Windows 上的桌面程序。

## 在线原型

原型页面：<https://daozhu166.github.io/jingan/>

仓库放到 GitHub 之后，在仓库 Settings → Pages 里选择 `main` 分支的 `/docs` 目录。`docs/index.html` 就是这个原型。静态资源都用相对地址（`./...`），所以放在网站根目录或 `/jingan/` 这类子路径下都能打开。

网页原型可以：

- 使用预置账号：抖音 35xiaoju、视频号「岛主汉堡研究局」、小红书、X @mzk188、LinkedIn、Facebook、YouTube、Instagram。TikTok 默认关闭。
- 使用已经打进页面的《短视频文案技能库 v2》、《职业画饼师》分析和一批 MIT 许可的 GitHub 技能。来源和星数见 [docs/技能来源.md](docs/技能来源.md)。
- 管理多个模型。每条保存显示名称、服务商或接口、API 密钥和模型名，可以切换。密钥只写在这台浏览器的 `localStorage`，保存后界面只显示末四位。网页文件里没有密钥。点「生成」或「测试连接」时，密钥才会发给所选接口。
- 管理账号、对标账号、技能，以及参考材料。可以粘贴视频链接、口播稿，也可以读取本机的 `.srt`、`.txt`、`.md`。
- 点「演示模式」立刻走完出稿流程，包括「职业画饼师 · 情景短剧」的对白，以及海外账号按语言出稿。演示模式不调用模型，也不发送密钥。
- 点「生成」时，浏览器直接请求所选的 OpenAI 兼容接口。如果服务商不允许网页跨域，页面会写明原因，演示模式仍然可用。

## 本地开发

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
npm run build:pages
npm run test:e2e
```

`npm run dev` 同时打开 Vite 和 Electron。只看网页时，Vite 地址是 `http://127.0.0.1:5173/`。`npm run build:pages` 把网页原型写入 `docs/`。`npm run test:e2e` 会把 `docs/` 挂到本地的 `/jingan/` 路径下，用无头浏览器点完全部页面。

## Windows 桌面版

安装和日常用法见 [docs/安装与使用.md](docs/安装与使用.md)。

- 绿色版：`release/Jingan-1.0.0-windows-x64.zip`，解压后运行 `Jingan.exe`。
- 安装版：`release/Jingan-Setup-1.0.0.exe`，装到当前用户的 `%LOCALAPPDATA%\Jingan`。

这两个安装包放在 Git LFS 里，体积超过普通 Git 文件限制。克隆后执行 `git lfs pull`。也可以在本机执行 `scripts/build-windows.sh` 重新打包。桌面版的密钥在 `%APPDATA%\Jingan`，不在安装包里。桌面版同样有「演示模式」，原有的模型生成路径保持不变。

安装包没有代码签名。第一次打开时，Windows SmartScreen 可能提示已保护你的电脑，选择「更多信息」，再选择「仍要运行」。
