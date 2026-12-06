# 杏栗小窗 iOS App

本轮修复了杏栗在闭眼时切换表现、暂停和回到前台时的跳变。双舞台 Release 已重新安装到 iPhone 17 Pro 模拟器，58 项资源对齐，正常测试构建四项 XCTest 通过。[本次模拟器 App 下载](https://github.com/doyoulikelin-wq/Luis/releases/download/apricot-vtuber-review-20261130/ApricotWindow-VTuber-Simulator.zip) · [四种配准与原生复测](diagnostics/vtuber/review-run/) · [切换前后逐帧图](../skeletal-player/benchmark/vtuber/switch-eyes.png)

「杏栗小窗」在 iPhone 和 iPad 中运行同一套 2D 骨骼播放器。打开 App 即进入杏栗的静息画面。按住头顶或一侧脸颊，滑动、折返，再松手。可以在同一姿势间切换合成、头发、脸部，暂停示范或拖动时间线，并叠加骨骼和触区。[角色和动画实现](../skeletal-player/README.md) · [共享 Xcode 工程](ApricotWindow.xcodeproj/project.pbxproj)

模拟器录屏中可以同时观察鬓发怎样滑过脸颊、手背怎样承力，以及贴在窗沿的指腹。画面来自原生 App 的触摸测试。[播放 App 实际操作](demo.mp4)

当前生产后端优先使用 WebGL 2 做逐像素蒙皮与重采样，就绪前预热真实绘制链，再显示静息图，保留 Canvas 2D 回退。旧版实录的三帧告警已对回原始时间戳。长按后慢揉左右脸，去除触点后录屏首次可测形变由 551/583 ms 降至 235/235 ms。常规短手势三轮里 6/9 段仍在松手时触发时序告警。[短拖与慢拖的原速前后对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/ios-player/diagnostics/) · [逐帧归因与复现](diagnostics/README.md)

## 杏栗分部位播放器

从 App 首页点「用鼠标沿脸颊揉到下巴，查看分部位骨骼」进入 04C2。此页会从安装包加载待机动作，杏栗能自主眨眼、环顾和呼吸。模拟器 UI 测试从这个入口采样角色画面，检查默认会动、关闭「待机动作」后静止，重新开启后恢复。可在 Xcode 运行 `testPartsPortraitIdlesAndCanHoldStill`。[动作实现与实帧验收](../skeletal-player/README.md#从一张原图分部位绑定)

## VTuber 表现

打开「VTuber 表现」可以让杏栗在静息与按稳后继续呼吸和眨眼，摸头或揉脸时改变注视方向。普通触摸和表现模式使用同一张母图。系统启用「减弱动态效果」时会关闭这层动作。[原生三部位录屏与复测](diagnostics/vtuber/README.md) · [理想时钟下的完整开关对照](../skeletal-player/benchmark/vtuber/README.md)

从模拟器终端用 `xcrun simctl launch "$SIMULATOR_UDID" lin.lamd.ApricotWindow -vtuber-on` 可以直接进入演示；`-vtuber-off` 用于基线对照。若 App 已在运行，先退出再传启动参数。

## 全身 VTuber

启动后默认打开「杏栗小窗」。点窗口顶部的「全身 VTuber」可切换到蓝鲸女仆全身舞台，点「杏栗小窗」可返回原角色。两条路线随 App 一起安装，在本机离线加载。

全身舞台使用独立的[网页播放器](../../fullbody-vtuber/player/)。构建阶段收录其 `player/` 目录，宿主从 `apricot://player/fullbody-vtuber/index.html` 打开。自动化复测可使用启动参数 `-fullbody` 直接进入这一页。[路线说明及角色素材](../../fullbody-vtuber/)

iPhone 17 Pro 模拟器（iOS 26.3.1）的 XCTest 已从默认入口切到全身舞台，触发鞠躬、播放问候语、读回字幕并切回杏栗。WebGL 绘制时，随声音响度变化的张口参数在播放中超过 0.12，结束后回到零。包含旧路线在内的四项 UI 测试通过。最终模拟器包校验了 10 项全身资源和原播放器的 48 项资源。实体机 SDK 已完成无签名编译，实体 iPhone 的安装和互动待测。[原生截图](../../fullbody-vtuber/benchmark/ios-stage.png) · [测试与包体校验](../../fullbody-vtuber/benchmark/ios.json)

## Xcode 入口

打开 `ApricotWindow.xcodeproj`，选择共享 scheme `ApricotWindow`。部署目标为 iOS 16.4 及以上，App Bundle ID 是 `lin.lamd.ApricotWindow`。仓库中自带 Xcode 工程，构建时只用 Xcode、系统 rsync 和仓库中的静态资源。

在本目录执行以下命令，可编译 Release 模拟器版本，将 `SIMULATOR_UDID` 设为当前已启动 iPhone 的 UDID。也可以在 Xcode 直接选择模拟器并运行。

```sh
xcrun simctl list devices booted
xcodebuild -project ApricotWindow.xcodeproj -scheme ApricotWindow \
  -configuration Release -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath /tmp/apricot-ios build
xcrun simctl install "$SIMULATOR_UDID" \
  /tmp/apricot-ios/Build/Products/Release-iphonesimulator/ApricotWindow.app
xcrun simctl launch "$SIMULATOR_UDID" lin.lamd.ApricotWindow
```

在实体 iPhone 上运行时，在 Xcode 的 Signing & Capabilities 选择自己的开发者 Team 和可用的 Bundle ID，再选择连接的手机运行。模拟器包和实体机签名包是不同的构建产物。

## 离线加载

构建阶段从相邻的 [网页播放器](../skeletal-player/) 和 [杏栗角色包](../examples/apricot/) 收取生产用 HTML、CSS、JavaScript 模块、JSON、PNG 和展示用视频，沿用仓库相对目录结构放到 App 的 `PlayerAssets`。修改同一份材质、动作或 UI 后重新构建即可。[构建复制清单](embed-player.sh)

UIKit 宿主打开本地入口 `apricot://player/skeletal-player/index.html`。WKWebView 使用自定义 URL scheme 读取安装包，模块导入和 JSON 请求共享同一来源。资源处理器返回对应 MIME，可对视频请求返回部分字节及范围信息。角色绘制、物理响应和触区判定由浏览器版同一套 Canvas 代码计算，每帧在本机完成。网页上的项目导航在 App 内收起，互动和播放控件保留。[宿主](App/AppDelegate.swift) · [本地资源处理器](App/PlayerAssets.swift)

## 复测

```sh
xcodebuild -project ApricotWindow.xcodeproj -scheme ApricotWindow \
  -destination "id=$SIMULATOR_UDID" -parallel-testing-enabled NO \
  -resultBundlePath /tmp/apricot-ui.xcresult test
```

UI 测试由 XCTest 在窗口内实际按住、拖动与抬手，检查播放器接受了哪个触区、画布是否发生变化，以及释放后是否恢复静息。带 `-gesture-probe` 参数的 Debug 测试只读页面状态和缩小的画布，记录实测轨迹。Release 包内仅装生产播放器。[XCTest 源码](UITests/PlayerUITests.swift) · [只读观测脚本](UITests/gesture-probe.js)

本轮使用 Xcode 26.3 构建，并在 iOS 26.3.1 的 iPhone 17 Pro 模拟器通过摸头、左右揉脸、恢复静息、切换三层和播放暂停的端到端操作。另一次 XCTest 从 App 界面展开原速对照，点击播放本地 MP4，从 WKWebView 内的视频元素读回解码画幅和已前进的播放时间。Release 模拟器包同时包含 arm64 和 x86_64 两种架构，另以实体机 SDK 编译了 arm64 目标。当时的两个版本各校验了 45 项播放器资源。加入 GPU 的模拟器版校验了 46 项，本次 VTuber 版连同表现控制器和闭眼补底共校验 48 项，均逐一与仓库比对。实体 iPhone 的签名安装和实际手感仍待真机验证。

录屏指标由实际模拟器输出的 H.264 计算。使用与报告中 SHA-256 匹配的原片、FFmpeg、Python、Pillow 和 NumPy，在本目录运行下列命令。使用新录屏时，从 XCTest 的手势日志和新画幅重新标定时间窗口及角色裁切位置。[7 秒实录](demo.mp4) · [采样区域和各手势结果](simulator-results.json)

```sh
python3 benchmark/analyze-screen.py screen.mov benchmark/gesture-windows.json report.json
```
