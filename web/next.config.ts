import type { NextConfig } from 'next'

const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
]

const config: NextConfig = {
  poweredByHeader: false,
  // Lokal sinovda ustoz va o'quvchi ikki manzildan bir vaqtda kiradi
  allowedDevOrigins: ['127.0.0.1'],
  // Fayllar Blob omborida bo'lsa, brauzer ularni to'g'ri o'sha yerga yuklaydi
  env: { NEXT_PUBLIC_CLOUD_FILES: process.env.BLOB_READ_WRITE_TOKEN ? '1' : '' },
  // PGlite o'z WASM faylini diskdan o'qiydi
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  turbopack: { root: import.meta.dirname },
  headers: async () => [{ source: '/:path*', headers }],
}

export default config
