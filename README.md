# 圣诞雪境 · Christmas snowscape

![圣诞雪境：深色窗面右下角由香槟金光点组成的圣诞树，细雪飘落](docs/preview.svg)

给 DeepSeek Harness 的圣诞夜色装饰插件：全窗三层景深飘雪，右下角一棵由香槟金与冷杉青光点组成、
缓慢转动的圣诞树。

A quiet Christmas night for DeepSeek Harness: three depths of falling snow
across the whole window, and a slowly turning tree of starlight in the
lower-right corner.

## 安装 / Install

在 DSH 的 **插件 → 添加插件（Plugins → Add plugin）** 中输入本仓库地址：

```
https://github.com/yuexi0107/dsh-christmas-snowscape
```

也可以在 **添加插件** 中选择本地目录（这个仓库的根目录），或把仓库克隆到本地后选择它。
安装后在插件列表中启用 **圣诞雪境 / Christmas snowscape** 即可，无需重启。

## 使用 / Use

- 输入框右侧的胶囊会显示 **隐藏圣诞雪境 / 显示圣诞雪境**，点击即可隐藏或恢复。
- **设置 → 通用 → 圣诞雪境** 有同一个开关。
- 开关状态保存在 `localStorage` 的 `dsh.christmas-snowscape.v1`。

画面全部在本地 Canvas 绘制：不读写会话内容、不发网络请求，canvas 是 `pointer-events: none`。
`prefers-reduced-motion: reduce` 时显示一张静帧；窗口右侧留白不足时只保留飘雪。标签页隐藏时暂停。

To remove the plugin, turn its bundle off in **Plugins** or uninstall it.

## 兼容 / Compatibility

Built and verified with **DeepSeek Harness 0.3.0-rc.3**, desktop profile, Web client.
No dependencies, no build step, no telemetry.

## Credits

The two-spiral tree geometry is adapted from
[anvaka/atree](https://github.com/anvaka/atree) (MIT) — `theta → (x, y, z)`
points, perspective projection, and even arc-length sampling. See
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Palette and composition references (ideas only, no code copied):
[moleculemmeng020425/christmas-tree](https://github.com/moleculemmeng020425/christmas-tree) (MIT),
[Timo8848/gesture-Christmas_tree-3d_with_photo](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo) (MIT),
[cahilfoley/react-snowfall](https://github.com/cahilfoley/react-snowfall) (MIT),
[hcodes/snowflakes](https://github.com/hcodes/snowflakes),
[scottschiller/Snowstorm](https://github.com/scottschiller/Snowstorm).

All other code in this package is original. License: [MIT](LICENSE).
