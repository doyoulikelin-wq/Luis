# 杏栗的 2D 骨骼播放器

## 从一张原图分部位绑定

[用鼠标摸头、揉脸和摸下巴](parts/index.html) · [一次性制作提示词](../../../.agents/skills/rig-apricot-portrait/SKILL.md) · [播放器判定区截图](parts/touch-zones.png) · [连续揉过下颌的鼠标实录](parts/face-sweep.mp4) · [原图和透明部件对照](parts/parts-board.jpg) · [8.4 秒示范实录](parts/gestures.mp4)

刚打开时，把鼠标移出角色、等几秒，就能看到她先望向窗边，再慢慢偏头；眼睑会自然合拢，偶尔连眨两次。胸肩随呼吸轻轻起伏，脸侧的发梢稍晚跟上。直接按下头发或脸颊即可接手；松手回位后，她会停一小会再恢复待机。取消「待机动作」可查看静止原画。系统开启减弱动态效果时自动停用待机。看完或暂停示范后，点「返回互动」即可回到这个状态。[待机原速录像](parts/idle.mp4) · [实帧验收](parts/idle-results.json)

待机编排共 33.6 秒，前后两段的注视方向与眨眼间隔不同。虹膜先移动，头部约晚 155 毫秒跟随，胸肩每 4.2 秒完成一次轻呼吸。眼白、虹膜和睫线共用按杏栗原画眼形描出的闭合轮廓；更换角色时需要重新校准眼形。[动作时序](parts/idle.mjs) · [眼睑与网格绘制](parts/renderer.mjs)

浏览器原速录像的 300 帧中，16,114 个不透明手部像素和窗沿区域均保持原样。还单独渲染了闭眼、两次半闭及连续眨眼的关键姿势，完全闭眼时未检出虹膜颜色。另从闭眼帧接手、保持触摸、松手回位，再依次检查暂停示范、关闭待机和系统减弱动态效果。几何检查跨越完整两段动作，检验手部固定、眼部网格和接手首帧。[浏览器基准](parts/verify-idle.mjs) · [几何基准](parts/verify-idle-geometry.mjs)

制作脚本以当前趴窗附件为唯一美术输入，用双虹膜间距确定图上尺度，从两侧背景定位窗沿，沿颜色、连通区域和镜像搜索范围找到脸、眼白、睫线、虹膜、嘴线与左右手。它把可见像素分配给 14 张有前后顺序的图层，从相邻颜色补齐发后皮肤、眼窝及后发。导出的静息图层按原序合成后，与转换到 sRGB 的原图逐像素一致。拆件适配的是正面、橄榄色双眼、暖色头发、双手扣窗的杏栗。换画风和遮挡方式时要复核像素归属与补绘。

在播放器勾选「显示判定区」可查看鼠标的起手范围。静息时白框从原图纵坐标 12 到 313 像素，覆盖头顶和上半部头发。两侧绿框从 434 到 672 像素，覆盖外眼角、脸颊和耳旁鬓发。边界以双眼中点为轴镜像，随头部姿势移动。只有左右对应位置都落在可见角色头面部时才能起手，手指、窗沿和背景均留空。下巴中央的小绿圈允许单独起手，鼻嘴前的空区保持静息。从任一侧鬓发起手会把力度传给同侧脸颊，按住后可沿下颌滑过下巴到另一侧。桌面 1200 像素和窄屏 365 像素宽度各验证了 40 次鼠标按下，包含从暂停的示范姿势直接接手。

当前共有 41 个关节。每侧脸的七个软组织控制点分布在上颊、颊中、内颊、外颊、下颊及下颌缘内外两处。下颌缘控制点沿原图墨线拟合，其向内法线取自附近轮廓。各点独立挂在脸骨或下颌骨上，邻点的蒙皮权重平滑重叠。鼠标按住后，播放器持续把触点换算到头部自身的坐标，拖动方向决定皮肤沿颌线滑动的分量。变形后的网格直接采样原画贴图，皮肤和腮红保留画里的明暗。触点用空心白圈和中心点标示。嘴角、鬓发和手背跟随当前一侧的受力，指腹保持扣住窗沿。

摸头时，发顶绕刘海下缘纵向压缩，同时从发缝向两侧展宽，鬓发稍晚跟上。在浏览器原尺寸画布上，按住头顶后发顶下移 35 像素，发型总宽增加 26 像素。再向下拖 48 个原图像素，发顶从静息位置累计下移 44 像素，总宽增加 30 像素。[骨骼驱动](parts/motion.mjs) · [浏览器轮廓取样与录制](parts/record-face.mjs)

揉脸时，两只眼睛各自读取触点到本眼的距离、压力，以及同处皮肤按蒙皮权重得到的凹陷深度。鼠标按下后约 0.22 秒逐渐加力，向内揉会压得更深，向外带则减弱。笔压变化即使停在同一像素也会传给眼睑。按住左上颊时，近侧眼睛在 64、112、240 毫秒分别收拢约 3%、10%、20%，远侧最终约 1.3%。同一处向内揉约 22.5%，向外约 17.1%。这些百分比按眼部骨骼相对静息眼高的缩短量计算，1,539 个姿势逐眼检查各自原有的上限。[眼部与凹陷测量](parts/face-contact-results.json)

下巴中央的皮肤完全绑定到刚性下颌。轻按正中会让两侧下颊略向上、向外移，偏向一侧时该侧响应更大。骨骼视图中的下巴方点标示固定支点，面颊圆点之间的细线标示邻接关系。以头部为基准，测试中受保护的 66 个网格顶点局部位移低于 0.001 原图像素。正中按住时左右下颊取样点分别抬高约 6.7 和 6.8 像素。[接触与蒙皮](parts/face.mjs) · [连续拖动、下颌轮廓与固定区实测](parts/face-contact-results.json)

以下命令从本目录运行。拆件使用 Python、NumPy、SciPy、OpenCV 和 Pillow。试玩、浏览器验证或录制前，在仓库根目录另开终端运行 `python serve.py`，默认端口为 8774。其他地址可通过环境变量 `LUIS_PARTS_URL` 指向分部位播放器。录制使用 Node、Playwright、Chromium 和 FFmpeg，可通过 `LUIS_PLAYWRIGHT_MODULE`、`LUIS_CHROME_PATH` 和 `FFMPEG` 指定工具位置。

~~~sh
python parts/build.py reference-skin/source.png parts/assets
node parts/verify.mjs --write
node parts/verify-face.mjs --write
node parts/verify-zones.mjs --write
node parts/verify-idle-geometry.mjs
node parts/verify-idle.mjs --write
node parts/record.mjs
node parts/record-face.mjs
~~~

[三个动作的网格、指腹和局部位移](parts/verification.json) · [浏览器画面、回位与部位检查](parts/browser-results.json)

## 直接触摸角色

[打开可触摸的播放器](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/) · [看同帧角色与骨骼的对照录像](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/interaction.mp4) · [同一手势的两版原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/#comparison) · [动作实测](benchmark/README.md)

鼠标或手指按住发顶，停住会保持压姿，滑动后能顺着发束摸头。两侧脸颊可以直接揉，也保留了从屏幕两边起手的方式。松开或被系统取消时，角色从当前姿势回位。打开「触区」可看起手矩形和角色本体的椭圆区域，打开「骨骼」可看受力关节与固定关节。动作列表有摸头、揉左脸、揉右脸三段各 2.4 秒的示范，可连播 7.2 秒、暂停或拖时间线；直接触摸角色会接管播放。

杏栗增加了可选的 VTuber 表现。按住头顶时视线上移，揉脸时看向受触的一侧；静息和长按时胸肩仍会呼吸，发梢稍后跟随。闭眼沿本角色的睫毛和肤色绘制。表现层在原骨骼受力之后、图层绘制之前计算，开关在播放器的设置区。示范按时间轴播放，拖动定位和暂停会停在同一姿态。系统开启减少动态效果时自动关闭这一层。[试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?vtuber=on) · [看同手势原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/vtuber/) · [控制器和动作时间](vtuber-motion.mjs)

生产播放器在支持的 WebGL 2 设备上使用 GPU 做局部网格/分层/全身重采样，图层、脸部表情和骨骼沿用同一份资产。原生 App 与网页共用运行代码。[像素和性能基准](benchmark/perf/README.md) · [iOS 画布与实录对齐](../ios-player/diagnostics/README.md)

## 在同一帧看头发和脸

在播放器中选「揉左脸」，按暂停，再点画布下方的「头发」或「脸部」。切回「合成」时仍是刚才的姿势。三个视图使用同一角色坐标、手势和骨架，单层输出保留透明度。单看头发时，用静息脸的轮廓遮住原本在脸后面的后发，前面的刘海和鬓发仍覆盖在开口上。预览底色仅用于显示透明处。也可以直接在单层视图中拖动角色。[直接看头发](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?layer=hair) · [直接看脸部](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?layer=face)

下图取自完整示范的 3.45 秒。依次切换正式播放器的三个视图，保留相同取景和时间。

![揉左脸时合成、头发和脸部的同帧画面](layer-study.png)

## 一个部位受力时，其他部位怎么反应

| 输入 | 先看哪里 | 接着看哪里 |
|---|---|---|
| 按住头顶，向一侧摸 | 发顶先下压、沿指尖方向弯，眼睑略低，嘴角轻扬 | 头和颈轻倾，肩膀承重，铜色发梢稍晚跟上。突然折返时最容易看出发根与发梢的相位差。 |
| 从一边揉脸 | 受力脸颊向内收，皮肤略微向上下撑开，同侧眼睑和嘴角比另一侧反应大 | 整个头在颈上让开，双眼与星夹一起移动。两侧衣领和手背的移动幅度不同，指腹接触点压在窗沿。 |
| 持续按住、换侧、松开 | 停住后保持受压姿态；中途换侧承接已显示的姿态和速度 | 局部先放松，身体随后复位，发梢最后收住。减少动态效果模式可直接到达目标姿态。 |

触摸输入按单调时间进入连续响应曲线。稳定阶跃中，发顶驱动约 36 ms 达到半程，脸颊约 42 ms，身体约 56 ms，发梢约 71 ms；这些是控制量的设计值。实际画布按帧取样的到达时间与投影另行测量。眼睑使用独立接触压力，同一次揉脸折返不会让角色每次换方向都睁一下眼。嘴角取原画的小片皮肤轻微变形。最后做全身蒙皮，保持瞳孔、睫毛、雀斑、星夹在各自部件上的归属。[响应曲线](motion-response.mjs) · [表情](expression.mjs) · [全身权重和支点](body-rig.mjs) · [全身画布采样](body-renderer.mjs)

## 从附件到显示画面

逐工序手册列出换角色时要重新标注的轮廓、遮挡次序、支点、权重和眼嘴采样区。完成绑定后，可检查实际画面上的发顶和两侧外形，再在随头运动的坐标下看下颌、下巴和眼距随时间的变化。矩阵保留整帧与分区差分供对照。[分层、补绘与面部骨骼手册](rigging-workflow.md) · [逐帧查看](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/temporal/index.html) · [指标、可复现实验与适用范围](benchmark/temporal/README.md)

| 环节 | 这版的实现 |
|---|---|
| 接收皮肤 | 本轮输入为 948 × 732 的杏栗截图。沿用已拆好的杏栗部件与遮挡关系，皮肤、眼睛、栗色刘海、星夹和手指等可见颜色取自附件。把附件用 Lanczos 缩到 537 × 415，放在 570 × 475 母版的 (24,15)；播放器按附件幅面裁出视窗。 |
| 配准与补底 | 用 TV-L1 稠密光流从目标视窗反查原分层图的位置，在预乘透明度下重采样 18 层的遮罩和遮挡下的原画。可见的各层纹素使用新附件颜色，被上层完全遮住的位置保留配准后的补底。用浏览器实际 Canvas 图层顺序烘焙静息图。在显示视窗的 222,855 个像素中，与同尺寸附件的 RGB 差异为零。 |
| 手势与关键姿势 | 起手从屏幕边缘或本体区域选定一个部位，持按保持局部受压，滑动量超过门槛后连续驱动二维偏移。常规门槛为画布短边的 3.5%，限 5–12 CSS px。杏栗在按稳 180 ms 后会提前识别慢滑：持续同向 ≥24 ms、净位移 ≥2.5 CSS px 时，皮肤以低增益开始随手，在大行程处接回常规映射。滑动反向可沿同一部位折返。动作片段存的是触点关键轨迹；手动、回放与时间线定位共用同一套骨骼求值。 |
| 骨骼求值 | 原点在左上，Y 向下。骨骼保留静息局部矩阵、当前世界矩阵和逆绑定矩阵。全角色共 27 个关节。前发、左颊、右颊各有局部驱动骨，左右鬓发各有独立发根与发梢，胸、颈、头、双肩与双腕形成传力链，眼球和星夹随颅骨整体移动。根、窗沿与两侧指腹支点固定。局部控制量同时决定平移、小角度旋转及受限缩放，子骨继承父骨姿势。 |
| 画到 Canvas | 局部网格分别输出脸颊、前发和左右鬓发。每个局部顶点有两个可动权重和剩余静息权重，另用一张覆盖整幅角色的网格混合头颈、肩和手腕的姿势。求出前向顶点后，从当前三角形反求静息纹理坐标，用预乘透明度双线性采样。按静息遮挡顺序合成画面；叠加层使用同一次求值返回的关节位置。 |

[输入截图](reference-skin/source.png) · [配准参数](reference-skin/registration.json) · [贴图与遮罩生成](reference-skin/build.py) · [触摸及片段](gesture.mjs) · [骨骼与蒙皮](rig.mjs) · [渲染器](renderer.mjs)

### 头发怎样搭在脸上

旧版把耳前皮肤和短鬓发烘在一张脸颊纹理里，揉脸时同一块网格会拉走两者。本版给两条鬓发各两节骨，发根连在颅骨，发梢有自己的跟随幅度。每侧增加 480 个顶点、874 个三角形，权重在发根、星夹和耳下收回。左颊往里揉时，脸颊网格挤压皮肤，同侧发梢轻擦过皮肤，对侧发梢随头轻摆。两眼、雀斑、嘴角属于脸部，按同一帧的表情绘制。原图被浓密头发遮住的额头颜色和眉毛延长线来自局部补绘。[鬓发关节与权重](hair-motion.mjs) · [分层和补色脚本](reference-skin/hair-plates.py) · [脸部贴图](reference-skin/hair-face.png) · [前发贴图](reference-skin/hair-front.png) · [发影贴图](reference-skin/hair-shadow.png) · [运行时合成](renderer.mjs)

合成顺序为窗沿与身体底板 → 后发 → 脸、五官与表情 → 刘海落在皮肤上的投影 → 前发及夹子 → 压在鬓边的外眼睫尾。单看头发时可以看到真实的发丝透明边。落在额头的软阴影另存一张图。脸侧皮肤和雀斑随脸颊网格，铜刘海及鬓发使用发层网格。前发贴图在重叠的抗锯齿边缘保留透明度，换姿态时采用预乘透明度插值。头部、肩和腕的整身变换在材质合成后生效。独立图层也使用同一整身变换。生成这一版用到的是原图、遮罩和局部补色，无需调用生成模型。[生成脚本与 RGBA 资产](reference-skin/) · [局部网格与绘制顺序](renderer.mjs)

### 三个起手区

本体椭圆参数采用 570 × 475 母版坐标；边缘矩形为整张母版宽高的比例。UI 把触区和贴图放在同一个投影上，缩放或切到手机后仍然重合。「左」和「右」均从观看者方向描述。

| 动作 | 本体起手区（中心、横纵半径） | 边缘起手区 |
|---|---|---|
| 摸头 | (274,145)，(109,70) | u 0.16–0.84，v 0–0.30 |
| 揉左脸 | (221,326)，(34,22) | u 0–0.27，v 0.47–0.84 |
| 揉右脸 | (357,326)，(34,22) | u 0.73–1，v 0.47–0.84 |

### 播放器接口

```js
import {createSkeletalRenderer} from './renderer.mjs';

const player = await createSkeletalRenderer(document.querySelector('canvas'));
const pose = player.draw({left: {x: 10 / 570, y: 1.8 / 475}}); // 单个稳定姿势
const cheekJoint = pose.byId.get('leftPad').point;
player.draw({left: {x: 10 / 570, y: 1.8 / 475}}, {}, 'hair'); // 同一姿势的头发，可换为 'face'
player.draw(); // 回到静息
```

接入实际手势时，将 CharacterTouchModel.sample(now) 返回的 frame 传给 player.draw(frame.offsets, frame.dynamics)。head、left、right 位移按母版宽高归一化，fringe 是单独的发梢驱动；dynamics 中有每处接触压力和作用于肩颈的滞后偏移量。一个网格顶点的当前位置为静息点乘固定权重，加上两个关节分别作用于它的位移贡献；每个关节的蒙皮矩阵为当前世界矩阵乘静息世界矩阵的逆。各区有自己的正负限位。调用方可以用 pose.bones 画调试骨架，也可用 player.deform(pose) 读取局部顶点，再用 player.deformBody(pose) 读取全身网格的前向顶点。第三个绘制参数分别接受 composite、hair 和 face，后两种输出真实透明背景，适合接入自己的合成器。这个运行时在浏览器本地用 Canvas 2D 工作，运行时无模型推理调用。原生 Cubism 的 PSD、导出和 Core 属于仓库中单独的[04B 路线](../live2d/README.md)。

## 这一版实际量到了什么

本轮原速影片在两个真实页面分别载入 Git 版本 6803e62（全身联动版）和当前发脸分层实现，固定同一附件、画幅和 7.70 秒指针事件。录像与逐帧验收共用[手势轨迹](benchmark/trace.mjs)。两个画面的白圈位置相同。上排对比整个人物，下排列出同坐标的局部放大，可暂停到 2.70 秒查看鬓发如何搭在左脸上。60 fps 视频包含最终静息样本，共 463 帧；播放器内三段示范的总长为 7.20 秒。录片的受控时钟用于比较动作，不能据此推算真机帧率。[看原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/reaction-comparison.mp4) · [录制脚本](record-comparison.mjs)

单独驱动左、右鬓发时，比较整张脸部 RGBA；单独驱动左、右面颊时，反过来比较整张头发 RGBA。两种隔离实验都要求对侧材质逐像素一致，同时受力材质的带色像素必须有变化。再把全身随动和表情打开，对同一揉脸姿势分别启用和停用鬓发，在最终画面上测两者的边界差。另测铜刘海扫过额头、鬓发揭开后露出的真实肤色、遮眼处落墨、静息校准、27 个手势限位与 81 对左右鬓发限位组合。[发脸分离的验收代码](benchmark/materials.mjs) · [对照结果](benchmark/results.json)

正式验收使用 30/60 Hz 两个采样网格。分别检查按下的第一步、折返、保持、释放、颊线、眼与发夹在头部局部坐标下的保形、肩与手背在屏幕上的运动，以及固定指腹和窗沿。另将骨骼位移固定为零，单独测眼睑和嘴角对压力的反应。单测揉屏左脸时，上睑在面部坐标内分别下降 6.07 / 1.24 设计像素，两侧瞳孔中下部观测区都为 0 个变化像素。[全程逐帧报告](benchmark/results.json) · [独立表情检验](face-results.json)

在揉左脸的内推峰值，同一幅画面中，头顶分缝移动 16.99 设计像素，左眼虹膜随头移动 6.53，左肩衣纹移动 2.88，左手背移动 1.01，窗沿及两侧指腹接触区为 0 个差异像素。27 个限位姿势里，两级网格均未翻折或超过 3∶1 强拉伸阈值。以相同输入分别采样 30/60 Hz，232 个共同时间点的画面逐像素一致。自然度和实体设备手感仍需原速观看与上手判断。

## 在 iPhone 模拟器中运行

iOS 版「杏栗小窗」内置这里的浏览器播放器和杏栗贴图。在 Xcode 选中 iPhone 模拟器后运行 ApricotWindow，可直接按住角色互动，也可暂停并查看同一帧的头发与脸部。[iOS 工程、构建和验证](../ios-player/README.md)

## 运行与验证

从仓库根目录运行 `python3 -m http.server 8080`，打开 `http://localhost:8080/development-paths/window-animation/skeletal-player/`。播放器的已烘焙资源可直接通过静态 HTTP 服务使用。

以下从本目录执行。浏览器脚本需要 Node、Playwright 和 Chromium。可通过 LUIS_PLAYWRIGHT_MODULE、LUIS_CHROME_PATH 指向已有环境。录制脚本还需 FFmpeg 和 ffprobe。贴图生成仅用于更换或复核附件；本轮的版本为 Pillow 13.0.0、NumPy 2.5.5、SciPy 1.18.1 和 scikit-image 0.26.0。

```sh
node --test rig.test.mjs gesture.test.mjs benchmark/metrics.test.mjs
node benchmark/run.mjs
python3 reference-skin/verify.py
node face-check.mjs
node record.mjs
node record-comparison.mjs
```

要重制这张附件的图层，依次运行 `python3 reference-skin/build.py`、`node reference-skin/bake-neutral.mjs`、`python3 reference-skin/verify.py`，随后执行 `python3 reference-skin/hair-plates.py` 重制发脸分材质贴图。更换角色或比例时需重新标定视窗、部件边界和骨骼。[查看故障注入、桌面和移动手势的验收条件](benchmark/README.md)
