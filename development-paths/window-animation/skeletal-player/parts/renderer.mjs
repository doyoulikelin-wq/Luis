import { bindWeights } from './motion.mjs';
import { faceLayout, siteAt, startZoneAt } from './face.mjs';

export const partNames = {
  all: '合成',
  hair: '头发',
  face: '脸庞',
  eyes: '眼睛',
  mouth: '嘴巴',
  hands: '双手',
};
export const colors = {
  hair: '#ffc06c',
  face: '#ff9e96',
  eyes: '#86ded6',
  mouth: '#ff81aa',
  hands: '#91c6ff',
  body: '#d8c599',
};

function axis(lo, hi, spacing, extra = []) {
  const count = Math.max(1, Math.ceil((hi - lo) / spacing));
  const values = Array.from({ length: count + 1 }, (_, i) => lo + ((hi - lo) * i) / count);
  return [...new Set([...values, ...extra.filter((x) => x > lo && x < hi)])].sort((a, b) => a - b);
}

// Trace the painted lash through the outer wing, crown and inner corner.
// These coordinates are for the left eye at the reference interocular distance;
// the right eye reflects about its own iris. The closed seam bows toward the cheek.
const lashProfile = [
  // x, centre of open lash, closed seam, lower extent of open aperture
  [248, 438, 435, 453], [272, 446, 454, 464], [286, 444, 465, 480],
  [299, 427, 470, 494], [317, 415, 477, 507], [337, 411, 482, 513],
  [357, 411, 482, 514], [377, 416, 477, 511], [394, 425, 467, 506],
  [407, 439, 452, 490], [416, 449, 449, 452],
];

function eyelidGeometry(rig, eye, x, y, right, band, offset = 0, vertex = null) {
  const unit = rig.interocular / 216.399;
  const refX = 359.15 + (right ? eye[0] - x : x - eye[0]) / unit;
  const refY = 464.47 + (y - eye[1]) / unit;
  let index = 1;
  while (index < lashProfile.length - 1 && lashProfile[index][0] < refX) index++;
  const a = lashProfile[index - 1], b = lashProfile[index];
  const t = Math.max(0, Math.min(1, (refX - a[0]) / (b[0] - a[0])));
  const lash = a[1] + (b[1] - a[1]) * t;
  const closed = a[2] + (b[2] - a[2]) * t;
  const lower = a[3] + (b[3] - a[3]) * t;
  if (vertex) {
    const fade = value => { const u = Math.min(1, Math.max(0, value)); return u * u * (3 - 2 * u); };
    // The painted iris rim crosses all three eye plates. Slide them together in
    // the aperture while pinning the corners, upper lash border and lower rim.
    const u = (refX - 284) / 128;
    const shared = fade(u / 0.24) * fade((1 - u) / 0.24)
      * fade((refY - lash + 11) / 23) * fade((lower - refY + 4) / 18);
    vertex.pupilWeight = vertex.influences.find(([id]) => id.startsWith('pupil'))?.[1] ?? 0;
    vertex.gazeWeight = shared;
  }
  if (band) {
    band[offset] = refY - lash;
    band[offset + 1] = refY - (lower + 5);
    band[offset + 2] = refY - closed;
  }
  // Keep the painted lash and wing as the ink tapers toward the closed seam.
  return (closed - lash - 0.68 * (refY - lash)) * unit;
}

export function meshFor(rig, layer) {
  const [x0, y0, x1, y1] = layer.rect;
  const spacing =
    {
      hair: rig.interocular * 0.058,
      face: rig.interocular * 0.034,
      hands: rig.interocular * 0.028,
      eyes: rig.interocular * 0.035,
      mouth: rig.interocular * 0.019,
    }[layer.group] ?? Infinity;
  const xs = axis(x0, x1, spacing),
    ys = axis(y0, y1, spacing, layer.group === 'hands' ? [rig.railY - 1, rig.railY] : []);
  const vertices = [],
    uv = [],
    triangles = [];
  const right = layer.id.endsWith('Right');
  const eye = layer.group === 'eyes' ? rig.bindPoints[right ? 'eyeRight' : 'eyeLeft'] : null;
  const isLash = layer.id.startsWith('lash');
  const blinkBand = [];
  for (const y of ys)
    for (const x of xs) {
      const influences = bindWeights(rig, layer, x, y).filter(([, w]) => w > 1e-8);
      const vertex = { x, y, influences };
      if (eye) {
        if (isLash) vertex.lidTravel = eyelidGeometry(rig, eye, x, y, right, null, 0, vertex);
        else eyelidGeometry(rig, eye, x, y, right, blinkBand, blinkBand.length, vertex);
      }
      vertices.push(vertex);
      uv.push((x - x0) / (x1 - x0), (y - y0) / (y1 - y0));
    }
  for (let row = 1; row < ys.length; row++)
    for (let column = 1; column < xs.length; column++) {
      const i = row * xs.length + column,
        a = i - xs.length - 1,
        b = a + 1,
        c = i - 1;
      triangles.push(a, b, c, b, i, c);
    }
  return {
    layer,
    vertices,
    eyeId: eye ? (right ? 'eyeRight' : 'eyeLeft') : null,
    columns: xs.length,
    uv: new Float32Array(uv),
    triangles: new Uint16Array(triangles),
    blinkBand: blinkBand.length ? new Float32Array(blinkBand) : null,
  };
}

export function skinMesh(mesh, pose, dest = new Float32Array(mesh.vertices.length * 2), depth) {
  let gazeX = 0, gazeY = 0;
  if (mesh.eyeId && pose.gazeOffset?.some(value => value !== 0)) {
    const [gx, gy] = pose.gazeOffset;
    const [a, b, c, d] = pose.byId.get(mesh.eyeId).skin;
    gazeX = a * gx + c * gy;
    gazeY = b * gx + d * gy;
  }
  for (let i = 0; i < mesh.vertices.length; i++) {
    const { x, y, influences, lidTravel, gazeWeight, pupilWeight } = mesh.vertices[i];
    const drawnY = lidTravel && pose.blink ? y + lidTravel * pose.blink : y;
    let px = 0,
      py = 0,
      pz = 0;
    for (const [id, w] of influences) {
      const bone = pose.byId.get(id);
      const [a, b, c, d, tx, ty] = bone.skin;
      px += w * (a * x + c * drawnY + tx);
      py += w * (b * x + d * drawnY + ty);
      if (depth) pz += w * (bone.depth ?? 0);
    }
    if (gazeX || gazeY) {
      const weight = gazeWeight * (1 - (pose.blink ?? 0)) - pupilWeight;
      px += weight * gazeX;
      py += weight * gazeY;
    }
    dest[2 * i] = px;
    dest[2 * i + 1] = py;
    if (depth) depth[i] = pz;
  }
  return dest;
}

// Invert the same posed triangle that WebGL draws to find the source texel under the cursor.
function texelAt(mesh, x, y) {
  const { xy, triangles, uv, layer } = mesh;
  const width = layer.rect[2] - layer.rect[0],
    height = layer.rect[3] - layer.rect[1];
  for (let k = 0; k < triangles.length; k += 3) {
    const a = 2 * triangles[k],
      b = 2 * triangles[k + 1],
      c = 2 * triangles[k + 2];
    const ax = xy[a],
      ay = xy[a + 1],
      bx = xy[b],
      by = xy[b + 1],
      cx = xy[c],
      cy = xy[c + 1];
    if (
      x < Math.min(ax, bx, cx) ||
      x > Math.max(ax, bx, cx) ||
      y < Math.min(ay, by, cy) ||
      y > Math.max(ay, by, cy)
    )
      continue;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-8) continue;
    const s = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area;
    const t = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
    if (s < 0 || t < 0 || s + t > 1) continue;
    const u = (1 - s - t) * uv[a] + s * uv[b] + t * uv[c];
    const v = (1 - s - t) * uv[a + 1] + s * uv[b + 1] + t * uv[c + 1];
    return (
      Math.min(height - 1, Math.max(0, Math.floor(v * height))) * width +
      Math.min(width - 1, Math.max(0, Math.floor(u * width)))
    );
  }
  return -1;
}

function program(gl) {
  const sources = [
    [
      gl.VERTEX_SHADER,
      `attribute vec2 point, uv;
       attribute vec3 blinkBand;
       uniform vec4 camera;
       uniform float blink;
       varying vec2 aperture;
       varying vec2 tex;
       varying float worldY;
       void main() {
         vec2 p = (point - camera.xy) / camera.zw;
         gl_Position = vec4(2.0 * p.x - 1.0, 1.0 - 2.0 * p.y, 0, 1);
         aperture = vec2(mix(blinkBand.x, blinkBand.z, blink),
                         mix(blinkBand.y, blinkBand.z, blink * blink));
         // Reveal the original antialiasing around the open lash without a first-frame cut.
         float margin = 90.0 * (1.0 - smoothstep(0.0, 0.10, blink));
         aperture += vec2(margin, -margin);
         tex = uv;
         worldY = point.y;
       }`,
    ],
    [
      gl.FRAGMENT_SHADER,
      `precision highp float;
       uniform sampler2D plate;
       uniform float clipY;
       varying vec2 aperture;
       varying vec2 tex;
       varying float worldY;
       void main() {
         if (worldY >= clipY || aperture.x < 0.0 || aperture.y > 0.0) discard;
         gl_FragColor = texture2D(plate, tex);
       }`,
    ],
  ];
  const link = gl.createProgram();
  for (const [kind, source] of sources) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(link, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(link);
  if (!gl.getProgramParameter(link, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(link));
  return link;
}

export function groupCamera(rig, view) {
  const [w, h] = rig.size;
  if (view === 'all') return [0, 0, w, h];
  const parts = rig.layers.filter((part) => part.group === view);
  const left = Math.min(...parts.map((p) => p.rect[0])),
    right = Math.max(...parts.map((p) => p.rect[2]));
  const top = Math.min(...parts.map((p) => p.rect[1])),
    bottom = Math.max(...parts.map((p) => p.rect[3]));
  const crop = Math.max(
    (right - left) * 1.2,
    ((bottom - top) * 1.18 * w) / h,
    rig.interocular * (view === 'mouth' ? 0.63 : 0.94),
  );
  return [(left + right - crop) / 2, (top + bottom - (crop * h) / w) / 2, crop, (crop * h) / w];
}

function zoneInView(zone, view) {
  return view === 'all' || view === (zone === 'head' ? 'hair' : 'face');
}

export function createPlayer(canvas, rig, images, soloImages = {}) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) throw Error('此浏览器未启用 WebGL，可观看下方的动作实录。');
  rig.bindPoints = Object.fromEntries(rig.bones.map((b) => [b.id, b.at]));
  canvas.width = rig.size[0];
  canvas.height = rig.size[1];
  const pipeline = program(gl);
  gl.useProgram(pipeline);
  const pointLoc = gl.getAttribLocation(pipeline, 'point'),
    uvLoc = gl.getAttribLocation(pipeline, 'uv'),
    bandLoc = gl.getAttribLocation(pipeline, 'blinkBand');
  const cameraLoc = gl.getUniformLocation(pipeline, 'camera'),
    clipLoc = gl.getUniformLocation(pipeline, 'clipY'),
    blinkLoc = gl.getUniformLocation(pipeline, 'blink');
  function buffer(target, array, hint) {
    const id = gl.createBuffer();
    gl.bindBuffer(target, id);
    gl.bufferData(target, array, hint);
    return id;
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  function upload(image) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const prop of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, prop, gl.LINEAR);
    for (const prop of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, prop, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return texture;
  }
  const meshes = rig.layers.map((layer, i) => {
    const mesh = meshFor(rig, layer);
    const texture = upload(images[i]);
    const soloTexture = soloImages[layer.id] ? upload(soloImages[layer.id]) : texture;
    const xy = new Float32Array(mesh.uv.length);
    return {
      ...mesh,
      xy,
      texture,
      soloTexture,
      bandBuffer: mesh.blinkBand ? buffer(gl.ARRAY_BUFFER, mesh.blinkBand, gl.DYNAMIC_DRAW) : null,
      pointBuffer: buffer(gl.ARRAY_BUFFER, xy, gl.DYNAMIC_DRAW),
      uvBuffer: buffer(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW),
      indexBuffer: buffer(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles, gl.STATIC_DRAW),
    };
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enableVertexAttribArray(pointLoc);
  gl.enableVertexAttribArray(uvLoc);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const draw = (pose, view = 'all') => {
    const camera = groupCamera(rig, view);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4fv(cameraLoc, camera);
    const blink = pose.blink ?? 0;
    gl.uniform1f(blinkLoc, blink);
    for (const mesh of meshes) {
      const group = mesh.layer.group;
      if (view !== 'all' && group !== view) continue;
      skinMesh(mesh, pose, mesh.xy);
      if (blink >= 1 && mesh.bandBuffer) continue;
      if (blink > 0 && mesh.bandBuffer) {
        gl.enableVertexAttribArray(bandLoc);
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.bandBuffer);
        // A moving pupil passes beneath the same lid as the white. Evaluate its
        // aperture at the drawn vertex in the eye frame, independently of iris UV.
        const right = mesh.layer.id.endsWith('Right');
        const eye = pose.byId.get(right ? 'eyeRight' : 'eyeLeft');
        const [a, b, c, d, tx, ty] = eye.skin;
        const det = a * d - b * c;
        for (let i = 0; i < mesh.vertices.length; i++) {
          const px = mesh.xy[2 * i] - tx, py = mesh.xy[2 * i + 1] - ty;
          eyelidGeometry(rig, eye.at, (d * px - c * py) / det, (a * py - b * px) / det,
                         right, mesh.blinkBand, 3 * i);
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.blinkBand);
        gl.vertexAttribPointer(bandLoc, 3, gl.FLOAT, false, 0, 0);
      } else {
        gl.disableVertexAttribArray(bandLoc);
        gl.vertexAttrib3f(bandLoc, 1, -1, 0);
      }
      gl.uniform1f(
        clipLoc,
        view === 'all' && group !== 'stage' && group !== 'hands' ? rig.railY : rig.size[1] * 4,
      );
      gl.bindTexture(gl.TEXTURE_2D, view === 'all' ? mesh.texture : mesh.soloTexture);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pointBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.xy);
      gl.vertexAttribPointer(pointLoc, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuffer);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
      gl.drawElements(gl.TRIANGLES, mesh.triangles.length, gl.UNSIGNED_SHORT, 0);
    }
    return camera;
  };
  const pixels = new WeakMap();
  function alphaAt(image, texel) {
    if (!pixels.has(image)) {
      const surface = document.createElement('canvas');
      surface.width = image.naturalWidth;
      surface.height = image.naturalHeight;
      const ctx = surface.getContext('2d');
      ctx.drawImage(image, 0, 0);
      pixels.set(image, ctx.getImageData(0, 0, surface.width, surface.height).data);
    }
    return pixels.get(image)[4 * texel + 3];
  }
  function onCharacter(zone, view, x, y) {
    if (view === 'all' && y >= rig.railY) return false;
    for (let i = meshes.length - 1; i >= 0; i--) {
      const mesh = meshes[i],
        { group, id } = mesh.layer;
      if (group === 'stage' || (view !== 'all' && group !== view)) continue;
      const texel = texelAt(mesh, x, y);
      if (texel < 0) continue;
      const image = view === 'all' ? images[i] : (soloImages[id] ?? images[i]);
      if (alphaAt(image, texel) < 48) continue;
      if (zone === 'chin') return group === 'face';
      return group === 'hair' || group === 'face' || group === 'eyes';
    }
    return false;
  }
  draw.pick = (pose, view, point) => {
    const frame = faceLayout(rig),
      site = siteAt(rig, point, pose);
    const zone = startZoneAt(frame, site);
    if (!zone || !zoneInView(zone, view)) return null;
    const [x, y] = point;
    if (!onCharacter(zone, view, x, y)) return null;
    // Trim both bounds to their shared visible silhouette, including occluding
    // fingers. Reflect in the skull frame so the edges still match on a tilted head.
    const [a, b] = pose.byId.get('face').skin;
    const across = 2 * site.u * frame.d;
    return onCharacter(zone, view, x - a * across, y - b * across) ? zone : null;
  };
  return draw;
}

export function drawGuides(
  canvas,
  rig,
  pose,
  camera,
  view,
  { bones, pointer, zones, soloPointer = false },
) {
  if (canvas.width !== rig.size[0] || canvas.height !== rig.size[1])
    [canvas.width, canvas.height] = rig.size;
  const ctx = canvas.getContext('2d');
  const [x, y, w, h] = camera;
  const sx = canvas.width / w,
    sy = canvas.height / h;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (zones) {
    const frame = faceLayout(rig);
    ctx.save();
    ctx.scale(sx, sy);
    ctx.translate(-x, -y);
    ctx.transform(...pose.byId.get('face').skin);
    ctx.translate(frame.x, frame.y);
    ctx.scale(frame.d, frame.d);
    ctx.lineWidth = 3 / (frame.d * sx);
    for (const [id, [l, t, r, b]] of Object.entries(frame.startZones)) {
      if (!zoneInView(id, view)) continue;
      ctx.strokeStyle = id === 'head' ? '#ffffff' : '#39d26f';
      ctx.beginPath();
      if (id === 'chin')
        ctx.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, 2 * Math.PI);
      else ctx.rect(l, t, r - l, b - t);
      ctx.stroke();
    }
    ctx.restore();
  }
  const xy = (bone) => [(bone.point[0] - x) * sx, (bone.point[1] - y) * sy];
  const visible = pose.bones.filter((b) => b.group !== 'stage' && (view === 'all' || b.group === view));
  if (bones) {
    function link(from, b, soft = false) {
      const a = xy(from),
        end = xy(b);
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...end);
      ctx.strokeStyle = 'rgba(34,24,24,.80)';
      ctx.lineWidth = soft ? 3.1 : 5.5;
      ctx.stroke();
      ctx.strokeStyle = colors[b.group];
      ctx.lineWidth = soft ? 1.6 : 2.7;
      ctx.stroke();
    }
    for (const b of visible) {
      const parent = pose.byId.get(b.parent);
      if (parent && parent.group === b.group && !b.tissue) link(parent, b);
    }
    if ((view === 'all' || view === 'face') && pose.byId.has('jawInnerLeft')) {
      const edges = [
        ['cheekUpper', 'cheek'],
        ['cheekUpper', 'cheekInner'],
        ['cheek', 'cheekOuter'],
        ['cheek', 'cheekLower'],
        ['cheekInner', 'cheekLower'],
        ['cheekOuter', 'jawOuter'],
        ['jawOuter', 'cheekLower'],
        ['cheekLower', 'jawInner'],
        ['jawOuter', 'jawInner'],
      ];
      for (const side of ['Left', 'Right']) {
        for (const [a, b] of edges) link(pose.byId.get(a + side), pose.byId.get(b + side), true);
        link(pose.byId.get('jawInner' + side), pose.byId.get('jaw'), true);
      }
    }
    for (const b of visible) {
      const [bx, by] = xy(b);
      ctx.fillStyle = colors[b.group];
      ctx.strokeStyle = '#382921';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (b.id.startsWith('pin') || b.id === 'jaw') ctx.rect(bx - 4, by - 4, 8, 8);
      else ctx.arc(bx, by, 4 + Math.min(3.5, Math.abs(b.depth ?? 0) * 0.21), 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (pointer && (view === 'all' || soloPointer) && pose.pointer) {
    const px = (pose.pointer[0] - x) * sx,
      py = (pose.pointer[1] - y) * sy;
    ctx.beginPath();
    ctx.arc(px, py, 13, 0, 2 * Math.PI);
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, 2 * Math.PI);
    ctx.fillStyle = 'white';
    ctx.fill();
  }
}
