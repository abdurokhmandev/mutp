import type { Live } from '@/lib/schema'
import { tashkent, time } from '@/lib/format'

/** Mavzu, vaqt va havola maydonlari: yangi dars ham, tahrir ham shundan. */
export const LiveFields = ({ live }: { live?: Live }) => <>
  <label className="field"><span>Mavzu</span><input className="in" name="title" required maxLength={120} defaultValue={live?.title} placeholder="Masalan: Speaking 2-qism, jonli mashq" /></label>
  <div className="grid3"><label className="field"><span>Sana</span><input className="in" type="date" name="date" required defaultValue={tashkent(live?.startsAt ?? new Date(Date.now() + 86400_000)).toISOString().slice(0, 10)} /></label>
    <label className="field"><span>Boshlanishi</span><input className="in" type="time" name="time" required defaultValue={live ? time(live.startsAt) : '19:00'} /></label>
    <label className="field"><span>Davomiyligi</span><select className="in" name="minutes" defaultValue={live?.minutes ?? 60}>{[...new Set([30, 45, 60, 90, 120, 180, live?.minutes ?? 60])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{m} daqiqa</option>)}</select></label></div>
  <label className="field"><span>Dars havolasi</span><input className="in" name="url" required inputMode="url" maxLength={500} defaultValue={live?.url} placeholder="https://meet.google.com/..." /><small className="small">Zoom, Google Meet, Telegram, YouTube yoki boshqa. Oʻquvchi havolani dars boshlanishidan 15 daqiqa oldin ochadi.</small></label>
  <label className="field"><span>Nima tayyorlab kelsin</span><textarea className="in" name="note" maxLength={1000} rows={3} defaultValue={live?.note} placeholder="Ixtiyoriy: daftar, yechilgan masalalar" /></label>
</>
