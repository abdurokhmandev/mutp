import { coverSvg } from '@/lib/cover'

export async function GET(req: Request, { params }: { params: Promise<{ palette: string; title: string }> }) {
  const { palette, title } = await params
  const ask = new URL(req.url).searchParams
  const svg = coverSvg(decodeURIComponent(title).slice(0, 120), palette, ask.has('tik') ? 'tik' : ask.has('keng') ? 'keng' : undefined)
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800' } })
}
