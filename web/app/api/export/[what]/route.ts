import { CELLS } from '@/components/journal-states'
import { requireDesk } from '@/lib/auth'
import { journal } from '@/lib/core/works'
import { getDb } from '@/lib/db'
import { orderFilter } from '@/lib/desk'
import { showPhone, tashkent } from '@/lib/format'
import { can } from '@/lib/roles'
import { courseGroups, filterStudents, ORDER_STATES, schoolCourses, schoolOrders, schoolStudents, STATES } from '@/lib/queries'

// "=" kabi belgi bilan boshlangan ismni Excel formula deb bajarmasin
const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"` }
const date = (d: Date | null) => (d ? tashkent(d).toISOString().slice(0, 10) : '')

export async function GET(req: Request, { params }: RouteContext<'/api/export/[what]'>) {
  const { what } = await params
  const { school, role } = await requireDesk('students')
  const sp = Object.fromEntries(new URL(req.url).searchParams)
  let rows: unknown[][]
  if (what === 'oquvchilar') rows = [['Ism', 'Telefon', 'Kurs', 'Guruh', 'Holati', 'Tugatgan dars', 'Jami dars', 'Foiz', 'Yozilgan', 'Oxirgi kirgan', 'Muddati'],
    ...filterStudents(await schoolStudents(school.id), sp).map(s => [s.name, showPhone(s.phone).slice(1), s.title, s.group, STATES[s.state][1], s.done, s.lessons, s.percent, date(s.createdAt), date(s.lastSeenAt), date(s.expiresAt)])]
  else if (what === 'sotuvlar' && can(role, 'sales')) rows = [['Sana', 'Oʻquvchi', 'Telefon', 'Kurs', 'Tarif', 'Qism', 'Summa', 'Chegirma', 'Promokod', 'Manba', 'Holati', 'Rad sababi'],
    ...(await schoolOrders(school.id, orderFilter(sp), 10_000)).map(({ order: o, ...r }) => [date(o.createdAt), r.student, showPhone(r.phone).slice(1), r.title, o.tariffName, o.parts > 1 ? `${o.part} (${o.parts} tadan)` : '', o.amount, o.discount, r.promo, o.source, ORDER_STATES[o.status][1], o.rejectReason])]
  else if (what === 'baholar') {
    const course = (await schoolCourses(school.id, true)).find(c => String(c.id) === sp.kurs)
    if (!course) return new Response('Topilmadi', { status: 404 })
    const { columns, rows: people } = await journal(await getDb(), course.id, (await courseGroups(course.id)).find(g => String(g.id) === sp.guruh)?.id)
    rows = [['Ism', 'Guruh', ...columns.map(c => `${c.title} (${c.kind === 'test' ? 'test, %' : `vazifa, ${c.max} ball`})`), 'Oʻrtacha, %'],
      ...people.map(p => [p.name, p.group, ...p.cells.map(c => c.score ?? CELLS[c.state][1]), p.avg])]
  }
  else return new Response('Topilmadi', { status: 404 })
  // BOM va nuqtali vergul: Excel oʻzbekcha harflar va ustunlarni toʻgʻri ochadi
  return new Response(`\uFEFF${rows.map(r => r.map(cell).join(';')).join('\r\n')}`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${what}-${date(new Date())}.csv"`, 'Cache-Control': 'private, no-store' },
  })
}
