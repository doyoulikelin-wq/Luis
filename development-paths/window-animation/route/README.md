# 从角色图到趴窗动画

[后端技术路线 · 制作趴窗角色母版与互动动画](https://8.160.185.134/lamd/tech/backend#tech-back-visual) · [打开完整管线与杏栗触区示意](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/)

两个页面读取[同一份制作步骤](../../../lamd/roadmap/nodes/tech-back-visual.json)。路线图可以开关头顶、左颊和右颊的起触范围，圆点标实际受力处。点击流程图中的工位，可看方法、交付条件和样件。所有「左、右」均以观看者为准。

```mermaid
flowchart TD
    I[01 参考图、身份特征和姿势] --> M[02 同预算出候选并盲审]
    M --> G{同一角色且七项静态检查全过}
    G -->|身份或构图退修| M
    G -->|确认最终中性帧| L[03 遮罩、拆层与补底]
    L --> A[04A 本地 RGBA 层与位移权重]
    L --> B[04B PSD → Cubism Editor 网格、参数与导出]
    A --> T[05 普通和极限触摸、固定区和回中]
    L --> C[04C 附件贴图 → 2D 骨骼层级与三角蒙皮]
    L --> C2[04C2 杏栗单图拆成五组部位并重新绑定]
    B --> T
    C --> T
    C2 --> T
    T -->|触摸| R[按下、持续按住、滑动与释放]
    R --> T
    T -->|非触屏事件| V[06 触达前已呈现帧 → 续片 → 校验接缝及出口]
    T --> P[07 按版本验包与回归]
    V --> P
```

04C2 从杏栗 948 × 732 的趴窗原图拆出 14 张图层，绑定 41 个关节。待机时双眼先看向窗边，头和鬓发随后跟上。按下打断当前动作，松手回位后再开始待机。[待机原速录像](../skeletal-player/parts/idle.mp4) · [眨眼、视线与触摸接手验收](../skeletal-player/parts/idle-results.json)

桌面和窄屏浏览器各检查了 40 次鼠标按下，并回放从左颊经下巴揉到右颊的手势。原图、拆层与重建命令可在制作步骤中核对。实体压感设备与真人手感仍待验证。[04C2 制作步骤](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/#step-04C2) · [在线试玩](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/parts/index.html) · [连续揉脸实录](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/parts/face-sweep.mp4) · [面部受力基准](../skeletal-player/parts/face-contact-results.json)

杏栗增加了可选的 VTuber 表现。按住头顶时视线上移，揉脸时看向受触的一侧；静息和长按时胸肩仍会呼吸，发梢稍后跟随。闭眼沿本角色的睫毛和肤色绘制。[试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?vtuber=on) · [看同手势原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/vtuber/) · [制作方法和复测](../skeletal-player/benchmark/vtuber/README.md)

第 04C、05 步可从系统触摸一直追到可见画面。播放器实测保留原始画布、系统录屏 PTS、来源帧号和故障出现的环节；慢拖整窗合计 41.4 → 56.1 次更新/秒，包括起动等待；三轮正常短手势仍有 6/9 段在松手告警。长右揉的一次回位有四张源画布，30 Hz 取样只剩头尾两张。[原生实录前后对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/ios-player/diagnostics/) · [归因与逐帧数据](../ios-player/diagnostics/README.md)

## 第 05 步的连续动作回放

沿 03 → 04C → 05 复做时，先为脸和头发各自补完移动后会露出的区域，复合静息图，再绑定面颊、发束与头颈。测外形时保留屏幕坐标，测脸型时扣除头部运动，按母版眼距归一化。这样能沿同一条时间轴追查发顶突然错位、下颌持续变窄或下巴缓慢走样的起点。浏览器报告使用预留的手势轨迹；iOS 的录屏复测单独记录。[分图层和面部绑定](../skeletal-player/rigging-workflow.md) · [交互式时序矩阵](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/temporal/index.html) · [定义与复现](../skeletal-player/benchmark/temporal/README.md) · [浏览器报告](../skeletal-player/benchmark/temporal/results/report.json) · [iOS 回放](../skeletal-player/benchmark/temporal/results/ios-replay.json)

固定杏栗的 42 个美术文件，分别以 30 和 60 Hz 重放同一条完整手势。影片支持按时间跳转到摸头、左颊、右颊、换侧和取消；两版的逐帧数据可以下载。Live2D 分支另有官方样模的原生顶点实验，以及画师关键形的方向、幅度对照协议。[动画对照台](../motion-benchmark/) · [方法、开源库与复跑](../motion-benchmark/README.md)

## 第一关　换姿势后还能否认出角色

[打开杏栗最新社区工作流实测](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/master-image/benchmark/community-test/)。除分项身份和取景外，开始记录下巴到窗沿的间距；窗沿有两组指尖接触仍可能画成站姿。每张都可核对原图、提示词和取景后的交付版本。

1. 参考图与工作母版并排核对。把左右和数量写进角色卡。杏栗要保住铜色 S 弯刘海、橄榄绿虹膜、观看者右鬓四角星夹、右颊三颗雀斑。姿势稿只约束正面趴窗、两指组扣住同一条窗沿、发顶和两侧软颊有可动空间。保存提示词原文、原生输出、取景矩阵和每次尝试的结果。[身份与构图工艺](../master-image/README.md) · [候选模型及输入限制](../models.json)
2. 匿名对照参考和候选，以 114 × 95 与原尺寸复核。每张至少有三名独立真人实际参与。身份、手窗接触、取景、头顶、左右软颊与小窗可读性分别计票；每项至少两票通过且通过多于反对。身份失败先修身份，身份待定先补票。最终图若重画、补饰品或重新取景，要对交接版本复审。[实际评票规则与提示词](../master-image/benchmark/protocol.md) · [四张杏栗候选](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/master-image/benchmark/pilot/review/)
3. `identity` 逐文件核对角色清单登记的参考、工作母版与中性帧。源文件校验也用于制作目录的 `pack`。交付包保留三个摘要和身份特征，设备端用 `verify` 重新解码和校验资产。制作端的 `review` 将角色、参考图摘要、特征清单和最终中性图字节与盲审工单绑定；匹配且静态七项都过，才给出 `readyForLayering: true`。这让旧图、新图和不同角色的选票各归其位。[交接代码](../pipeline.mjs)

在仓库的 `development-paths/window-animation` 下运行。第一条工单同时列出八个制作步骤、六个可选模型工位和各工位产物。

```sh
node pipeline.mjs plan examples/apricot/reference.png
node pipeline.mjs identity examples/apricot/character.json
node master-image/benchmark/benchmark.mjs check master-image/benchmark/pilot/run.json
node pipeline.mjs review examples/apricot/character.json master-image/benchmark/pilot/run.json
```

最后一条会输出 `noMatchingReviewedImage` 并退出 2。当前示例的中性图来自此前选定的杏栗，A/B 工单记录的是后来新出的四张，尚无真人票。审核正式候选时，传入该候选实际登记的角色清单、运行清单、匿名映射键和各评委导出的 JSON，例如 `node pipeline.mjs review character.json run.json key.json reviewer1.json reviewer2.json reviewer3.json`。退出 0 表示静态交接通过；工程样件仍可独立打包做变形实验。

## 第二关　互动怎样才算通过

| 在同一中性帧上检查 | 记录什么 | 杏栗本地分层 v0.1.1 |
| --- | --- | --- |
| 静息与释放 | 全画布重合，固定眼部、指组和窗沿在按拖中保持原位 | 570 × 475 中性合成 270,750 像素一致。27 种分层压力姿势中，固定标注区变化像素为 0 |
| 普通触摸 | 240 × 200 CSS 像素窗口逐侧按下、按住、拖至 15 和 30 像素并释放，同时比较相邻姿势确有响应 | 从按下到拖 30 像素，头顶峰值取样位移由 6.49 到 13.94 设计像素，两颊各由 5.90 到 12.75 |
| 局部形变 | 在可见的驱动层取样。三角形面积比 ≤0 算翻折或退化；正向网格最大/最小奇异值比 ≥3 列为强拉伸 | 旧左颊内拖 30 像素有 24 个翻折或退化、1,440 个强拉伸。新版三个部位共 36 个受测姿势中，两项均为 0，最大拉伸比 2.3395 |
| 身份标记与补底 | 检查右颊雀斑相对位置、极限姿势露底、关补底对照 | 雀斑组内最大位移差 0.33 设计像素。116 项分层检查通过 |
| 动作观感与设备 | 小窗原速看脸颊是否像软组织、发束是否连续、停止和回弹是否自然，再上戒指复核遮指、边缘触控和时延 | 待真人原速审片和戒指实测 |

[看修正前后的实帧与复现命令](../master-image/benchmark/diagnostics/README.md) · [拆层与补绘记录](../layering/README.md) · [在实际窗口试摸](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/demo.html?manifest=./examples/apricot/character.json)

## 三种绑定共用哪些输入

04C 把同一张附件拆成可分别绘制的头发和脸部。脸颊、眼睑和嘴角先在面部上受力，再按原画遮挡次序盖上前发和鬓发。可在任一帧单看头发、单看脸部或恢复合成，并观察共同的头颈、肩腕位姿。第 05 步用同一条手势复测发梢与皮肤的相对运动、露出的底色和手窗支点。[试摸杏栗](../skeletal-player/) · [同帧分层图](../skeletal-player/layer-study.png) · [iOS 运行工程](../ios-player/README.md) · [实现与验收](../skeletal-player/README.md)

本地分层读取 18 张色层、21 张补绘遮罩和 3 张驱动权重。Live2D 读取同源分层 PSD，在 Cubism Editor 中为发束和两颊建立独立网格，作者绘制各参数的中性及两端关键形态。每个区域有横、纵两个驱动量，合计六个。固定指组、窗沿和眼部独立于受力变形器。导出真实模型后还需在中性、按住、双向极限、组合拖动与释放时逐项复测。优先比较同一个角色、同一幅静息画面、同一组输入轨迹。[Cubism 制作与预检](../live2d/README.md)

非触屏事件复用播放器已呈现的干净角色帧。蓝发角色有两条各 24 帧的已编码样片；杏栗已可取父帧，生成服务和杏栗续片仍待接入。每个新片段要复核身份、手窗、接缝前后位移和中性出口。[非触屏调度与验包](../README.md#非触屏事件怎样接视频)
