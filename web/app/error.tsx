'use client'
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="page" style={{ paddingBlock: '14vh' }}>
    <div className="stack"><h1>Sahifa ochilmadi</h1>
      <p className="lead mute">Xato bizning tomonda. Qayta urinib koʻring, maʼlumotlaringiz joyida.</p>
      <div><button className="btn" onClick={reset}>Qayta urinish</button></div></div>
  </main>
}
