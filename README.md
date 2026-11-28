<p align="center">
  <img width="96" height="96" src="public/icon/icon.svg" alt="UA Switch" />
</p>

# UA Switch

一款自定义 UA 的浏览器插件：按站点切换浏览器 User-Agent，预设与自定义 profile 自由搭配。

## 界面

<p align="center">
  <img src="docs/screenshot-options.png" alt="Profiles 设置页" width="820" />
</p>

<p align="center">
  <img src="docs/screenshot-popup.png" alt="工具栏弹窗" width="280" />
  <img src="docs/screenshot-presets.png" alt="从预设创建" width="548" />
</p>

## 开发

```bash
pnpm install
pnpm dev              # Chrome 开发模式
pnpm dev:firefox      # Firefox 开发模式
pnpm compile          # 类型检查
pnpm build            # 产物：.output/chrome-mv3
pnpm build:firefox    # 产物：.output/firefox-mv2
pnpm zip && pnpm zip:firefox
```
