'use client'
import { useEffect, useRef } from 'react'
import { adrasUrl, palette as colorsOf, TALL } from '@/lib/adras'
import { camera, clothTexture, hex, picture, program, unit, type V3 } from '@/lib/gl'

/**
 * Adras matosi 3D da: maktab nomidan to'qilgan naqsh ipakdek to'lqinlanadi.
 * bolt: top (rulon)dan yoyilib oqadi. field: butun maydonni qoplaydi. loom: dastgohdagi mato, `woven` ulushi to'qilgan.
 * Kutubxonasiz, sof WebGL2. WebGL bo'lmasa, ostidagi tekis naqsh ko'rinib turadi.
 */
export type SilkMode = 'bolt' | 'field' | 'loom'

const VERT = `#version 300 es
precision highp float;
in vec2 a;
uniform mat4 uView; uniform float uT, uLen, uWide, uRoll; uniform highp int uMode; uniform vec3 uTouch;
out vec3 vP, vN, vTan; out vec2 vC;
const float PI = 3.14159265;
vec3 bolt(float s, float z) {
  float turns = 4.0, r0 = .16, r1 = uRoll, end = PI * .5 + turns * 2.0 * PI;
  float rolled = (r0 + r1) * .5 * turns * 2.0 * PI;
  vec2 c = vec2(2.3, .25);
  if (s < rolled) {
    float k = s / rolled, r = mix(r0, r1, k), th = PI * .5 + k * turns * 2.0 * PI;
    return vec3(c + r * vec2(cos(th), sin(th)), z);
  }
  float d = s - rolled, on = smoothstep(0.0, 1.6, d);
  float y = c.y + r1 - 1.55 * smoothstep(.1, 3.2, d) + .16 * max(d - 3.4, 0.0);
  y += on * (.40 * sin(d * 1.45 - uT * .85 + z * .55) + .15 * sin(d * 2.9 - uT * 1.2 + z * 1.6) + .06 * sin(z * 4.4 + d * 1.1 + uT * .6));
  float x = c.x - d * .93 + on * .14 * sin(d * 1.45 - uT * .85 + z * .55 + 1.6);
  return vec3(x, y, z + on * .34 * sin(d * .62 - uT * .28));
}
vec3 field(float s, float z) {
  float x = s - uLen * .5;
  float y = .46 * sin(x * .95 + z * .75 - uT * .5) + .30 * sin(x * 1.8 - z * 1.3 + uT * .4 + .8 * sin(z * .9)) + .15 * sin(z * 3.0 + x * 1.5 - uT * .7) + .07 * sin(x * 4.4 + z * 2.4 + uT * .9);
  return vec3(x, y, z);
}
vec3 loom(float s, float z) {
  float x = s - uLen * .5;
  float y = .13 * sin(x * 1.5 + z * .7 - uT * .8) + .06 * sin(x * 3.1 - z * 1.8 + uT * .6);
  return vec3(x, y, z);
}
vec3 at(vec2 p) {
  float s = p.x * uLen, z = (p.y - .5) * uWide;
  vec3 q = uMode == 0 ? bolt(s, z) : uMode == 1 ? field(s, z) : loom(s, z);
  float d = distance(q.xz, uTouch.xy);
  q.y += uTouch.z * (.42 * exp(-d * d * 1.9) + .09 * sin(d * 6.0 - uT * 5.0) * exp(-d * 1.4));
  return q;
}
void main() {
  float e = .0025;
  vec3 p = at(a), du = at(a + vec2(e, 0)) - p, dv = at(a + vec2(0, e)) - p;
  vP = p; vTan = normalize(du); vN = normalize(cross(dv, du)); vC = vec2(a.x * uLen, a.y * uWide);
  gl_Position = uView * vec4(p, 1);
}`

const FRAG = `#version 300 es
precision highp float;
in vec3 vP, vN, vTan; in vec2 vC;
uniform sampler2D uA, uB; uniform float uWipe, uEnd, uT, uWide, uRep, uEvery; uniform vec3 uEye, uWarp; uniform highp int uMode;
out vec4 o;
float rnd(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  float thread = vC.y * 46.0, id = floor(thread), across = abs(fract(thread) - .5) * 2.0;
  // Mato uchi: iplar turli uzunlikda popuk bo'lib tugaydi
  float tooth = rnd(id) * .16;
  float past = vC.x - uEnd + tooth;
  bool bare = past > 0.0;
  float edge = max(fwidth(thread) * 2.0, .02), cover = 1.0;
  if (bare && uMode == 2) { float t3 = abs(fract(thread / uEvery) - .5) * 2.0, e3 = edge / uEvery; cover = mix(clamp((.24 - t3) / e3 + .5, 0.0, 1.0), .26, smoothstep(.7, 1.6, e3)) * .8; }
  else if (past > -.34 && uMode != 1) { if (past > 0.0) discard; float w = mix(1.4, .5, smoothstep(-.34, -.24, past)); cover = clamp((w - across) / edge + .5, 0.0, 1.0); }
  if (cover < .04) discard;
  vec2 uv = vec2((vC.y - uWide * .5) * uRep + .5, vC.x * uRep / ${TALL});
  float front = vC.x + (rnd(id + 7.0) - .5) * .5;
  vec3 c = front < uWipe ? texture(uB, uv).rgb : texture(uA, uv).rgb;
  if (bare) c = uWarp;
  c *= c;
  vec3 n = normalize(vN), v = normalize(uEye - vP), t = normalize(vTan);
  float back = dot(n, v) < 0.0 ? 1.0 : 0.0;
  if (back > .5) { n = -n; c = mix(c, vec3(dot(c, vec3(.33))), .18) * .62; }
  vec3 key = normalize(vec3(-.45, 1.0, .55)), rim = normalize(vec3(.9, .35, -.5));
  float diff = max(dot(n, key) * .8 + .2, 0.0);
  // Ipak yaltirashi ip bo'ylab cho'ziladi (Kajiya-Kay)
  vec3 h = normalize(key + v); float th = dot(t, h);
  float sheen = pow(max(1.0 - th * th, 0.0), 34.0) * smoothstep(-.1, .5, dot(n, key));
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  float weft = .94 + .06 * mix(cos(vC.x * 420.0) * cos(vC.y * 420.0), 0.0, smoothstep(.2, 1.4, fwidth(vC.x * 420.0) + fwidth(vC.y * 420.0)));
  vec3 lit = c * (.15 + 1.5 * diff * diff) * weft + (c * .6 + .12) * sheen * .8 + c * max(dot(n, rim), 0.0) * .35 + (c + .05) * fres * .22;
  // Top yonidan qaralganda ichki qatlamlar qorong'iroq
  if (uMode == 0) lit *= mix(.38, 1.0, smoothstep(4.6, 6.2, vC.x));
  lit = lit / (1.0 + lit * .10);
  o = vec4(sqrt(lit), cover);
}`

const SHAPES: Record<SilkMode, { len: number; wide: number; nu: number; nv: number; rep: number }> = {
  bolt: { len: 17.5, wide: 2.5, nu: 460, nv: 44, rep: .62 },
  field: { len: 13, wide: 13, nu: 200, nv: 150, rep: .36 },
  loom: { len: 7, wide: 1.7, nu: 200, nv: 36, rep: .95 },
}

export function Silk({ seed, palette, mode = 'field', woven = 1, className = '' }: { seed: string; palette: string; mode?: SilkMode; woven?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const want = useRef({ seed, palette, woven })
  const repaint = useRef<(() => void) | null>(null)
  want.current = { seed, palette, woven }
  useEffect(() => { repaint.current?.() }, [seed, palette, woven])

  useEffect(() => {
    const host = box.current!
    // Uch o'lchamli sahna ekranga yaqinlashganda yaratiladi
    let stop: (() => void) | undefined
    const near = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { near.disconnect(); stop = start() } }, { rootMargin: '250px' })
    near.observe(host)
    return () => { near.disconnect(); stop?.() }

    function start() {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
    if (!gl) { host.dataset.flat = ''; return }
    const prog = program(gl, VERT, FRAG)
    if (!prog) { host.dataset.flat = ''; return }
    gl.useProgram(prog)
    const at = Object.fromEntries(['uView', 'uT', 'uLen', 'uWide', 'uRoll', 'uMode', 'uTouch', 'uA', 'uB', 'uWipe', 'uEnd', 'uEye', 'uWarp', 'uRep', 'uEvery'].map(n => [n, gl.getUniformLocation(prog, n)]))
    const shape = SHAPES[mode], { nu, nv } = shape
    const grid = new Float32Array((nu + 1) * (nv + 1) * 2), idx = new Uint16Array(nu * nv * 6)
    for (let i = 0, p = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { grid[p++] = i / nu; grid[p++] = j / nv }
    for (let i = 0, p = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.set([a, b, a + 1, b, b + 1, a + 1], p); p += 6 }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, grid, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.clearColor(0, 0, 0, 0)
    gl.uniform1i(at.uA, 0); gl.uniform1i(at.uB, 1); gl.uniform1i(at.uMode, ['bolt', 'field', 'loom'].indexOf(mode))
    gl.uniform1f(at.uLen, shape.len); gl.uniform1f(at.uWide, shape.wide); gl.uniform1f(at.uRep, shape.rep); gl.uniform1f(at.uRoll, .52)

    const texture = () => clothTexture(gl)
    let [older, newer] = [texture(), texture()]
    const fill = (t: WebGLTexture, img: HTMLCanvasElement) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D) }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let shown = '', wipe = shape.len + 1, end = still ? shape.len : mode === 'loom' ? 0 : mode === 'bolt' ? 11.6 : shape.len + 2
    const paint = () => {
      const w = want.current, key = `${w.palette}|${w.seed}`
      if (key !== shown) {
        const img = picture(w.seed, w.palette)
        if (!shown) { fill(older, img); fill(newer, img) } else { [older, newer] = [newer, older]; fill(newer, img); wipe = still ? shape.len + 1 : 0 }
        gl.uniform3fv(at.uWarp, hex(colorsOf(w.palette).colors[1]))
        shown = key
      }
      if (still) frame(performance.now())
    }

    // Ko'rsatkich mato ustidan yurganda u ko'tariladi
    const touch = { x: 0, z: 0, f: 0, to: 0, px: 0, py: 0, cx: 0, cy: 0 }
    let cam = camera([0, 1, 1], [0, 0, 0], 1, 1), eye: V3 = [0, 1, 1]
    const move = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 2 - 1, y = 1 - ((e.clientY - b.top) / b.height) * 2
      touch.px = Math.max(-1, Math.min(1, x)); touch.py = Math.max(-1, Math.min(1, y))
      if (Math.abs(x) > 1 || Math.abs(y) > 1) { touch.to = 0; return }
      const aspect = b.width / b.height
      const d = unit([0, 1, 2].map(i => cam.f[i] + cam.r[i] * x * aspect / cam.k + cam.u[i] * y / cam.k) as V3)
      const k = d[1] < -.02 ? -eye[1] / d[1] : 0
      if (k > 0 && k < 20) { touch.x += (eye[0] + d[0] * k - touch.x) * .35; touch.z += (eye[2] + d[2] * k - touch.z) * .35; touch.to = mode === 'loom' ? .5 : 1 } else touch.to = 0
    }
    // Qurilma ulgurmasa, tiniqlik pasayadi: silliq harakat muhimroq
    let sharp = Math.min(devicePixelRatio || 1, 1.75), slow = 0
    const size = () => {
      const r = sharp, w = Math.round(host.clientWidth * r), h = Math.round(host.clientHeight * r)
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
    }
    let t0 = 0, last = 0, raf = 0, seen = true
    const frame = (now: number) => {
      raf = 0
      if (!host.clientWidth || !host.clientHeight) return
      size()
      const gone = (now - (last || now)) / 1000, dt = Math.min(gone, .1), grow = Math.min(gone, .6); last = now; t0 += dt
      if (gone > .034 && gone < 1) { if (++slow > 45 && sharp > .75) { sharp = Math.max(.75, sharp * .75); slow = 0 } } else slow = Math.max(0, slow - 1)
      touch.f += (touch.to - touch.f) * Math.min(1, dt * 4); touch.cx += (touch.px - touch.cx) * Math.min(1, dt * 2.5); touch.cy += (touch.py - touch.cy) * Math.min(1, dt * 2.5)
      if (wipe < shape.len + 1) wipe += dt * shape.len * .9
      const goal = mode === 'loom' ? .35 + (shape.len - .7) * Math.max(0, Math.min(1, want.current.woven)) : mode === 'bolt' ? shape.len : shape.len + 2
      end = still ? goal : mode === 'bolt' ? Math.min(goal, end + grow * 2.6) : end + (goal - end) * Math.min(1, grow * 2.2)
      const aspect = canvas.width / canvas.height, tall = Math.max(0, 1.25 - aspect)
      let look: V3, fov: number
      if (mode === 'bolt') { eye = [.75 + touch.cx * .55, 2.5 + touch.cy * .35 + tall, 5.7 + tall * 3.4]; look = [.35 + tall * .9, .15, 0]; fov = .78 }
      else if (mode === 'field') { eye = [touch.cx * .35, 4.0 + touch.cy * .2, 3.3]; look = [0, 0, .1]; fov = Math.min(.8, .95 / Math.max(1, aspect * .55)) }
      else { eye = [touch.cx * .3, 2.45 + touch.cy * .12, 3.15]; look = [0, -.05, 0]; fov = 2 * Math.atan(Math.max(.3, 3.05 / (4 * Math.max(aspect, .5)))) }
      cam = camera(eye, look, fov, aspect)
      // Bo'sh iplar orasi ekranda kamida 6 piksel bo'lsin, aks holda ular tumanga aylanadi
      gl.uniform1f(at.uEvery, Math.max(2, Math.ceil(46 * 6 * sharp / (canvas.height * cam.k * .078))))
      gl.uniformMatrix4fv(at.uView, false, cam.m); gl.uniform3fv(at.uEye, eye); gl.uniform1f(at.uT, still ? 3 : t0 + 3)
      gl.uniform3f(at.uTouch, touch.x, touch.z, touch.f * (mode === 'loom' ? .6 : 1)); gl.uniform1f(at.uWipe, wipe); gl.uniform1f(at.uEnd, end)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, older); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, newer)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0)
      if (!still && seen) raf = requestAnimationFrame(frame)
    }
    paint()
    host.append(canvas); requestAnimationFrame(() => { host.dataset.live = '' })
    repaint.current = paint
    // Ekrandan chiqqanda chizish to'xtaydi: batareya va protsessor bo'sh qoladi
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) { last = 0; raf = requestAnimationFrame(frame) } })
    watch.observe(host)
    const resize = new ResizeObserver(() => { if (still) frame(performance.now()) }); resize.observe(host)
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); canvas.remove(); host.dataset.flat = '' }
    canvas.addEventListener('webglcontextlost', lost)
    if (!still) window.addEventListener('pointermove', move, { passive: true })
    return () => {
      repaint.current = null; watch.disconnect(); resize.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('pointermove', move)
      canvas.removeEventListener('webglcontextlost', lost); canvas.remove(); delete host.dataset.live; gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
    }
  }, [mode])

  return <div ref={box} className={`silk silk-${mode} ${className}`} aria-hidden>
    <img src={adrasUrl(palette, seed)} alt="" />
  </div>
}
