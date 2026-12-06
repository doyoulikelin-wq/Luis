# 趴窗角色的 2.5D 动画管线

杏栗的视线按头顶及左右脸三处压姿分配。同一侧换方向揉时，上身跟随幅度会变，视线目标保持相同。复审核对了这条控制链、换模式时的补间，以及单双眼可观测性。[技术细节与冻结门限复算](skeletal-player/benchmark/vtuber/review.md) · [眼部实帧](skeletal-player/benchmark/vtuber/switch-eyes.png) · [两舞台 iOS 复测](ios-player/diagnostics/vtuber/review-run/README.md)

杏栗的分部位版本从 948 × 732 的趴窗附件提取发、脸、眼、嘴和双手。趴窗等待时，她会短暂闭眼，先移动目光，再轻轻偏头，呼吸带动肩颈和发梢。手指按下后可以直接接着这个姿势摸头或揉脸。[待机原速录像](skeletal-player/parts/idle.mp4) · [待机实帧验收](skeletal-player/parts/idle-results.json)

摸头的起手区收在画面上方约 43% 以内，按住头顶时，头发以刘海下缘为支点压低并向两边展开。两侧从外眼角到下颌的揉脸区以双眼中点镜像。按住脸颊或耳旁鬓发，可以沿下颌连续揉到另一边，皮肤、腮红和原画阴影随网格一起移动。每只眼睛按触点距离、压力和实际蒙皮凹陷深度独立收拢，下巴中央保持形状并带动下颊。1,539 个面部受力姿势均在原有眼部收缩幅度内。桌面与窄屏浏览器检查了触区、留白与拖动，并从画布核对了两侧鬓发按下时同侧虹膜的变化。[04C2 制作步骤](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/#step-04C2) · [在线试玩](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/parts/index.html) · [判定区截图](skeletal-player/parts/touch-zones.png) · [连续揉脸实录](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/parts/face-sweep.mp4) · [面部受力基准](skeletal-player/parts/face-contact-results.json) · [复现方法](skeletal-player/README.md#从一张原图分部位绑定)

参考图进入制作工单，动画师或模型按工位交件。角色被按住时在本地连续变形，听到用户开口或设备晃动时从触达前的画面接一段短片。蓝发角色提供两个实际编码的短片，栗发角色杏栗提供可独立检查的 18 层触摸资产。六个模型位置均为 `null`。

[试摸角色并看触区](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/demo.html) · [在同一画布试晃动与语音续片](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/continuation.html) · [示例角色清单](example/character.json) · [模型工位定义与原始出处](models.json)

杏栗增加了可选的 VTuber 表现。按住头顶时视线上移，揉脸时看向受触的一侧；静息和长按时胸肩仍会呼吸，发梢稍后跟随。闭眼沿本角色的睫毛和肤色绘制。[试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?vtuber=on) · [看同手势原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/vtuber/) · [模拟器同手势实测](ios-player/diagnostics/vtuber/README.md)

iOS 端已将旧版揉脸的三个告警追溯到原片，用同源画布与录屏核对手势时序。慢拖三部位合计从每秒 41.4 次更新到 56.1 次；新版常规短手势 6/9 段在松手时仍告警。[观看原速前后对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/ios-player/diagnostics/) · [逐帧归因和运行方法](ios-player/diagnostics/README.md)

同一 iOS App 顶部提供「杏栗小窗」和「全身 VTuber」两个入口。全身路线将三视图中的蓝鲸女仆做成可鞠躬、可随音量开口的正面角色。启动 App 会先进入杏栗。[打开全身舞台](https://doyoulikelin-wq.github.io/Luis/development-paths/fullbody-vtuber/player/) · [查看全身路线](../fullbody-vtuber/README.md)

## 用附件角色直接试摸 2D 骨骼播放器

按住杏栗的发顶向一侧摸，或从鬓边往里揉脸。播放器可在同一帧切换合成、头发和脸部，观察皮肤在发梢下面怎样受压，以及头颈、双肩和手背的跟随。[试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/) · [单看头发](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?layer=hair) · [看发脸分层前后的原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/#comparison) · [实现及实帧验收](skeletal-player/README.md)

## 先看一次完整揉脸与回位

制作这段动作时，先给前发、发影、脸底和睫尾划清像素归属，将补色延伸到刘海和鬓发移开后会露出的皮肤。脸颊局部受压、头颈让位、指腹扣窗分别取权重。验收时在屏幕坐标看外形跳动，在头部坐标比较两颊、下颌、下巴与静息母版。报告记录每次超限发生的时刻和持续时长，便于定位需要返修的画面。[制作工艺](skeletal-player/rigging-workflow.md) · [逐帧矩阵](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/temporal/index.html) · [实验与复现](skeletal-player/benchmark/temporal/README.md) · [浏览器报告](skeletal-player/benchmark/temporal/results/report.json) · [iOS 迁移记录](skeletal-player/benchmark/temporal/results/ios-replay.json)

杏栗用同样的按住、拖动、反向、松手及换侧事件，对比原始和修订权重。影片 2.70 秒可看左颊被推到最深时的纹理。60 Hz 单版本 463 帧中，发生折叠的帧从 100 降至 0，发生强拉伸的帧从 247 降至 0。眼睛、手指和窗沿的标注区域逐像素稳定。另在真实 Cubism Core 5.1.0 中用官方 Mark 验证三路参数的连续网格输出。杏栗的 Cubism 录像与真人自然度待验。[播放影片并定位到指定动作](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/motion-benchmark/) · [库、研究基准与两种运行时的实测](motion-benchmark/README.md) · [试用真实 Cubism 模型](https://kem198.github.io/practice-live2d-cubism-sdk-for-web/CubismSdkForWeb-4-r.7/Samples/TypeScript/Demo/index.html) · [看研究样例的角度扫描](https://bunraku-live2d.github.io/loops/wf_fb_00__AngleX.mp4)

## 完整技术路线与验收顺序

[打开后端对应技术路线](https://8.160.185.134/lamd/tech/backend#tech-back-visual) · [交互流程图、三处触区与逐步证据](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/) · [复现身份交接与动作 benchmark](route/README.md)

先用 `node pipeline.mjs identity examples/apricot/character.json` 核对三份原图，再用 `review` 将最终中性图同匿名评票关联。四张新候选尚无真人票。此前选定的杏栗已有本地分层与 Cubism 两种绑定记录，本轮另以附件制作可交互的 04C 骨骼绑定。本地分层 v0.1.1 的 36 个受测姿势中，网格翻折和强拉伸均为 0，116 项分层检查通过。Live2D 有可编辑的同源 PSD、六参数触摸驱动和导出预检，杏栗原生模型及实屏观感待验。[本地实帧对照](master-image/benchmark/diagnostics/README.md) · [Cubism 交接](live2d/README.md)

## 节点一 · 从一张角色图到趴窗母版

本轮在作者指定的 Codex 出图入口测试 Character Anchor 单图工作流，完整记录旧提示 A、社区身份卡 B 和贴窗纠错 C。先核对眼睛、发束、星夹和三颗雀斑，再量下巴与窗沿的距离。两张 B 虽抓住窗沿，却露出肩胸，下巴距窗沿 59/62 设计像素；C1、C2 分别降至 14/7 像素。六张内置首图及其取景返工分开评分。另以开源 FLUX.2 Klein 4B 在本机固定种子生成三张，纠错图仍露胸针和悬空横杆；已归档推理参数、权重摘要和原图。[看逐图对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/master-image/benchmark/community-test/) · [来源、原始提示与代码](master-image/benchmark/community-test/README.md)

节点一的 benchmark 记录每个生成名额、原生图、统一配准图、实际提示词和独立评票。杏栗 A/B 各 2 次，四张窗沿均在目标带，四张原生取景的头顶余量均偏小。零份真人票，提示词尚待定。旧角色沿常规拖动轨迹时出现可测局部折叠，因此把自然度与此前 116 项像素/交互检查分开记账。[基准与实测](master-image/benchmark/README.md) · [在线匿名审稿](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/master-image/benchmark/pilot/review/) · [动作诊断](master-image/benchmark/diagnostics/README.md)

[节点工艺与可复制的提示词](master-image/README.md)说明怎样锁定身份特征、安排两只手跨过窗沿、给头发与双颊留出局部变形空间，并定义可交给拆层师的中性母版。配套提供[输入示例](master-image/brief.example.json)、[无身份姿势参考图](master-image/pose-guide.png)和[蓝发样角验收标注图](master-image/review-guide.png)。本次校验输入字段、图片尺寸和现有渲染器的可动范围；候选编辑模型仍待同图试产。

## 节点二 · 从定稿到可触摸的独立图层

这次把同一张杏栗母版实际拆为后发、眼、双颊、前发、窗沿与指组等 18 层。三个真实受力点按角色重定，左右手指与窗沿作为固定前景分别合成。常规触摸页能直接读取角色的 `layerBundle`。检验页还可以剥开发束、隐藏虹膜和手、查看补底、切换头 / 左颊 / 右颊的极限姿势。节点验收分别检查复原误差、显露范围、固定像素和故障注入。[输入输出、可选模型与验收标准](layering/README.md) · [在线查看与试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/layering/) · [参考图、提示词与母版测试](examples/apricot/README.md)

## 从参考图到角色包

| 阶段 | 制作输入与操作 | 应交付的内容 |
| --- | --- | --- |
| 构图与身份 | 参考图、角色外观备注、窗台草图。固定视角、纯黑背景、大头、下巴接近窗沿、双手扣边。按原图固定发饰所在侧、脸型、眼形和指尖接触位置。在目标小窗尺寸复看。 | 经选择或人工修整的中性母版 A。示例为 570 × 475 像素、6:5、无损 PNG。记录取景及镜像变换。 |
| 拆层与补底 | 先定谁遮住谁，再描各部件并补出移动后露出的皮肤、眼白或头发。以同一画布注册黑底、后发与脸、眼白/虹膜/眼睑、前发与发饰、窗后手掌、窗沿、窗前指尖。 | 生产设计交付 RGBA 层、遮罩、层序和原画布偏移。中性叠回 A 比对，再用极端眼向、半眨、四方向揉脸查裂缝、黑边和露底。 |
| 定标与触摸 | 分开标示手指能落下的边缘矩形和真正受力的皮肤位置。按住后由设备驱动局部权重，保持两手与窗沿的支点。 | 蓝发样例对合成母版做局部重采样。杏栗样例读取角色专用 RGBA 层、遮罩与权重，再逐层合成。 |
| 制作动作边 | 先从中性 A 制作「晃动→闭眼扶稳→A」与「开口→抬眼聆听→A」。同一事件从别的姿态出发时，需取对应父帧生产另一条边。 | 无音轨 MP4、事件类型、入口图、入口运动状态、出口图、帧率、有效帧数和第一张新动作帧。示例各 24 帧、24 fps，首末回到 A。 |
| 验包与运行 | 用准备好的母版、触区和动作清单封包。检查实际文件、画布、编码、帧数、引用与 SHA-256。浏览器按清单加载素材，进出视频再验解码画面。 | 含 `manifest.json` 与图像/视频的独立目录。资源不全时返回具体错误，制作侧可修复后重跑。 |

`pipeline.mjs plan` 读取参考图并列出工位及空缺输入。`pack` 从已准备的材料开始。蓝发示例的两个视频由现有角色渲染器生成，可用于测播放器和接缝。做第二个角色时，要换母版、重定三个受力点、为新外观重制对应短片，再用同一播放器加载。旧平台的 `luis.character.v1` 与本实验的 `luis.window-animation.v1` 分开版本化。[现有插画渲染器](../../platform/web/window/actor.js) · [烘焙程序](bake-example.mjs) · [原基础角色包](../../platform/contracts/character-package.schema.json)

## 静息时怎样按、摸和揉

![趴窗角色的三个静息触区与实际受力点](touch-zones.png)

原点在角色可见窗口左上，u 向右、v 向下，左右按观看者视角。下表是第一版校准值。图中的矩形表示起手范围，连线末端表示受力点。

| 部位 | 闭区间 (u, v) | 受力中心 (u, v) | 点按 / 持按 → 滑动 |
| --- | --- | --- | --- |
| 头顶 | [0.16, 0.84] × [0, 0.30] | (0.480, 0.310) | 手压在发顶 → 沿指尖摸头 |
| 屏幕左脸 | [0, 0.27] × [0.47, 0.84] | (0.387, 0.813) | 左颊向面心凹入 → 连续揉左脸 |
| 屏幕右脸 | [0.73, 1] × [0.47, 0.84] | (0.632, 0.789) | 右颊向面心凹入 → 连续揉右脸 |

- **按下**。在实际显示画布的 CSS 矩形中求归一化坐标，锁定首指和起始部位。长按持续保持原来的压姿，无定时动作。空区起手滑进脸区也不启动。第二根手指不能抢走第一根。
- **升级到滑动**。设从按下点的净位移为 `d = hypot(dx,dy)`，当 `d ≥ clamp(5, 0.035 × 窗口短边, 12)` CSS px 即进入揉或摸。240 × 200 的窗门槛为 7 px。折返与原地停住都保留该手势直至松手。
- **形成局部体积感**。在 570 × 475 的设计格上，头部初始下压 9，脸颊初始向面心移 10。拖动超出死区的分量经 `tanh` 饱和，头顶额外位移上限为横向 23、纵向 15，脸颊分别为 16、10。渲染时在锚点附近反向取样，边界权重趋零，双线性插值，脸部变形在 v=0.849 前收束。贴近两只手和窗沿处的像素保持原位。
- **释放与交接**。正常松手后用 180 ms 回到中性；回弹期间换侧，先接住上屏的姿势，再用 90 ms 混入新压姿。减少动态效果模式立即落到目标姿势。系统取消、丢失指针捕获与页面离开时释放接触所有权。生产端需用实体屏复核遮挡、边缘传感器与系统侧滑手势。

`WindowTouchModel.down/move/up/sample` 处理手势，`createTouchRenderer` 输出干净角色画面。触区、轨迹和说明绘在独立界面层，截取续片父帧时只读角色画布。[状态机与渲染代码](touch.mjs) · [触区校准页代码](demo.mjs)

## 非触屏事件怎样接视频

例如待机源片共有 F0 至 F47，声音起点在第 729 ms，F17 已呈现，F18 原计划到第 750 ms 才显示。本次工单的首图取 **F17**。如果上一段正在闭眼，父帧就是那双正在闭合的眼睛。事件处理和模型排队可以稍晚，取帧必须追溯到事件发生的时刻。

1. **登记已呈现的干净帧。** 播放器保存 `sourceId, pts, presentedAt, seq, hash, motion` 以及可给生成端的画面。输入适配器在同一单调时钟给出 `occurredAt` 和 `receivedAt`。同刻取请求到来前已经登记的最高序号；早于留存历史返回 `no-parent-frame`。浏览器能记录何时提交画布与媒体 PTS，屏幕实际发光时刻需实机测量。
2. **找精确的入口。** 缓存键含角色实例与包版本、规范画面的像素哈希、入口运动状态、动作、模型/配方版本、输出规格和出口。只有同接口条件的分支可以复用。示例只给中性 A 做两条预烘边。从活动帧再次触达通常会未命中，这个缺口正是运行时图生视频工位的输入。
3. **交给生成或人工。** 无提供器时返回 `no-provider` 和实际父帧工单；断网未命中为 `offline-miss`。接入生成器后向 `generate(context)` 提交父帧、事件意图、输出规格、目标出口以及取消信号。在后台可以把实际首图传给图生视频模型，记录原图、取景、提示词、种子、模型修订和生成耗时。只有明确支持强制末图的模型才接收首尾控制。
4. **验入口、验出口、再播。** `verifyClip` 验媒体与已呈现父帧/出口的兼容性。`takeReady` 在真正交接前再检查当前画面和运动状态。若 G0 重复父帧，则由 G1 开始显示，消除重复停顿。切换局部 2.5D 与整幅视频时，画布任何时候只合成一份角色与窗沿。
5. **回到可摸状态。** 子段最后必须接回已经审核的中性 A。按该事件的最新呈现记录确认出口再执行 `finish(id)`。候选片晚到、其他手势已经接管、实例已换或超时，分别记录原因；旧任务不能把当前角色切回以前的姿态。

生产评审要连续看接缝前两帧和接缝后三帧。首图相同仍可能出现 G1 变脸、手腕瞬移或速度突然反向。静止锚点可用像素比对；复杂运动的脸、发梢、窗沿与指尖应分别核对位移与方向，最后按戒面大小原速盲看。[续片调度器](continuation.mjs) · [浏览器接入](continuation-demo.mjs) · [协议回归](continuation.test.mjs)

### 后端接入点

调度器的两个异步接点是 `generate(context)` 和 `verifyClip(clip, context)`。示例中保留后者用于真实解码质检，前者留空。将来选择模型后，生成适配器接收不可变父帧和工单，返回可供解码的短片；结果经质检后才有资格接管画面。工单里的时刻采用渲染端的单调时钟，后台用剩余预算设置自己的超时。

```js
const receipt = await player.request({
  id: eventId,
  action: 'voice.start',
  occurredAt: voiceOnsetMs,       // 映射到渲染端时钟的声音起点
  receivedAt: performance.now(),
  ttlMs: 1500
})
if (receipt.state === 'ready') {
  const handoff = player.takeReady(eventId)
  if (handoff.state === 'playing') present(handoff.clip)
}
```

这里的 `present` 是宿主播放器的呈现回调。完整演示还处理等待入口、被新手势抢占、超期与合法出口。浏览器输入按钮分别代替 IMU 的 `motion.shake` 和 VAD 的 `voice.start`。接硬件时先定标 IMU 的正反峰去重、VAD 起始帧与回声抑制，再把源时钟对齐；语音起始反应无需等待转写。

## 六个模型位置

| 工位（默认均为 `null`） | 候选模型或工作流 | 送进去什么，拿回来什么 |
| --- | --- | --- |
| `masterImage` | Qwen-Image-Edit-2511、FLUX.1 Kontext [dev] | 参考图与构图要求 → 趴窗候选母版。按身份、手指扣边、缩小可读性选稿。 |
| `visibleMask` | SAM 2.1 Hiera Large | 母版与点/框提示 → 可见部件遮罩。遮挡关系和半透明发丝由美术复核。 |
| `hiddenFill` | LaMa / big-lama，或 SDXL 1.0 Inpainting 0.1 | 母版与需补画区域 → 底图补片，仅回贴获准变动的区域。 |
| `rigAnchors` | Qwen2.5-VL-7B-Instruct，或人工点选 | 母版与部位名 → 可见地标候选。局部权重、窗沿支点和极限变形由动画师定标。 |
| `eventVideo` | Wan2.2 I2V-A14B、CogVideoX-5B-I2V | 本次已呈现父帧与动作指令 → 后续短片。用同一父帧和意图对照两个模型。 |
| `endpointVideo`（可选） | Wan2.1 FLF2V-14B-720P；已有动作母片时可试 H3 短片主体替换 | 父帧、指定出口 → 受端点约束的短片或归位桥段。H3 工作流另需参考角色和动作视频。 |

`models.json` 逐工位声明必需输入、输出、人工替代和验收，逐候选登记官方来源、原生能力、代码与权重许可。某些 dev 或研究权重的使用范围有单独约定。所有候选尚待同素材实测。填写候选 ID 后还需实现适配器，运行本例不会下载权重或发起外部推理。[可机读模型注册表](models.json)

## 复现方法

双击本地 `demo.html`、`continuation.html` 或 `layering/index.html` 时，内置样角会自动打开已发布的对应页面，需要联网。原先浏览器会在 `file://` 下拦截 ES 模块，页面停在载入状态。离线或使用自定义角色时，从下面的本机 HTTP 服务打开。自定义清单路径留在本机。[直接试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/demo.html?manifest=./examples/apricot/character.json)

在本目录运行 `node browser-file-check.mjs` 可复查 7 个本地文件入口场景。它使用 Chromium 打开磁盘上的 HTML，并用同一份检出的文件响应发布站的请求，验证进入静息、拖动回位和自定义路径提示。Playwright 与 Chromium 的路径变量见下文。[双击入口回归](browser-file-check.mjs)

在仓库根目录运行静态服务。查看网页需要支持 Canvas、ES 模块与 H.264 的浏览器。CLI 使用 Node 20+，封包与验包均需 `ffprobe` 实际解码 PNG 和 MP4；复跑含视频重封装的回归或烘焙样片另需 `ffmpeg`。

```sh
python3 -m http.server 8774 --bind 127.0.0.1
```

打开[本机触摸校准页](http://127.0.0.1:8774/development-paths/window-animation/demo.html)和[本机续片页](http://127.0.0.1:8774/development-paths/window-animation/continuation.html)。另开终端，在仓库根目录运行以下命令。`pack` 使用新的输出目录，验包会重新读取实物资源。

```sh
cd development-paths/window-animation
node pipeline.mjs plan example/idle.png
node pipeline.mjs pack example/character.json ./blue-window-package
node pipeline.mjs verify ./blue-window-package/manifest.json
node --test ./*.test.mjs
```

预览自己封装的包时，在页面地址末尾加 `?manifest=./blue-window-package/manifest.json`。重烘仓库附带的程序样片时，在静态服务运行期间执行下面的命令。此步骤需要 Playwright、Chromium、FFmpeg 的 libx264 编码器。可用 `LUIS_ORIGIN`、`LUIS_PLAYWRIGHT_MODULE`、`LUIS_CHROME_PATH` 指定已有环境。输出目录需为新路径。

```sh
node bake-example.mjs ./rebaked-example
```

示例使用 H.264 4:2:0，无音频。570 × 475 的源图在编码时仅于底部补一行，得到 570 × 476 的视频，呈现时裁回 475。比较接缝时需用解码画面，文件哈希只证明传输内容一致。生产端应把命中率、生成超时率、事件到首个可辨认动作和恢复可摸的时间分开报；视频延迟分位数附成功播放样本数，另以全部有效触达为分母报限时响应率。

## 本次验证 · 2026-11-29

- 杏栗的 116 项分层浏览器检查通过。三处受力点各试 9 个姿势；两手、窗沿与双眼在标注区内变化像素为 0，释放后全帧回到母版。v0.1.1 的故障对照中，关掉补绘最多会新露出 1,007 个半透明像素。实际角色包的 44 个资源通过验包。[可复查的记录](layering/tests/evidence.json) · [动作对照图](layering/tests/comparison.png)

- 24 项 Node 回归通过，含 5 项触摸、13 项续片与 6 项制作/封包。覆盖首次接触与阈值两侧、回弹中换侧、延迟声音回溯、过期回包、损坏媒体、分层引用与清单篡改。杏栗图像和极限姿势的逐项结果见[节点二验收](layering/README.md)。
- Chromium 的 390 和 1152 CSS px 视口走通三处触摸、晃动和听声短片、视频中途再次触发并导出父帧。将工单里的 PNG 解码成 RGBA8 后，SHA-256 与屏幕提交记录一致。听声样片入口与出口的全图 RGB 平均绝对差约为 1.20 和 1.64（0–255），此数值仅对应仓库样片与本次浏览器解码。
- 逐帧预解码便于对照任意已呈现帧。仅这两条样片的暂存 RGBA8 就约需 49.6 MiB（570 × 475 × 4 × 48），另有画布和解码器开销。量产端宜采用有限帧缓存和流式解码，真机峰值、原生传感器、模型生成时延及动作自然度仍待实测。
- 有 Playwright 与 Chromium 时，在本目录运行 `node browser-check.mjs` 可复跑网页路径。用 `LUIS_WINDOW_URL` 指向静态站上的实验目录（含末尾斜杠）；浏览器与 Playwright 路径变量同上。[网页回归代码](browser-check.mjs)

以后调整本管线的代码、模型选项、资产或协议，同一提交需同步更新本 README 和[开发路径总 README](../README.md)。
