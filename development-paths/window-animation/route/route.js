const stepsView = document.querySelector('#steps');
const zoneOverlay = document.querySelector('#zones');
const github = 'https://github.com/doyoulikelin-wq/Luis/blob/main/development-paths/window-animation/';
const materials = {
  '01': [['身份特征与三份原图摘要','../examples/apricot/character.json']],
  '02': [['社区工作流与同批对照','../master-image/benchmark/community-test/'],['本轮匿名评审','../master-image/benchmark/community-test/review/'],['首轮匿名评审','../master-image/benchmark/pilot/review/'],['首轮提示词 A',github+'master-image/benchmark/prompts/apricot-A.txt'],['首轮提示词 B',github+'master-image/benchmark/prompts/apricot-B.txt'],['首轮票数','../master-image/benchmark/pilot/score.json']],
  '03': [['图层、权重与补底查看器','../layering/'],['工艺与复现',github+'layering/README.md'],['发、脸、手窗的遮罩和遮挡补绘',github+'skeletal-player/rigging-workflow.md']],
  '04A': [['打开触摸角色','../demo.html?manifest=./examples/apricot/character.json'],['逐姿势实帧','../master-image/benchmark/diagnostics/apricot-poses-current.png']],
  '04B': [['真实 Cubism 样模的逐顶点结果','../motion-benchmark/cubism/mark-results.json'],['查看交接及预检','../live2d/'],['下载杏栗 PSD','../live2d/apricot.psd'],['参数表','../live2d/apricot.binding.json']],
  '04C': [['杏栗的控制链、开关跳帧与原生复核',github+'skeletal-player/benchmark/vtuber/review.md'],['试摸 VTuber 版杏栗','../skeletal-player/?vtuber=on'],['打开可互动的 2D 骨骼播放器','../skeletal-player/'],['给面颊、发束与肩腕绑骨',github+'skeletal-player/rigging-workflow.md'],['单看头发','../skeletal-player/?layer=hair'],['单看脸部','../skeletal-player/?layer=face'],['看发脸分层前后的原速对照','../skeletal-player/#comparison'],['iOS 离线 App 与运行方法',github+'ios-player/README.md'],['iPhone 模拟器实录','../ios-player/demo.mp4'],['同帧骨架录像','../skeletal-player/interaction.mp4'],['骨骼、蒙皮与触区',github+'skeletal-player/README.md']],
  '05': [
    ['VTuber 开关与同手势原速对照','../skeletal-player/benchmark/vtuber/'],
    ['iOS 摸头、揉脸原速前后对照','../ios-player/diagnostics/'],
    ['慢揉起动与松手对照','../ios-player/diagnostics/?zone=left&pass=long'],
    ['原画布、录屏与三帧溯源',github+'ios-player/diagnostics/README.md'],
    ['外形跳变与脸型偏移的逐帧矩阵','../skeletal-player/benchmark/temporal/index.html'],
    ['指标定义、阈值与留出评测',github+'skeletal-player/benchmark/temporal/README.md'],
    ['浏览器时序评测报告','../skeletal-player/benchmark/temporal/results/report.json'],
    ['检测位置与裁剪窗口','../skeletal-player/benchmark/temporal/results/regions.png'],
    ['历史两版同手势对照','../skeletal-player/benchmark/temporal/results/history.json'],
    ['iOS 揉脸告警实帧','../skeletal-player/benchmark/temporal/results/ios-replay-worst.png'],
    ['iOS 录屏独立复测记录','../skeletal-player/benchmark/temporal/results/ios-replay.json'],
    ['2D 骨骼验收数据','../skeletal-player/benchmark/results.json'],['看连续动作与两版特写','../motion-benchmark/'],['60 Hz 逐帧报告','../motion-benchmark/results-60hz.json'],['修正前的网格','../master-image/benchmark/diagnostics/apricot-warp.png'],['修正后的网格','../master-image/benchmark/diagnostics/apricot-warp-current.png'],['逐项测量','../master-image/benchmark/diagnostics/apricot-warp-current.json']
  ],
  '06': [['试晃动与语音续片','../continuation.html'],['尾帧调度代码',github+'continuation.mjs']],
  '07': [['封包与校验代码',github+'pipeline.mjs'],['复现命令',github+'README.md']]
};

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(response.status+' '+path);
  return response.json();
}

function showStep() {
  const node = document.getElementById(location.hash.slice(1));
  if (node?.tagName === 'DETAILS') {
    node.open = true;
    node.scrollIntoView({block:'start'});
  }
}

function renderSteps({steps, sources}) {
  const rows = steps.map(step => {
    const key = step.title.match(/^\s*(\d{2}[A-Z]?\d*)\s/)?.[1];
    const details = document.createElement('details');
    if (key) details.id = 'step-'+key;
    details.open = key === '01';
    const summary = document.createElement('summary');
    const title = element('span',step.title);
    title.className = 'step-title';
    const status = element('span',step.status);
    status.className = 'status';
    summary.append(title,status);
    const list = document.createElement('dl');
    list.append(element('dt','制作方法'),element('dd',step.method),element('dt','交付与验收'),element('dd',step.delivery));
    const prefix = '第 '+key+' 步 · ';
    const samples = materials[key] ?? sources
      .filter(source => source.label.startsWith(prefix))
      .map(source => [source.label.slice(prefix.length),source.url]);
    if (samples.length) {
      const links = document.createElement('dd');
      for (const [label,url] of samples) {
        const link = element('a',label);
        link.href = url;
        links.append(link);
      }
      list.append(element('dt','样件与代码'),links);
    }
    details.append(summary,list);
    return details;
  });
  stepsView.replaceChildren(...rows);
  showStep();
}

function drawZones(character) {
  const {width,height} = character.canvas;
  zoneOverlay.setAttribute('viewBox',[0,0,width,height].join(' '));
  const colors = {head:'#68e4da',left:'#ffa896',right:'#ffe485'};
  for (const {id,rect,anchor} of character.touchZones) {
    const [left,top,right,bottom] = rect;
    const paint = (tag,attributes) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
      for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
      zoneOverlay.append(node);
    };
    paint('rect',{x:left*width,y:top*height,width:(right-left)*width,height:(bottom-top)*height,fill:colors[id],'fill-opacity':0.20,stroke:colors[id],'stroke-width':4,'stroke-dasharray':'8 5'});
    paint('circle',{cx:anchor[0]*width,cy:anchor[1]*height,r:8,fill:colors[id],stroke:'#161916','stroke-width':3});
  }
}

if (location.protocol === 'file:') {
  location.replace('https://doyoulikelin-wq.github.io/Luis/development-paths/window-animation/route/'+location.hash);
} else {
  document.querySelector('#show-zones').addEventListener('change',event => {
    zoneOverlay.toggleAttribute('hidden',!event.target.checked);
  });
  addEventListener('hashchange',showStep);
  // Expand before the browser jumps, including when the target already matches the URL.
  document.querySelector('.flow').addEventListener('click',event => {
    const link = event.target.closest('a');
    if (!link) return;
    const target=document.getElementById(link.hash.slice(1));
    if (target) target.open=true;
  });
  json('../../../lamd/roadmap/nodes/tech-back-visual.json').then(node => renderSteps(node.production)).catch(error => {
    stepsView.textContent = '制作步骤载入失败。请刷新页面，或使用页首的后端技术路线入口。 '+error.message;
  });
  json('../examples/apricot/character.json').then(drawZones).catch(() => {
    const label = document.querySelector('.section-heading label');
    label.textContent = '触区清单载入失败，请刷新页面。';
  });
}
