export type Role = 'owner' | 'manager' | 'curator'
export const ROLES: Record<Role, string> = { owner: 'Egasi', manager: 'Menejer', curator: 'Kurator' }

const CAN = {
  works: ['owner', 'manager', 'curator'], // yozma ishlar va savollar
  students: ['owner', 'manager', 'curator'],
  content: ['owner', 'manager'],
  sales: ['owner', 'manager'], // cheklar, tushum, promokodlar
  news: ['owner', 'manager'],
  school: ['owner'], // karta, jamoa, maktab sozlamalari
} satisfies Record<string, Role[]>
export type Perm = keyof typeof CAN
export const can = (role: Role, perm: Perm) => (CAN[perm] as Role[]).includes(role)
export const staffFor = (perm: Perm) => CAN[perm].filter(r => r !== 'owner') as Exclude<Role, 'owner'>[]
