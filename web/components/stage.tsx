'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { camera, clothTexture, program, type V3 } from '@/lib/gl'
import { coverUrl } from '@/lib/cover'
import { build, skin, STRIDE, type Shape } from '@/lib/shapes'

/**
 * 3D buyumlar sahnasi. float: buyumlar suzadi, ushlab otsa bo'ladi. stand: qator turadi, tanlangani ko'tariladi.
 * Joylashuv ulushda: x va y -1..1 (maydon chetlari), `slim` tor ekrandagi joyi.
 */
export type Thing = { shape: Shape; palette: string; seed?: string; cover?: string | null; /** Kitob shu balandlikdagi tokchada turadi, -1 pastki chet. */ floor?: number; at: [number, number]; slim?: [number, number]; size?: number; turn?: V3; href?: string; label?: string; on?: boolean }

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in float aG;
uniform mat4 uView, uModel; uniform float uSize, uShade;
out vec3 vP, vN; out vec2 vU; out vec4 vC; out float vG;
void main() {
  vec4 p = uModel * vec4(aP * uSize, 1);
  if (uShade > 0.0) p = vec4(uModel[3].xyz + vec3(aP.xy * uShade + vec2(-.35, -.55), -1.5), 1);
  vP = p.xyz; vN = mat3(uModel) * aN; vU = uShade > 0.0 ? aP.xy : aU; vC = aC; vG = aG;
  gl_Position = uView * p;
}`
const FRAG = `#version 300 es
precision highp float;
in vec3 vP, vN; in vec2 vU; in vec4 vC; in float vG;
uniform sampler2D uTex; uniform vec3 uEye; uniform float uShade, uFade;
out vec4 o;
void main() {
  if (uShade > 0.0) { float a = .2 * smoothstep(1.0, .1, length(vU)); o = vec4(0, 0, 0, a * uFade); return; }
  vec3 c = mix(vC.rgb, texture(uTex, vU).rgb, step(.5, vC.a)); c *= c;
  vec3 v = normalize(uEye - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
  vec3 key = normalize(vec3(-.55, .8, .75)), fill = normalize(vec3(.9, -.1, .5)), h = normalize(key + v);
  float d = max(dot(n, key) * .82 + .18, 0.0), f = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 lit = c * (.24 + .16 * n.y + 1.22 * d + .2 * max(dot(n, fill), 0.0));
  // Deraza aksi: sirlangan narsalarda yorug' to'rtburchak ko'rinadi
  vec3 r = reflect(-v, n); vec2 w = vec2(r.x + .55, r.y - .62);
  float pane = smoothstep(.26, .2, abs(w.x)) * smoothstep(.2, .14, abs(w.y)) * smoothstep(.0, .03, abs(w.x)) * step(0.0, r.z + .3);
  lit += vG * (pow(max(dot(n, h), 0.0), mix(18.0, 90.0, vG)) * .55 + pane * vG * .5) + (c * .5 + .1) * f * (.25 + .5 * vG);
  o = vec4(sqrt(lit / (1.0 + lit * .12)) * uFade, uFade);
}`

type Body = Thing & { count: number; vao: WebGLVertexArrayObject; tex: WebGLTexture; r: number; p: V3; v: V3; a: number; b: number; va: number; vb: number; phase: number; up: number }

export function Stage({ things, mode = 'float', className = '' }: { things: Thing[]; mode?: 'float' | 'stand'; className?: string }) {
  const box = useRef<HTMLDivElement>(null), tag = useRef<HTMLSpanElement>(null), router = useRouter()
  const key = JSON.stringify(things)

  useEffect(() => {
    const host = box.current!, list = JSON.parse(key) as Thing[]
    let stop: (() => void) | undefined
    const near = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { near.disconnect(); stop = start() } }, { rootMargin: '200px' })
    near.observe(host)
    return () => { near.disconnect(); stop?.() }

    function start() {
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
      const prog = gl && program(gl, VERT, FRAG)
      if (!gl || !prog) return
      gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0)
      const u = Object.fromEntries(['uView', 'uModel', 'uSize', 'uShade', 'uEye', 'uFade'].map(n => [n, gl.getUniformLocation(prog, n)]))
      const upload = (data: number[], idx: number[]) => {
        const vao = gl.createVertexArray()!; gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW)
        let off = 0; [3, 3, 2, 4, 1].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, off); off += n * 4 })
        return vao
      }
      const quad = upload([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [x, y, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), [0, 1, 2, 0, 2, 3])
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      const all: Body[] = list.map((t, i) => {
        const mesh = build(t.shape, t.palette)
        return { ...t, count: mesh.idx.length, vao: upload(mesh.data, mesh.idx), tex: clothTexture(gl, skin(t.shape, t.palette, t.seed ?? t.shape)), r: mesh.size, p: [0, -9, 0], v: [0, 0, 0], a: 0, b: still ? 0 : -2.4, va: 0, vb: 0, phase: i * 1.7, up: 0 }
      })
      // Kitob muqovasi rasm bo'lib keladi: yetib kelguncha matosi turadi
      for (const t of all) if (t.shape === 'kitob') {
        const img = new Image()
        img.onload = () => {
          if (gl.isContextLost()) return
          const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 384; c.height = 512
          const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k
          g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h)
          gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D)
          if (still) frame(performance.now())
        }
        img.src = t.cover ? `/f/${t.cover}` : coverUrl(t.palette, t.seed ?? '', 'tik')
      }
      const half = 3, eye: V3 = [0, 0, 11], fov = 2 * Math.atan(half / eye[2])
      let cam = camera(eye, [0, 0, 0], fov, 1), aspect = 1, sharp = Math.min(devicePixelRatio || 1, 1.75), slow = 0
      const mouse = { x: 0, y: 0, dx: 0, dy: 0, in: false, sx: 0, sy: 0 }
      let held: Body | null = null, over: Body | null = null, moved = 0, born = 0, last = 0, raf = 0, seen = true
      const slim = () => aspect < 1.25
      const scale = (t: Body) => (t.size ?? 1) * (mode === 'stand' ? Math.min(1, aspect / 1.5) : slim() ? .42 + .32 * aspect : Math.min(1.1, .55 + aspect * .22))
      const home = (t: Body): [number, number] => { const [x, y] = slim() && t.slim ? t.slim : t.at; return [x * half * aspect, t.floor === undefined ? y * half : t.floor * half + 1.05 * scale(t)] }

      const spot = (e: PointerEvent) => { const b = host.getBoundingClientRect(); return [((e.clientX - b.left) / b.width * 2 - 1) * half * aspect, (1 - (e.clientY - b.top) / b.height * 2) * half, +(e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom)] }
      const hit = () => {
        let best: Body | null = null, near2 = 9
        for (const t of all) {
          const s = scale(t), dx = Math.abs(mouse.x - t.p[0]), dy = Math.abs(mouse.y - t.p[1])
          const d = mode === 'stand' ? (dy < t.r * s && dx < .8 * s ? dx : 9) : Math.hypot(dx, dy) / (t.r * s)
          if (d < (mode === 'stand' ? 2 : .95) && d < near2) { best = t; near2 = d }
        }
        return best
      }
      const move = (e: PointerEvent) => {
        const [x, y, inside] = spot(e); mouse.dx = x - mouse.x; mouse.dy = y - mouse.y; mouse.x = x; mouse.y = y; mouse.in = !!inside
        mouse.sx = x / (half * aspect); mouse.sy = y / half
        if (held) { moved += Math.hypot(mouse.dx, mouse.dy); held.vb += mouse.dx * 5; held.va -= mouse.dy * 5 }
        const now = held ?? (inside && (host.contains(e.target as Node) || mode === 'float' && !(e.target as Element).closest?.('a, button, input')) ? hit() : null)
        if (now && !held && now === over) { now.vb += mouse.dx * 1.6; now.va -= mouse.dy * 1.6 }
        over = now
        host.style.cursor = held ? 'grabbing' : now ? (now.href ? 'pointer' : 'grab') : ''
      }
      const down = (e: PointerEvent) => { move(e); const t = hit(); moved = 0; if (t && e.pointerType !== 'touch') { held = t; e.preventDefault() } else over = t }
      const up = () => { if (held && mode === 'float') held.v = [Math.max(-9, Math.min(9, mouse.dx * 14)), Math.max(-9, Math.min(9, mouse.dy * 14)), 0]; held = null }
      const click = () => { const t = hit(); if (t?.href && moved < .25) router.push(t.href); else if (t) t.vb += 9 }

      const frame = (now: number) => {
        raf = 0
        const w = Math.round(host.clientWidth * sharp), h = Math.round(host.clientHeight * sharp)
        if (!w || !h) return
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); aspect = w / h; cam = camera(eye, [0, 0, 0], fov, aspect) }
        const gone = (now - (last || now)) / 1000, dt = Math.min(gone, .3); last = now; born += Math.min(gone, .3)
        if (gone > .034 && gone < 1) { if (++slow > 45 && sharp > .75) { sharp = Math.max(.75, sharp * .75); slow = 0 } } else slow = Math.max(0, slow - 1)
        const b = host.getBoundingClientRect(), drift = still ? 0 : ((b.top + b.height / 2) / innerHeight - .5)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(u.uView, false, cam.m); gl.uniform3fv(u.uEye, eye)
        const lift = over ?? null
        const pose = all.map((t, i) => {
          const s = scale(t), [hx, hy] = home(t), into = still || born > .12 + i * .09
          const raise = t === lift ? 1 : t.on ? .75 : 0
          t.up += (raise - t.up) * Math.min(1, dt * 9)
          let gx = hx, gy = into ? hy : -half - 3
          if (mode === 'float') { gy += still ? 0 : Math.sin(now / 1100 + t.phase) * .1 - drift * (1 + (i % 3) * .7); gx += mouse.sx * .1 * (1 + i % 3); if (held === t) { gx = mouse.x; gy = mouse.y } }
          else gy += t.up * .62
          if (still) t.p = [gx, gy, 0]
          // Kadr sekin bo'lsa ham harakat o'z tezligida: hisob mayda qadamlarda yuradi
          const steps = Math.max(1, Math.ceil(dt * 90)), h = dt / steps
          const rest = mode === 'stand' ? t.up * (t.shape === 'top' ? -.9 : .4) : Math.sin(now / 2600 + t.phase) * .35 + mouse.sx * .25
          for (let q = 0; q < steps && !still; q++) {
            const k = held === t ? 160 : mode === 'stand' ? 60 : 22, damp = held === t ? 20 : mode === 'stand' ? 10 : 4.4; for (const [n, g] of [gx, gy].entries()) { t.v[n] += ((g - t.p[n]) * k - t.v[n] * damp) * h; t.p[n] += t.v[n] * h }
            // Aylanish: turtki beriladi, keyin sekin asl holiga qaytadi
            t.vb += (rest - wrap(t.b)) * h * (mode === 'stand' ? 26 : 5) - t.vb * h * (mode === 'stand' ? 7 : 1.5); t.b += t.vb * h
            t.va += (-wrap(t.a) * 9 - t.va * 2.6) * h; t.a += t.va * h
          }
          const [rx, ry, rz] = t.turn ?? [0, 0, 0]
          return { t, s, m: matrix(t.p, t.a + rx, t.b + ry, rz) }
        })
        gl.bindVertexArray(quad); gl.depthMask(false)
        if (mode === 'float') for (const { t, s, m } of pose) { gl.uniformMatrix4fv(u.uModel, false, m); gl.uniform1f(u.uShade, t.r * s * 1.35); gl.uniform1f(u.uFade, 1); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0) }
        gl.depthMask(true); gl.uniform1f(u.uShade, 0); gl.uniform1f(u.uFade, 1)
        for (const { t, s, m } of pose) { gl.bindVertexArray(t.vao); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniformMatrix4fv(u.uModel, false, m); gl.uniform1f(u.uSize, s); gl.drawElements(gl.TRIANGLES, t.count, gl.UNSIGNED_SHORT, 0) }
        const el = tag.current
        if (el) { el.dataset.on = lift?.label ? '1' : ''; if (lift?.label) { if (el.textContent !== lift.label) el.textContent = lift.label; const px = Math.max(-.8, Math.min(.8, lift.p[0] / (half * aspect))); el.style.left = `${50 + px * 50}%`; el.style.top = `${50 - (lift.p[1] + (lift.r + .12) * scale(lift)) / half * 50}%` } }
        if (!still && seen) raf = requestAnimationFrame(frame)
      }
      host.prepend(canvas); frame(performance.now())
      const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) { last = 0; raf = requestAnimationFrame(frame) } }); watch.observe(host)
      const resize = new ResizeObserver(() => { if (still) frame(performance.now()) }); resize.observe(host)
      const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); canvas.remove() }
      canvas.addEventListener('webglcontextlost', lost)
      if (!still) { addEventListener('pointermove', move, { passive: true }); host.addEventListener('pointerdown', down); addEventListener('pointerup', up) }
      host.addEventListener('click', click)
      return () => {
        watch.disconnect(); resize.disconnect(); cancelAnimationFrame(raf); removeEventListener('pointermove', move); host.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); host.removeEventListener('click', click)
        canvas.removeEventListener('webglcontextlost', lost); canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
  }, [key, mode, router])

  return <div ref={box} className={`stage stage-${mode} ${className}`} aria-hidden><span ref={tag} className="tagline" /></div>
}

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
/** Surish × Rz × Rx × Ry, ustunlar bo'yicha. */
function matrix([x, y, z]: V3, a: number, b: number, c: number) {
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]
  return new Float32Array([cc * cb - sc * sa * sb, sc * cb + cc * sa * sb, -ca * sb, 0, -sc * ca, cc * ca, sa, 0, cc * sb + sc * sa * cb, sc * sb - cc * sa * cb, ca * cb, 0, x, y, z, 1])
}
