import { weave } from './adras.ts'

/** WebGL sahnalari (mato va buyumlar) uchun umumiy yordamchilar. */
export type V3 = [number, number, number]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** Perspektiva × kamera, ustunlar bo'yicha. */
export function camera(eye: V3, look: V3, fov: number, aspect: number) {
  const f = unit(sub(look, eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), k = 1 / Math.tan(fov / 2), near = .1, far = 40
  const view = [[r[0], u[0], -f[0], 0], [r[1], u[1], -f[1], 0], [r[2], u[2], -f[2], 0], [-dot(r, eye), -dot(u, eye), dot(f, eye), 1]]
  const A = (far + near) / (near - far), B = 2 * far * near / (near - far)
  return { m: new Float32Array(view.flatMap(([x, y, z, w]) => [x * k / aspect, y * k, z * A + w * B, -z])), r, u, f, k }
}

export const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as V3

export function program(gl: WebGL2RenderingContext, vert: string, frag: string) {
  const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
  const p = gl.createProgram()!
  gl.attachShader(p, make(gl.VERTEX_SHADER, vert)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p)
  if (gl.getProgramParameter(p, gl.LINK_STATUS)) return p
  console.error('Sahna chizilmadi:', gl.getProgramInfoLog(p))
  return null
}
export function clothTexture(gl: WebGL2RenderingContext, img?: TexImageSource) {
  const t = gl.createTexture()!, aniso = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(gl.TEXTURE_2D, t)
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)
  if (img) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D) }
  return t
}
/** Adras bo'lagi rasm qilib: chetlari choksiz ulanadi. */
export function picture(seed: string, key: string, k = 7) {
  const w = weave(seed, key)
  const c = document.createElement('canvas'); c.width = w.width * k; c.height = w.height * k
  const g = c.getContext('2d')!
  g.fillStyle = w.ground; g.fillRect(0, 0, c.width, c.height); g.scale(k / 10, k / 10)
  for (const p of w.paths) { g.fillStyle = p.color; g.fill(new Path2D(p.d), 'evenodd') }
  return c
}
