# 开发路径探讨

杏栗的 VTuber 路线已追到每帧实际写入的参数。复审提供 Unity 与桌面音频链路、同侧反向揉脸的控制量、双虹膜独立材质实验，以及原生录屏的四种配准。手动切换表现的瞬间跳变已修复。[逐项技术复审](window-animation/skeletal-player/benchmark/vtuber/review.md) · [新一批 24 段模拟器复测](window-animation/ios-player/diagnostics/vtuber/review-run/README.md)

杏栗从单张趴窗图拆成五组部位。无人触摸时，她会呼吸、眨眼和环顾窗边。按下时从屏幕上当时的姿势接手。[待机原速录像](window-animation/skeletal-player/parts/idle.mp4) · [待机实帧验收](window-animation/skeletal-player/parts/idle-results.json)

摸头从上半部头发起手，发顶会压低、两侧发束会展宽。左右揉脸区绕双眼中点镜像，从外眼角、脸颊或耳旁鬓发按下都能揉同侧脸。中央下巴可以单独轻摸。揉脸时每侧七个软组织控制点分担位移，脸颊沿用原画的光影，两只眼睛按各自离触点的距离和脸颊凹陷深度收拢。桌面和窄屏浏览器分别验证了 40 次按下，以及跨下巴拖动和松手回位。[04C2 制作步骤](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/#step-04C2) · [在线试玩](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/parts/index.html) · [查看实际判定区](window-animation/skeletal-player/parts/touch-zones.png) · [制作与复现](window-animation/skeletal-player/README.md#从一张原图分部位绑定)

Luis 首版在固定窗口里展示上半身角色。用户应能看到它待机、点头、挥手，开口时能打断它，也能与有同一性格和记忆的角色继续交谈。这里比较实现同一体验的三种方式。用户提到的「tribo」按 **Tripo AI / Tripo Studio** 调研，「固定首位帧」按固定首尾帧理解。

**建议先用视频验证固定窗口的体验，同时把同一批画面导出为序列帧做对照。** 这样只需制作一次动作，就能测出两种播放器在中途打断、透明边缘、包体和内存上的差异。3D 单独做一次建模与绑骨小试，优先回答最影响投入的问题：普通用户只有上半身立绘时，能否在可接受的返工量内，得到肩、肘、腕和嘴形都可驱动的角色？如果首版就要求连续跟手、任意台词口型或多个视角，应把 3D 小试提前。

原生 iOS 触摸现在同时记录画布与可变帧率系统录屏。短拖与持续慢拖分别核验，动作曲线、应用提交和最终录屏提供独立证据。[同手势的前后对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/ios-player/diagnostics/)

## 蓝鲸女仆全身 VTuber

使用三视图中的正面生成全身母版，按原角色的眼、下巴、腰、裙缘和鞋底配准。舞台对头部、袖口、发梢、裙摆施加不同位移，脚底保持支撑。眼、嘴可以单独动作。点击「口型示范」会收到一条 Zerolan 1.1 的语音消息，播放随包中文问候，随音量张口。也可以导入本地音频。[在线试玩](https://doyoulikelin-wq.github.io/Luis/development-paths/fullbody-vtuber/player/) · [有声录屏](https://doyoulikelin-wq.github.io/Luis/development-paths/fullbody-vtuber/benchmark/demo.mp4) · [制作过程和复现命令](fullbody-vtuber/README.md)

## 用附件角色直接试摸 2D 骨骼播放器

按住杏栗的发顶向一侧摸，或从鬓边往里揉脸。播放器可在同一帧切换合成、头发和脸部，观察皮肤在发梢下面怎样受压，以及头颈、双肩和手背的跟随。[试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/) · [单看头发](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?layer=hair) · [看发脸分层前后的原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/#comparison) · [实现及实帧验收](window-animation/skeletal-player/README.md)

杏栗增加了可选的 VTuber 表现。按住头顶时视线上移，揉脸时看向受触的一侧；静息和长按时胸肩仍会呼吸，发梢稍后跟随。闭眼沿本角色的睫毛和肤色绘制。[试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?vtuber=on) · [看同手势原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/vtuber/) · [上游五库和参数对照](window-animation/skeletal-player/benchmark/vtuber/upstream.md)

iOS 版「杏栗小窗」将同一套角色素材和播放器打入 App。持续慢揉时的起动等待和放手时跳过的画面已用两路采集逐帧核对。[原速慢揉前后对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/ios-player/diagnostics/?pass=long&zone=left) · [Xcode 工程与运行方法](window-animation/ios-player/README.md)

从附图复做这一支时，先标注发丝、软颊、指腹和窗沿的遮挡关系，补齐极限姿势会显露的底色，再给脸颊、发根发梢和肩腕分别绑骨。用固定手势回放渲染后的画面，检查单帧错位、持续变窄和渐进下巴漂移。校准轨迹与留出轨迹分开；iOS 回放另存一份跨端测量记录。[分层与绑骨手册](window-animation/skeletal-player/rigging-workflow.md) · [打开逐帧时序矩阵](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/temporal/index.html) · [复现时序 benchmark](window-animation/skeletal-player/benchmark/temporal/README.md) · [浏览器实验报告](window-animation/skeletal-player/benchmark/temporal/results/report.json) · [iOS 回放记录](window-animation/skeletal-player/benchmark/temporal/results/ios-replay.json)

## 互动动画的逐帧验收 · 2026-11-30

杏栗用同样的按住、拖动、反向、松手及换侧事件，对比原始和修订权重。影片 2.70 秒可看左颊被推到最深时的纹理。60 Hz 单版本 463 帧中，发生折叠的帧从 100 降至 0，发生强拉伸的帧从 247 降至 0。眼睛、手指和窗沿的标注区域逐像素稳定。另在真实 Cubism Core 5.1.0 中用官方 Mark 验证三路参数的连续网格输出。杏栗的 Cubism 录像与真人自然度待验。[看连续对照影片](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/motion-benchmark/) · [开源库、指标与复现代码](window-animation/motion-benchmark/README.md) · [试用真实 Cubism 模型](https://kem198.github.io/practice-live2d-cubism-sdk-for-web/CubismSdkForWeb-4-r.7/Samples/TypeScript/Demo/index.html) · [看研究样例的角度扫描](https://bunraku-live2d.github.io/loops/wf_fb_00__AngleX.mp4)

## 窗口角色动画管线 · 2026-11-29

固定杏栗原图与姿势稿，在同一个 Codex 出图入口重测旧提示、社区角色身份卡与贴窗纠错。两张社区首图下巴离窗沿 59/62 像素，纠错后为 14/7 像素。六张首图都至少有一条取景线出带，统一等比取景后六张均进入发顶和窗沿两项目标带。最终母版仍待真人盲审。另以开源 FLUX.2 Klein 4B 在本机固定种子生成三张，纠错图仍露胸针和悬空横杆；已归档推理参数、权重摘要和原图。[实际出图与对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/master-image/benchmark/community-test/) · [模型、提示词、复现代码](window-animation/master-image/benchmark/community-test/README.md)

[打开后端的完整技术路线](https://8.160.185.134/lamd/tech/backend#tech-back-visual) · [看分支管线、杏栗原图与触区](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/) · [验收规则、模型工位与复现](window-animation/route/README.md)

杏栗采用同一工作母版比较本地分层与 Live2D。制作端核验参考图、母版和中性帧，再将最终画面精确匹配真人盲审。四张新候选的身份仍待审。已修正此前选定的杏栗触摸权重：新版 36 个姿势均无采样网格翻折或拉伸比 ≥3，普通拖动仍有连续响应。Cubism 分支提供杏栗同源 PSD、六参数映射和导出预检，真实杏栗 Cubism 模型和设备观感仍待验证。[变形前后证据](window-animation/master-image/benchmark/diagnostics/README.md) · [Live2D 制作交接](window-animation/live2d/README.md)

新增[节点一母版生成 benchmark](window-animation/master-image/benchmark/README.md)与[四张新母版的在线匿名审稿页](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/master-image/benchmark/pilot/review/)。同一杏栗参考与姿势下，每版提示词各试两次。原始图四次均返回，四次头顶余量都低于工单建议值。当前无真人票，静态合格率与提示词升级待评。旧版杏栗左颊的局部折叠可用同一轨迹复现。复跑入口为基准目录下的 `node benchmark.mjs check pilot/run.json`。

趴窗角色目前有一条可执行的 2.5D 打样路线。母版按头顶和左右脸注册三块输入区，按下就有局部形变，移动后可连续摸头或揉脸。晃动和语音从触达前的已呈现帧查找后续视频。附带的两个 24 帧视频用现有角色渲染器烘焙，六个模型工位保持空置。23 项 Node 回归通过；Chromium 的 390 与 1152 像素视口验证了从真实小样中途取帧并导出。制作 CLI 可以从参考图出工单、把准备好的素材组包、核对媒体规格和 SHA-256。

[详细设计、模型候选与本次验证](window-animation/README.md) · [触区校准](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/demo.html) · [晃动 / 语音续片演示](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/continuation.html) · [示例角色清单](window-animation/example/character.json)

本次节点细化补入了[从用户参考图生成趴窗母版的工艺](window-animation/master-image/README.md)。可以直接使用无身份构图稿和身份特征表对照出图，再按手指遮挡、脸颊受力面与小尺寸辨识度验收。输入样例和图像已校验，模型效果待试产。

第二个原创样角杏栗从肖像生成趴窗母版，经过身份、扣窗及实际按拖回位检验，再拆出 18 层。现在可以逐个开关前发、双眼、两颊、指组和窗沿，查看补底及三张位移权重。制作代码、工程验收方法、实帧和模型工位与图层一起维护。角色封包会带上分层清单、贴图、权重和补绘遮罩。复现可从动画目录运行 `node layering/check-browser.mjs` 与 `node --test ./*.test.mjs`。[节点二工艺与结果](window-animation/layering/README.md) · [在线拆层检验](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/layering/) · [第二个角色的原始工单](window-animation/examples/apricot/README.md)

杏栗通过了 116 项分层浏览器检查，包含 27 个按压/极限姿势、关补底的故障对照和右颊雀斑保形。戒指真机与真人观感仍待测试。[逐项验收证据](window-animation/layering/tests/evidence.json)

修复了双击本地 HTML 后一直显示「载入角色中」的问题。内置角色会在对应的线上演示中打开，自定义角色包使用本机服务。7 条浏览器回归覆盖双击入口、角色选择及自定义路径。[直接试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/demo.html?manifest=./examples/apricot/character.json) · [本地打开方式与复现](window-animation/README.md#复现方法)

本目录每次更新都要在同一提交同步本 README，记录改动、验证结果和复现入口。窗口动画的详细契约随对应实现一起修订。[目录维护约定](AGENTS.md)

## 路线对照

| 决策项 | A · Tripo 建模与实时 3D 骨骼 | B · 预生成动作视频与状态切换 | C · 序列帧动画与图集 |
| --- | --- | --- | --- |
| 用户要提供什么 | 角色立绘，可选侧面。机构负责补视图、修模型和绑定。额外素材请求计入创作成本。 | 角色参考图。机构准备获授权的动作母片、共用姿态图及转换片段。 | 角色参考图或关键姿势。机构可手绘/插帧、从视频抽帧，或从 3D 母版逐帧烘焙。 |
| 最小交付物 | 网格、材质、蒙皮权重、骨骼、动作与面部绑定。 | 每个动作的视频、进出姿态、允许切换的时段、编码与回退规则。 | 帧图或图集、帧时长、原画布尺寸、裁切偏移、锚点、循环和打断规则。 |
| 用户突然开始说话 | 可从当前姿势混入聆听动作。关节、表情、口型各自有可用通道才可独立控制。 | 可立即停音。视觉需切到兼容姿势、走短过渡，或等待安全切点。 | 目标帧已驻留时可以直接切帧。要让当前举起的手自然放下，仍需过渡帧或分层控制。 |
| 换角色或新增动作 | 兼容骨架可共享动作库。每个新角色仍需验收肩宽、手长、衣袖和脸部绑定。 | 每个新外观通常要重制对应片段。可共用母片、镜头、姿态图规范和触发规则。 | 可共用时序和制作模板。采用整身帧时每个外观需重出图，分层后可替换嘴、眼、手等有限部件。 |
| 主要工程代价 | 初次制模、拓扑、蒙皮、重定向与实时渲染。适合持续扩展动作与交互自由度。 | 生成重试、接缝美术、预载、解码与兼容。适合固定视角、已有高质量母片的短表演。 | 修帧、抠像、图集分页和纹理驻留。适合短循环、需要精准停帧或局部修一帧的风格化角色。 |

三条路线共用角色卡、私人记忆、对话和事件日志。陪伴服务发出「开始聆听」「简短赞同」「停止本轮播报」等意图。播放器声明它能执行的动作、可否中途打断、有无动态嘴形，回报何时实际呈现。换视觉方案时保留相同台词、事件和时钟。当前仓库的 v1 角色包仅支持内置诊断假人。下列外部 3D、视频和图集接入均为候选设计。[现行运行平台](../platform/README.md)

## A　外接 Tripo 制作模型与骨骼动画

**制作。** 先在 Tripo Studio 用获准的参考图生成带纹理网格，做适绑检查，再自动绑骨、蒙皮、重定向和导出。对人形，官方指南建议能看清全身与四肢的 A/T 姿态。Luis 展示时裁到上半身。制作时把「只有上半身、手被袖口遮住」单列一组，记录补图、换模板、手工调权重和失败次数。经人工跑通后再决定用 API 自动建任务。固定模型参数并缓存原始网格、带骨模型和动作文件的哈希，以便复跑。[Tripo 图生模型](https://developers.tripo3d.com/en/docs/generation-image-to-model/standard) · [官方绑骨制作指南](https://www.tripo3d.ai/product-doc/module-post-processing/rigging-animation)

**进 App 前验什么。** 导入实际 GLB/FBX，确认文件同时含网格、蒙皮及所需动画。Tripo 的人形 `spec=vrm` 指骨骼命名约定。另测眨眼、五个元音嘴形、视线和脸部表情是否有可驱动通道。极限挥手时同时看骨段与最终袖口网格：共享一个关节点不能证明没有脱节，骨端正常也不能证明袖口没有塌陷。腕部轴向扭转和反向屈肘需要局部旋转、标定轴或额外视图。Web 可试 three-vrm，iOS 候选可用 UniVRM。两端都要跑同一动作和验收包。[自动绑骨](https://developers.tripo3d.com/en/docs/animations-rig) · [动作重定向](https://developers.tripo3d.com/en/docs/animations-retarget) · [three-vrm](https://github.com/pixiv/three-vrm) · [UniVRM](https://github.com/vrm-c/UniVRM)

**接入方式影响成本和授权。** 机构员工在网站制作并导出资产，与把生成服务开放给 App 终端用户涉及不同条款。Tripo 开发者条款对向第三方提供其基础模型服务载有书面授权要求，生产接入按实际协议确认。开源 TripoSR 可另作单图网格重建的比较基线。云服务的绑骨、蒙皮、重定向需分别核实。[Tripo 开发者条款](https://developers.tripo3d.com/en/terms) · [TripoSR](https://github.com/VAST-AI-Research/TripoSR)

## B　固定首尾姿态的视频与触发状态机

**从三个姿态开始。** 先定「中性」「抬手」「聆听」三张标准姿态图，锁定相机、脸的位置、双手范围、背景与照明。把挥手拆成「中性→抬手」「抬手循环」「抬手→中性」。需要打断时再增加「抬手→聆听」。相邻片段复用同一张锚图，并检查接缝前后几帧的手腕速度、运动方向与停顿。两段各自保留同一停留帧还可能多停一拍。六个状态全互连需 30 条有向过渡，围绕一个中性姿态往返只需 10 条，但经中性绕行会延迟反应。把新边优先留给频繁发生的打断。

**H3 和首尾帧控制是两个制作节点。** H3 可用参考图、动作视频和指令替换主体。已核对的 v2.51 短片分支产出无透明通道的 H.264 MP4，沿用母片音轨。长片分支的重叠帧用于接续同次表演。更新版 H3 短片工作流可通过 648/649 输入首尾引导图，仍需提供源动作视频。只有两张端点图时可评估 Wan FLF2V。两条路线都要复验编码后的首尾和邻近帧。[H3 端点操作说明](https://github.com/LoveWood233/ComfyUI-H3-Subject-Replace#给短片指定首帧和尾帧)

社区 dsh-pet 对入睡、循环与醒来已有类似制作约定，播放器另行处理取消、抢占和切片。其固定版本的 WebM 目录含 114 段、合计 55.2 MiB，可作内容库规模参照。H3 的开放权重和输出有地域限制，按拟发行地区核实。[H3 工作流](https://github.com/LoveWood233/ComfyUI-H3-Subject-Replace/tree/eb0920225a7c402d82586e20791fd69f931b1052) · [H3 权重协议](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) · [Wan FLF2V](https://github.com/Wan-Video/Wan2.1#run-first-last-frame-to-video-generation) · [dsh-pet 制作规范](https://github.com/PC2005-cloud/dsh-pet/blob/fb38ce620576f5ed3735a99536d2b1a4a9eb313f/MAKE-YOUR-OWN-PET.md#L19-L29) · [其资产树](https://api.github.com/repos/PC2005-cloud/dsh-pet/git/trees/fb38ce620576f5ed3735a99536d2b1a4a9eb313f?recursive=1)

| 触发 | 建议调度 | 用户容易察觉的缺陷 |
| --- | --- | --- |
| 轻点角色 | 同处中性姿态时选一个已预载的回应，设冷却和短期去重。未加载时保留当前待机。 | 每点一下都从同一帧重新挥手，或先闪黑。 |
| 用户在挥手时开口 | 立即取消旧语音，并使旧播放结束事件失效。按当前相位走聆听过渡。分别计时停音和新姿势首次上屏。 | 手从半空瞬移、旧回调把新动作切回待机、嘴还在说上一句。 |
| 沉默后回到待机 | 在许可窗口回中性。可以轮换待机变体，保持视线、呼吸和姿态连续。 | 呼吸在接缝处冻结、每隔几秒做同样的显眼动作。 |

验收要问「刚才哪一刻手跳了、轻点后等了多久、连续几次是不是同一表演」。匿名回放、随机打断与事件日志可以定位这些问题。固定背景有利于第一轮，透明背景、发丝边缘、带 alpha 的编码和 iOS 解码需另测。任意台词需要独立口型层或受支持的实时方案。

## C　序列帧动画生成与图集播放

**帧从哪里来，是独立的制作选择。** 一是美术画关键姿势，再人工或用 ToonCrafter 一类工具补中间帧并修正。二是从审核通过的视频按时间戳抽帧，这会保留原片的动作和错误。三是从绑好的 3D 角色按固定相机逐帧烘焙，可同时保留用于核验的骨架证据。逐帧独立图生要重点检查眼睛、饰物和手指数前后漂移。任何需要透明背景的产物都要验证 alpha 来源及边缘。[ToonCrafter](https://github.com/Doubiiu/ToonCrafter) · [FFmpeg image2](https://ffmpeg.org/ffmpeg-formats.html#image2-2) · [Blender 动画渲染](https://docs.blender.org/manual/en/latest/render/output/animation.html)

**打包和播放。** 每个动作保存帧时长、原画布尺寸、裁切偏移、身体锚点、入口/出口帧和许可打断区间。打包时在相邻图块间扩边留白，在黑白两种背景复核半透明发丝。Web 可参考 PixiJS 的 Spritesheet 与 AnimatedSprite，iOS 可比较 SpriteKit 的 SKTextureAtlas。若要头部、眼睛或嘴独立变化，需预留独立图层、遮挡顺序和命名。[PixiJS 图集](https://pixijs.download/release/docs/assets.Spritesheet.html) · [PixiJS 帧动画](https://pixijs.download/release/docs/scene.AnimatedSprite.html) · [Apple SKTextureAtlas](https://developer.apple.com/documentation/spritekit/sktextureatlas)

**下载与驻留分开算。** 一张 2048² 的 RGBA8 纹理仅基础层就是 16 MiB，页中未使用的像素也占空间。多个动作同时预载、mipmap 和临时解码缓冲会改变设备峰值。序列帧适合局部修复和确定性停帧。长时间、满画幅、高帧率动作应先测分页与卸载效果。视频和图集都要验收进入目标姿态时的速度连续性。[PixiJS 纹理生命周期](https://pixijs.com/8.x/guides/components/textures)

## 同一段挥手用视频和图集有多大

已用 Luis 自带的三维诊断角色生成一段正常挥手。取同一序列的 109 帧，固定相机与不透明背景，256 × 256、30 fps、约 3.63 秒。只改变交付编码。这里测试的是**同一批画面打成视频或图集**的成本。两边都使用 3D 烘焙出来的帧，动作本身完全相同。

| 交付配置 | 下载文件有效载荷 | 本次校验 |
| --- | ---: | --- |
| H.264 MP4，CRF 18、yuv420p、无音频 | 62,365 B（60.9 KiB） | 解出 109 帧。有损编码，无 alpha。 |
| 无损 PNG，2 页 2048² 加布局清单 | 1,199,084 B（1.14 MiB） | 拆回 109 帧后与源 RGBA 像素逐字节相同。两页同时以 RGBA8 驻留、无 mip 时理论占 32 MiB。 |

在这一配置下二者下载量相差约 19.2 倍。PNG 图集未做逐帧裁边或纹理压缩，两种编码也未匹配到相同的感知失真。换成透明视频、裁小的帧图、不同画风或 iOS 纹理格式，结果会改变。文件大小不能推出首帧快慢或设备峰值内存。还需对两种交付各自观察手指细线、发丝和肤色是否失真，并在目标手机比较冷、热两种切换。[两次复跑一致的实测记录](playback-probe-results.json) · [复跑脚本](playback-probe.mjs)

复跑时先按[平台说明](../platform/README.md)启动本地网页，准备 Node、Playwright/Chromium、含 libx264 的 FFmpeg 和 ffprobe。在仓库根目录执行 `node development-paths/playback-probe.mjs`。工具使用临时目录，支持 `LUIS_WEB_URL`、`LUIS_PLAYWRIGHT_MODULE`、`LUIS_CHROME_PATH` 与 `--out 新文件.json`。本轮未调用 Tripo、H3 或逐帧生成模型。

## 怎么选第一条产品路线

用相同的授权角色、显示尺寸、固定视角、事件序列和音频跑完整任务。每个动作都测自然播完，以及在 25%、50%、75% 进度开口打断。锁定重试预算，分别记制作耗时、人工返修分钟、每个合格动作成本。按角色配对，多个动作或几十帧不能当作多个独立角色。素材库、交互时延和成片质量分别记录。

| 实验 | 只改什么 | 判读依据 |
| --- | --- | --- |
| 3D 自动绑定收益 | 同一份已缓存的网格、绑定和动作，比较自动权重与限时人工修权重。半身立绘和完整 A/T 参考图作为两个输入分层。 | 看最终手腕、肩带和袖口，按人统计实际工时、接受率和仍需补图的比例。另用已有 3D 轨迹检查骨长与端点。 |
| 视频共享锚图 | 相邻两段各用独立的同姿态参考图，或复用同一张图。两组都固定模型、母片、采样、缓存和打断策略。 | 盲评自然接缝前后多帧的手部轨迹、停顿、服饰跳变。中途打断另报错切与延迟，不能仅比端点像素。 |
| 触发策略收益 | 完全相同的视频文件，比较等片尾切换与按相位抢占。 | 冷/热启动分别记录事件到目标动作首个实际呈现帧的 P50/P95、旧音轨停止、黑帧、过期事件及接缝缺陷率。 |
| 视频与序列帧交付 | 同一组源帧分别做视频和图集，锁尺寸、帧时长、背景、事件与预载预算。 | 测下载、实际解码/纹理峰值、首帧、丢帧和盲评失真。图集内的合格帧与源视频质量共享，不能据此评价哪种生成模型更强。 |
| 序列帧修整收益 | 同一份逐帧输出，关闭/开启人工关键帧修整或统一身体锚点，每次只改一项。 | 比较动作识别、身份漂移、脚本触发时的姿态跳变，以及每修好一个动作所需工时。 |

先请产品和美术在看结果前定下可接受的跳切、响应时限、角色包预算和单动作返修预算，再选路线。短片能通过打断及重复度测试并有成本优势，可先发布视频型角色。图集在短循环、透明合成或逐帧修复上有明显收益时，可用于这些动作。若玩法要随触点连续转头、实时改变手的位置、随时打断并保持连续姿态，则转入 3D 资格验收。允许三种播放器接同一套事件协议。跨介质比较的共同指标是用户看到的结果，骨骼级结论需有独立三维证据。[动作审核规范](../benchmark/motion-review.md) · [既有全流程消融](../benchmark/experiments/README.md)
