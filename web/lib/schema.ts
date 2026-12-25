import { sql } from 'drizzle-orm'
import {
  boolean, date, index, integer, jsonb, pgTable, primaryKey, real, serial, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import type { Block } from './blocks.ts'
import type { Answers, Question } from './quiz.ts'
import type { Rules, Site } from './site.ts'
import type { Attach, Criterion, Mark, Task } from './task.ts'

const created = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const at = (name: string) => timestamp(name, { withTimezone: true })

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  phone: text('phone').notNull().unique(), // 998901234567
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['student', 'teacher', 'admin'] }).notNull().default('student'),
  phoneVerified: boolean('phone_verified').notNull().default(false),
  telegramChatId: text('telegram_chat_id'),
  weeklyGoal: integer('weekly_goal').notNull().default(3), // haftada necha kun o'qimoqchi
  createdAt: created(),
})

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: at('expires_at').notNull(),
}, t => [index().on(t.userId)])

/** Telegram botda telefonni tasdiqlash: sayt havola beradi, bot kontaktni solishtiradi. */
export const phoneChecks = pgTable('phone_checks', {
  token: text('token').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  purpose: text('purpose', { enum: ['verify', 'reset'] }).notNull(),
  chatId: text('chat_id'),
  confirmedAt: at('confirmed_at'),
  expiresAt: at('expires_at').notNull(),
})

export const throttle = pgTable('throttle', {
  key: text('key').primaryKey(),
  hits: integer('hits').notNull(),
  resetAt: at('reset_at').notNull(),
})

export const files = pgTable('files', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: integer('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // public: logotip, muqova. course: dars fayllari. receipt: to'lov cheklari. work: o'quvchi topshirgan ishlar. chat: suhbatga qo'yilgan
  access: text('access', { enum: ['public', 'course', 'receipt', 'work', 'chat'] }).notNull(),
  courseId: integer('course_id'),
  chatId: integer('chat_id'),
  name: text('name').notNull(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  createdAt: created(),
})

export const schools = pgTable('schools', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id').notNull().unique().references(() => users.id, { onDelete: 'cascade' }),
  handle: text('handle').notNull().unique(),
  name: text('name').notNull(),
  headline: text('headline').notNull().default(''),
  about: text('about').notNull().default(''),
  telegram: text('telegram').notNull().default(''),
  palette: text('palette').notNull().default('anor'),
  logoId: uuid('logo_id'),
  cardNumber: text('card_number').notNull().default(''),
  cardHolder: text('card_holder').notNull().default(''),
  approved: boolean('approved').notNull().default(false),
  site: jsonb('site').$type<Site>(), // bo'sh bo'lsa sahifa maktab ma'lumotidan o'zi yig'iladi
  rules: jsonb('rules').$type<Partial<Rules>>().notNull().default({}),
  replies: jsonb('replies').$type<string[]>().notNull().default([]), // ishlarni tekshirishdagi tayyor javoblar
  createdAt: created(),
})

/** Maktab egasidan tashqari jamoa: kurator ishlarni tekshiradi, menejer sotuv va kurslarni ham yuritadi. */
export const members = pgTable('members', {
  schoolId: integer('school_id').notNull().references(() => schools.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['manager', 'curator'] }).notNull(),
  createdAt: created(),
}, t => [primaryKey({ columns: [t.schoolId, t.userId] }), index().on(t.userId)])

export const courses = pgTable('courses', {
  id: serial('id').primaryKey(),
  schoolId: integer('school_id').notNull().references(() => schools.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  description: text('description').notNull().default(''),
  outcomes: jsonb('outcomes').$type<string[]>().notNull().default([]),
  category: text('category').notNull().default(''),
  level: text('level').notNull().default(''),
  coverId: uuid('cover_id'),
  status: text('status', { enum: ['draft', 'published'] }).notNull().default('draft'),
  unlisted: boolean('unlisted').notNull().default(false),
  sequential: boolean('sequential').notNull().default(false),
  watermark: boolean('watermark').notNull().default(false),
  seatLimit: integer('seat_limit'),
  createdAt: created(),
}, t => [index().on(t.schoolId)])

export const tariffs = pgTable('tariffs', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  price: integer('price').notNull(), // so'm
  oldPrice: integer('old_price'),
  accessDays: integer('access_days'), // bo'sh bo'lsa muddatsiz
  parts: integer('parts').notNull().default(1), // 1 = faqat to'liq to'lov
  partDays: integer('part_days').notNull().default(30), // har qism shuncha kun ochadi
  description: text('description').notNull().default(''),
}, t => [index().on(t.courseId)])

export const modules = pgTable('modules', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  position: integer('position').notNull(),
}, t => [index().on(t.courseId)])

export const lessons = pgTable('lessons', {
  id: serial('id').primaryKey(),
  moduleId: integer('module_id').notNull().references(() => modules.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  position: integer('position').notNull(),
  blocks: jsonb('blocks').$type<Block[]>().notNull().default([]),
  questions: jsonb('questions').$type<Question[]>().notNull().default([]),
  passPercent: integer('pass_percent').notNull().default(70),
  maxAttempts: integer('max_attempts').notNull().default(0), // 0 = cheksiz
  freePreview: boolean('free_preview').notNull().default(false),
  openAfterDays: integer('open_after_days').notNull().default(0), // yozilgan yoki guruh boshlangan kundan
  minutes: integer('minutes').notNull().default(0), // ustoz yozgan taxminiy vaqt, 0 = ko'rsatilmaydi
  task: jsonb('task').$type<Task>(), // uy vazifasi, bo'sh bo'lsa yo'q
  aiDraft: boolean('ai_draft').notNull().default(false), // AI yozgan, ustoz hali ko'rib chiqmagan
}, t => [index().on(t.moduleId)])

/** Oqim: birga boshlaydigan o'quvchilar. Darslar shu sanadan ochiladi. */
export const groups = pgTable('groups', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  startsAt: at('starts_at').notNull(),
  open: boolean('open').notNull().default(true), // yangi o'quvchilar shu guruhga tushadi
  createdAt: created(),
}, t => [index().on(t.courseId)])

export const promos = pgTable('promos', {
  id: serial('id').primaryKey(),
  schoolId: integer('school_id').notNull().references(() => schools.id, { onDelete: 'cascade' }),
  courseId: integer('course_id').references(() => courses.id, { onDelete: 'cascade' }), // bo'sh bo'lsa hamma kursga
  code: text('code').notNull(),
  percent: integer('percent').notNull(),
  maxUses: integer('max_uses'),
  expiresAt: at('expires_at'),
  active: boolean('active').notNull().default(true),
  createdAt: created(),
}, t => [uniqueIndex().on(t.schoolId, t.code)])

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'restrict' }),
  studentId: integer('student_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tariffName: text('tariff_name').notNull(), // tarif keyin o'zgarsa ham saqlanadi
  amount: integer('amount').notNull(),
  discount: integer('discount').notNull().default(0),
  promoId: integer('promo_id').references(() => promos.id, { onDelete: 'set null' }),
  accessDays: integer('access_days'),
  source: text('source').notNull().default(''),
  // Bo'lib to'lash: nechanchi qism, jami nechta va umumiy summa. Bir martalik to'lovda 1/1
  part: integer('part').notNull().default(1),
  parts: integer('parts').notNull().default(1),
  partDays: integer('part_days').notNull().default(30),
  total: integer('total').notNull().default(0),
  remindedAt: at('reminded_at'), // keyingi qism haqida eslatilgan payt
  receiptId: uuid('receipt_id'), // bo'lib to'lashning naqd olingan qismida chek yo'q
  status: text('status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
  rejectReason: text('reject_reason').notNull().default(''),
  createdAt: created(),
  reviewedAt: at('reviewed_at'),
}, t => [
  uniqueIndex('one_pending_order').on(t.courseId, t.studentId).where(sql`${t.status} = 'pending'`),
  index().on(t.studentId),
])

export const enrollments = pgTable('enrollments', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'restrict' }),
  studentId: integer('student_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  groupId: integer('group_id').references(() => groups.id, { onDelete: 'set null' }),
  source: text('source', { enum: ['order', 'free', 'manual'] }).notNull().default('order'),
  expiresAt: at('expires_at'), // bo'sh bo'lsa muddatsiz
  lastSeenAt: at('last_seen_at'),
  note: text('note').notNull().default(''), // faqat ustoz jamoasi ko'radi
  certificateCode: text('certificate_code').unique(),
  completedAt: at('completed_at'),
  createdAt: created(),
}, t => [uniqueIndex().on(t.courseId, t.studentId), index().on(t.studentId)])

/** Hali ro'yxatdan o'tmagan o'quvchi: shu raqam bilan kirganda kurs o'zi ochiladi. */
export const invites = pgTable('invites', {
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  phone: text('phone').notNull(),
  name: text('name').notNull().default(''),
  accessDays: integer('access_days'),
  createdAt: created(),
}, t => [primaryKey({ columns: [t.courseId, t.phone] }), index().on(t.phone)])

export const reviews = pgTable('reviews', {
  enrollmentId: integer('enrollment_id').primaryKey().references(() => enrollments.id, { onDelete: 'cascade' }),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  text: text('text').notNull().default(''),
  reply: text('reply').notNull().default(''),
  createdAt: created(),
}, t => [index().on(t.courseId)])

export const broadcasts = pgTable('broadcasts', {
  id: serial('id').primaryKey(),
  schoolId: integer('school_id').notNull().references(() => schools.id, { onDelete: 'cascade' }),
  courseId: integer('course_id').references(() => courses.id, { onDelete: 'set null' }),
  audience: text('audience', { enum: ['all', 'new', 'active', 'stalled', 'done'] }).notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  recipients: integer('recipients').notNull(),
  createdAt: created(),
}, t => [index().on(t.schoolId)])

/** Kurs sahifasining kunlik ko'rilishi, qayerdan kelgani bo'yicha. Kim ko'rgani saqlanmaydi. */
export const views = pgTable('views', {
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  day: date('day').notNull(),
  source: text('source').notNull().default(''),
  n: integer('n').notNull().default(1),
}, t => [primaryKey({ columns: [t.courseId, t.day, t.source] })])

export const progress = pgTable('progress', {
  enrollmentId: integer('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  createdAt: created(),
}, t => [primaryKey({ columns: [t.enrollmentId, t.lessonId] })])

/** O'quvchining dars ustidagi konspekti. Uni faqat o'zi ko'radi. */
export const notes = pgTable('notes', {
  enrollmentId: integer('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.enrollmentId, t.lessonId] })])

export type LongAnswer = { id: string; question: string; answer: string; file?: { id: string; name: string } }

export const attempts = pgTable('attempts', {
  id: serial('id').primaryKey(),
  enrollmentId: integer('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  answers: jsonb('answers').$type<Answers>().notNull(),
  correct: integer('correct').notNull(),
  total: integer('total').notNull(),
  score: real('score').notNull(),
  pending: boolean('pending').notNull().default(false),
  longAnswers: jsonb('long_answers').$type<LongAnswer[]>().notNull().default([]),
  comment: text('comment').notNull().default(''),
  createdAt: created(),
}, t => [
  uniqueIndex('one_pending_attempt').on(t.enrollmentId, t.lessonId).where(sql`${t.pending}`),
  index().on(t.lessonId),
])

/** Uy vazifasi: bitta o'quvchining bitta darsdagi ishi. text/files/link hali yuborilmagan qoralama. */
export const works = pgTable('works', {
  id: serial('id').primaryKey(),
  enrollmentId: integer('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['draft', 'sent', 'returned', 'accepted'] }).notNull().default('draft'),
  text: text('text').notNull().default(''),
  link: text('link').notNull().default(''),
  files: jsonb('files').$type<Attach[]>().notNull().default([]),
  dueAt: at('due_at'), // ustoz shu o'quvchiga alohida bergan muddat
  sentAt: at('sent_at'),
  remindedAt: at('reminded_at'),
  createdAt: created(),
}, t => [uniqueIndex().on(t.enrollmentId, t.lessonId), index().on(t.lessonId, t.status)])

/** Har yuborilgan nusxa va unga ustozning javobi. Mezonlar bahodan keyin o'zgarsa ham eski baho buzilmaydi. */
export const workVersions = pgTable('work_versions', {
  id: serial('id').primaryKey(),
  workId: integer('work_id').notNull().references(() => works.id, { onDelete: 'cascade' }),
  n: integer('n').notNull(),
  text: text('text').notNull().default(''),
  link: text('link').notNull().default(''),
  files: jsonb('files').$type<Attach[]>().notNull().default([]),
  late: boolean('late').notNull().default(false),
  decision: text('decision', { enum: ['returned', 'accepted'] }), // bo'sh = tekshirilmagan
  criteria: jsonb('criteria').$type<Criterion[]>().notNull().default([]),
  points: jsonb('points').$type<Record<string, number>>().notNull().default({}),
  marks: jsonb('marks').$type<Mark[]>().notNull().default([]),
  comment: text('comment').notNull().default(''),
  replyFiles: jsonb('reply_files').$type<Attach[]>().notNull().default([]),
  reviewerId: integer('reviewer_id').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: at('reviewed_at'),
  createdAt: created(),
}, t => [uniqueIndex().on(t.workId, t.n)])

/** Video qayerda to'xtagani: keyingi safar shu joydan davom etadi. */
export const watches = pgTable('watches', {
  enrollmentId: integer('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  at: real('at').notNull(),
  far: real('far').notNull(), // eng uzoq borgan joyi
  total: real('total').notNull(),
  updatedAt: at('updated_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.enrollmentId, t.lessonId, t.url] })])

export const comments = pgTable('comments', {
  id: serial('id').primaryKey(),
  lessonId: integer('lesson_id').notNull().references(() => lessons.id, { onDelete: 'cascade' }),
  authorId: integer('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  parentId: integer('parent_id'),
  text: text('text').notNull(),
  createdAt: created(),
}, t => [index().on(t.lessonId)])

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  href: text('href').notNull(),
  sentAt: at('sent_at'), // Telegramga yuborilgan vaqti
  readAt: at('read_at'),
  createdAt: created(),
}, t => [index().on(t.userId)])

/** Suhbat: o'quvchi bilan yakkama-yakka yoki kurs (guruh) uchun umumiy. */
export const chats = pgTable('chats', {
  id: serial('id').primaryKey(),
  schoolId: integer('school_id').notNull().references(() => schools.id, { onDelete: 'cascade' }),
  studentId: integer('student_id').references(() => users.id, { onDelete: 'cascade' }), // faqat yakka suhbatda
  courseId: integer('course_id').references(() => courses.id, { onDelete: 'cascade' }), // faqat umumiy suhbatda
  groupId: integer('group_id').references(() => groups.id, { onDelete: 'cascade' }), // bo'sh bo'lsa butun kurs
  readOnly: boolean('read_only').notNull().default(false), // faqat ustoz jamoasi yozadi
  lastAt: at('last_at').notNull().defaultNow(),
  createdAt: created(),
}, t => [
  uniqueIndex('one_direct_chat').on(t.schoolId, t.studentId).where(sql`${t.studentId} is not null`),
  uniqueIndex('one_course_chat').on(t.courseId).where(sql`${t.courseId} is not null and ${t.groupId} is null`),
  uniqueIndex('one_group_chat').on(t.groupId).where(sql`${t.groupId} is not null`),
  index().on(t.studentId),
])
export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  chatId: integer('chat_id').notNull().references(() => chats.id, { onDelete: 'cascade' }),
  authorId: integer('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  text: text('text').notNull().default(''),
  files: jsonb('files').$type<Attach[]>().notNull().default([]),
  replyId: integer('reply_id'),
  deletedAt: at('deleted_at'),
  createdAt: created(),
}, t => [index().on(t.chatId, t.id)])
export const chatReads = pgTable('chat_reads', {
  chatId: integer('chat_id').notNull().references(() => chats.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  lastId: integer('last_id').notNull(),
}, t => [primaryKey({ columns: [t.chatId, t.userId] })])

/** Jonli dars: Zoom, Meet, Telegram yoki YouTube havolasi bilan belgilangan vaqtda. */
export const lives = pgTable('lives', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  groupId: integer('group_id').references(() => groups.id, { onDelete: 'cascade' }), // bo'sh bo'lsa kursdagi hammaga
  title: text('title').notNull(),
  note: text('note').notNull().default(''),
  url: text('url').notNull(),
  startsAt: at('starts_at').notNull(),
  minutes: integer('minutes').notNull(),
  cancelled: boolean('cancelled').notNull().default(false),
  recording: text('recording').notNull().default(''),
  remindedAt: at('reminded_at'),
  createdAt: created(),
}, t => [index().on(t.courseId, t.startsAt), index().on(t.startsAt)])
export const liveVisits = pgTable('live_visits', {
  liveId: integer('live_id').notNull().references(() => lives.id, { onDelete: 'cascade' }),
  enrollmentId: integer('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  createdAt: created(),
}, t => [primaryKey({ columns: [t.liveId, t.enrollmentId] })])

/** Sotib olishi mumkin bo'lgan odam: savol qoldirgan yoki to'lov sahifasini ochib, to'lamagan. */
export const leads = pgTable('leads', {
  id: serial('id').primaryKey(),
  schoolId: integer('school_id').notNull().references(() => schools.id, { onDelete: 'cascade' }),
  courseId: integer('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  kind: text('kind', { enum: ['form', 'cart'] }).notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  question: text('question').notNull().default(''),
  source: text('source').notNull().default(''),
  stage: text('stage', { enum: ['new', 'talk', 'later', 'won', 'lost'] }).notNull().default('new'),
  callAt: at('call_at'), // ustoz o'ziga belgilagan qo'ng'iroq kuni
  log: jsonb('log').$type<{ at: string; by: string; text: string }[]>().notNull().default([]),
  updatedAt: at('updated_at').notNull().defaultNow(),
  createdAt: created(),
}, t => [uniqueIndex().on(t.courseId, t.phone), index().on(t.schoolId, t.stage)])

export type Chat = typeof chats.$inferSelect
export type Live = typeof lives.$inferSelect
export type Lead = typeof leads.$inferSelect
export type Order = typeof orders.$inferSelect
export type Work = typeof works.$inferSelect
export type WorkVersion = typeof workVersions.$inferSelect
export type User = typeof users.$inferSelect
export type School = typeof schools.$inferSelect
export type Course = typeof courses.$inferSelect
export type Lesson = typeof lessons.$inferSelect
export type Tariff = typeof tariffs.$inferSelect
export type Enrollment = typeof enrollments.$inferSelect
export type Group = typeof groups.$inferSelect
export type Promo = typeof promos.$inferSelect
