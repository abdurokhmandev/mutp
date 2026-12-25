const RIM = Array.from({ length: 48 }, (_, i) => { const a = i * Math.PI / 24, k = i % 2 ? 44 : 49; return `${(50 + k * Math.sin(a)).toFixed(1)} ${(50 - k * Math.cos(a)).toFixed(1)}` }).join('L')
/** 3D muhr qog'ozga tushmaydi, chop etishda o'rniga shu chizma chiqadi. */
export const PaperSeal = () => (
  <svg className="paper-seal" viewBox="0 0 100 136" aria-hidden>
    <path d="M30 84 18 134l15-8 9 10 10-46zM70 84l12 50-15-8-9 10-10-46z" fill="var(--main)" />
    <path d={`M${RIM}z`} fill="#dd9412" /><circle cx="50" cy="50" r="38" fill="#f6c14e" /><circle cx="50" cy="50" r="31" fill="var(--main)" />
    <path d="M50 24 56 44 76 50 56 56 50 76 44 56 24 50 44 44z" fill="#f6c14e" />
  </svg>
)

/** Belgi: peshtoq, eshigi esa ochiq kitob. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg className="sign-mark" width={size} height={size * 1.12} viewBox="0 0 25 28" aria-hidden>
    <path d="M0 28V13.500Q0 5.500 12.500 0 25 5.500 25 13.500V28z" fill="var(--logo, var(--anor))" />
    <path d="M4 28V14.600Q4 8.900 12.500 4.700 21 8.900 21 14.600V28z" fill="var(--logo-in, var(--paper))" />
    <path d="M12.500 28V16.200Q9 12.900 5.800 13.100V25.400Q9.500 25.400 12.500 28zM12.500 28V16.200Q16 12.900 19.200 13.100V25.400Q15.500 25.400 12.500 28z" fill="var(--gold)" /><path d="M12.500 16.200V28" stroke="var(--logo-in, var(--paper))" strokeWidth="1.300" />
  </svg>
)
