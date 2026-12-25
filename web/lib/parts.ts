/** `from` qism to'langan bo'lsa, `to`-qismgacha beriladigan summa. Yaxlitlash qoldig'i oxirgi qismga tushadi. */
export function sumParts(total: number, parts: number, from: number, to: number) {
  const one = parts > 1 ? Math.floor(total / parts / 1000) * 1000 || Math.floor(total / parts) : total
  return to === parts ? total - one * from : one * (to - from)
}
