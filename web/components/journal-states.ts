import type { CellState } from '@/lib/core/works'

export const CELLS: Record<CellState, [string, string]> = {
  none: ['', 'Baho yoʻq'], shut: ['', 'Hali ochilmagan'], todo: ['', 'Topshirmagan'], late: ['bad', 'Muddati oʻtgan'], sent: ['warn', 'Tekshirish kerak'],
  returned: ['warn', 'Tuzatmoqda'], accepted: ['ok', 'Qabul qilingan'], passed: ['ok', 'Oʻtgan'], failed: ['bad', 'Oʻtmagan'], pending: ['warn', 'Tekshirish kerak'],
}
