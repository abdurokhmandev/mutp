import { adrasSvg, weave } from '@/lib/adras'

export async function GET(_: Request, { params }: { params: Promise<{ palette: string; seed: string }> }) {
  const { palette, seed } = await params
  const svg = adrasSvg(weave(decodeURIComponent(seed).slice(0, 80), palette))
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800' } })
}
