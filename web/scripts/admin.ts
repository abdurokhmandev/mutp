// Mavjud foydalanuvchini admin qiladi: npm run admin -- 901234567
import { eq } from 'drizzle-orm'
import { getDb } from '../lib/db.ts'
import { parsePhone } from '../lib/format.ts'
import { users } from '../lib/schema.ts'

const phone = parsePhone(process.argv[2] ?? '')
if (!phone) { console.error('Telefon raqamini yozing: npm run admin -- 901234567'); process.exit(1) }
const [user] = await (await getDb()).update(users).set({ role: 'admin' }).where(eq(users.phone, phone)).returning()
console.log(user ? `${user.name} endi admin` : 'Bu raqam bilan hisob topilmadi. Avval saytda roʻyxatdan oʻting.')
process.exit(user ? 0 : 1)
