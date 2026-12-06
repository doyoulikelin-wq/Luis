# Luis

[杏栗动作技术复审](development-paths/window-animation/skeletal-player/benchmark/vtuber/review.md)整理了五个 Zerolan 仓库的驱动链路、开关时单帧跳变的修复及模拟器原片重测，可直接查看[修前/修后眼部实帧](development-paths/window-animation/skeletal-player/benchmark/vtuber/switch-eyes.png)。

杏栗会趴在窗沿呼吸、眨眼，目光偶尔移向窗边，头和发梢慢半拍跟上。她的头发、脸庞、眼睛、嘴巴和双手从同一张趴窗图拆出。按住画中的脸颊可以沿下颌一路揉到另一侧，轻摸下巴中央会带动两边下颊。[在线试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/parts/index.html) · [04C2 制作步骤](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/#step-04C2) · [一次性制作提示词](.agents/skills/rig-apricot-portrait/SKILL.md) · [连续揉脸与摸下巴实录](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/parts/face-sweep.mp4)

[在手机上打开蓝发角色小窗](https://doyoulikelin-wq.github.io/Luis/platform/web/window/) · 支持点按、长按、长按拖拽和滑动。按住黑窗后左右拖动，中途折回可观察视线和头部的跟随差异。

[在线试玩蓝鲸女仆全身 VTuber](https://doyoulikelin-wq.github.io/Luis/development-paths/fullbody-vtuber/player/) · [看有声演示](https://doyoulikelin-wq.github.io/Luis/development-paths/fullbody-vtuber/benchmark/demo.mp4)。同一款「杏栗小窗」App 顶部可切换到全身舞台。蓝鲸会鞠躬、眨眼，也能跟随本地音频开口。[制作方法、角色资产与验收](development-paths/fullbody-vtuber/README.md)

Luis 从上半身虚拟角色小窗起步，现有上半身和全身两种运行入口。仓库分为两部分：**benchmark** 定义如何判断一个角色可交付、如何比较模型和工作流；**platform** 在网页播放角色与动作，能导出相同输入供独立复核。趴窗角色的 iOS App 已在 iPhone 模拟器运行。

| 部分 | 已经可以做什么 | 入口 |
| --- | --- | --- |
| Benchmark 构建 | 26 项通用角色检查、18 项动作专项检查、审核员校准、单变量及 2×2 对照。用带时间戳的三维轨迹检查骨段伸长、连接间隙、肘部屈曲、速度与采样。 | [通用题库与用法](benchmark/README.md) · [动作专项](benchmark/motion-review.md) · [全流程消融计划](benchmark/experiments/README.md) |
| 运行平台 | 浏览器内置一个三维诊断角色。待机、点头、挥手可暂停、打断、逐帧回放和叠加骨架，可重现拉长、脱节和抖动。角色试用支持名称、配色、两种回应风格、独立本机称呼记忆和公开角色包导入导出。 | [网页与启动方式](platform/README.md) · [角色包协议](platform/contracts/character-package.schema.json) · [示例动作轨迹](platform/demo/nod.luis.json) |

「杏栗小窗」在 iOS 本地运行 2D 骨骼播放器。可直接摸头、揉脸，在同一帧切换合成、头发和脸部。App 内置角色、动作和对照录像。[iOS 工程与模拟器运行方法](development-paths/window-animation/ios-player/README.md) · [模拟器实录](development-paths/window-animation/ios-player/demo.mp4) · [网页试摸](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/)

![网页中暂停到挥手第 50 帧，骨架叠加显示合成的肘部脱节。](platform/demo/preview.webp)

*网页实录：同一动作切到「前臂脱节」并暂停，可以对照骨段末端与前臂起点。*

杏栗增加了可选的 VTuber 表现。按住头顶时视线上移，揉脸时看向受触的一侧；静息和长按时胸肩仍会呼吸，发梢稍后跟随。闭眼沿本角色的睫毛和肤色绘制。[试摸杏栗](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/?vtuber=on) · [看同手势原速对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/vtuber/)

杏栗模拟器在持续慢揉时，左脸从手指移动到画面可测变化由 551 ms 降到 235 ms。常规短手势的 30 Hz 录屏仍有 6/9 段在揉脸放手时告警，可看原速影片并查回对应画布。[iOS 手势前后对照](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/ios-player/diagnostics/) · [查 109 张原生画面的编号、时刻与校验值](development-paths/window-animation/ios-player/diagnostics/results/historical-native.json)

## 开发路径探讨

[三条角色动画路线对照](development-paths/README.md)比较外接 Tripo 制模与实时骨骼、共享首尾姿态的视频、序列帧与图集。包含制作输入、打断策略、Web 与 iOS 成本，以及按同一批素材做消融的办法。

[趴窗角色 2.5D 动画管线](development-paths/window-animation/README.md)包含三处可触范围、局部形变、触达前尾帧续片、可运行的制作与验包命令，以及暂未选定的模型工位。

杏栗的制作手册记录如何把发、脸、手和窗沿分别归层，补齐动作会露出的皮肤，再绑定面颊、发束和身体。动作验收同时看屏幕上的外形有没有突然跳动，以及扣除整头运动后眼距、下颌和下巴能否保持角色特征。可以在逐帧页面查看哪段动作触发了哪项指标。[分层与面部骨骼工艺](development-paths/window-animation/skeletal-player/rigging-workflow.md) · [逐帧查看外形和脸型](https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/skeletal-player/benchmark/temporal/index.html) · [指标、实验设计与复现](development-paths/window-animation/skeletal-player/benchmark/temporal/README.md)

## 启动与复现

在仓库根目录用 Python 3 启动静态网页，然后打开[角色小窗](http://127.0.0.1:8774/)或[角色动作工作台](http://127.0.0.1:8774/platform/web/)。启动脚本会为浏览器模块、WebP 图片和字体返回正确的媒体类型。无需 API 密钥或安装前端依赖。

```sh
python serve.py
```

另开终端执行下列命令。网页导出的骨骼 JSON 可直接替换第二条命令的输入。合成动作消融需要可用的 Node 和 Python，运行方式见[实验说明](benchmark/experiments/README.md)。

```sh
python3 benchmark/bench.py validate --cases benchmark/motion-cases.jsonl
python3 benchmark/motion.py platform/demo/nod.luis.json --profile benchmark/experiments/rig-profile.json
python3 benchmark/ablate.py check full no_recall --plan benchmark/experiments/pipeline-plan.json
```

手机角色的[触摸失活与恢复 benchmark](benchmark/touch/README.md)覆盖多指竞争、系统接管和页面返回。[缓存返回与拖拽松手的修复消融](benchmark/touch/results/return-release/README.md)保留修复前基线、单项修复与组合复测结果。

## 当前实验结果

- **骨长约束 × 端点重连。** 给同一个假人的三条动作同时注入伸长和脱节。只修骨长后仍保留 91.79 mm 的连接间隙，只做重连仍保留 58% 的骨长误差。两项都开时，这两个误差才回到浮点精度范围。[实验结果与复现](benchmark/experiments/README.md)
- **回应风格 × 本机记忆授权。** 用浏览器走角色制作、导出、导入、新实例试用、刷新和动作轨迹回放。分别验证两种风格和同意/不同意保留称呼的行为。[执行记录](benchmark/experiments/web-flow-results.json)

## 机构制作与角色运行架构

```mermaid
flowchart LR
  A["机构素材与人设指导"] --> B["模板推荐、组装与绑定"]
  B --> C["动作重定向与修整"]
  C --> D["角色包校验、版本与发布"]
  D --> W["网页播放器"]
  D --> I["后续 iOS 播放器"]
  P["角色卡与动作选择"] --> W
  M["用户授权的实例记忆"] --> P
  W --> E["帧、轨迹、事件与会话证据"]
  E --> R["程序测量、AI 盲评和人工金标"]
  R --> X["同素材配对消融"]
```

机构后台的目标职责是管理租户、模板、授权素材、制作节点、审核版本和发布记录。生成服务、记忆服务与播放器通过版本化协议接入。正式发布的角色包携带角色设定、资产和许可信息。用户与角色实例共同经历的事件存放于独立的私人空间。网页初版用内置母版、固定场景脚本和浏览器本机存储跑通其中一段；云端机构后台、任意立绘生成、模型推理、生产记忆服务及 iOS 真机为后续工作。[组件边界与迁移](platform/README.md)

**如何做技术取舍。** 固定输入、动作脚本、设备、评审员和重试预算。关闭一个节点或更换同一接口下的模型，重新跑完整流程，既看中间失效位置，也看最终交付率、错放率、返修时间和费用。静态网格检查、实际渲染、后台日志和人工判断各有观测范围；严重脱节或隐私串用逐例处理，不用其他项目的高分抵消。[实验登记与判读](benchmark/experiments/README.md)

## 借鉴的社区项目

| 来源 | 对 Luis 的工程启发 |
| --- | --- |
| [dsh-pet](https://github.com/PC2005-cloud/dsh-pet) | 动作白名单、实例人格和记忆接口。视频动作包与实时三维角色应分别声明播放能力。上游代码和原角色形象适用不同许可。 |
| [ComfyUI-H3-Subject-Replace](https://github.com/LoveWood233/ComfyUI-H3-Subject-Replace) | 参考图、动作母片、提示词和输出可形成可复跑的离线生产节点。以短片交付时参加视频项目评审，不能仅凭 MP4 判定骨骼、蒙皮或实时打断能力。[上游权重条件](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) |
| [CharacterStudio](https://github.com/M3-org/CharacterStudio) · [VRM/VRMA](https://vrm.dev/en/vrma/) | 预绑定模板、部件与角色包可独立演进；预览上半身可以保留完整的人形骨架。这是正式资产导入的候选路线。 |
| [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator) · [VBench](https://github.com/Vchitect/VBench) | 文件规范校验与视频时序、外观分项评测解决不同问题；另补本项目需要的关节连接、半身窗口和交互测试。 |
| [Inspect AI](https://github.com/UKGovernmentBEIS/inspect_ai) · [LongMemEval](https://github.com/xiaowu0162/LongMemEval) | 用例、候选运行和评分器独立版本化；记忆须检查跨会话、更新和未知时的回答。 |

蓝发角色小窗使用本项目确认的角色示意图。三维诊断角色与视觉测试样例采用程序绘图。上述社区模型、权重、角色素材和商业商标并未作为 Luis 的演示资产发布。
