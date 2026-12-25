import { reviewCourse } from '@/app/actions'
import { Form } from './form'
import { Icon } from './icons'

export const ReviewForm = ({ courseId, initial }: { courseId: number; initial?: { rating: number; text: string } }) => (
  <Form action={reviewCourse.bind(null, courseId)} submit={initial ? 'Sharhni yangilash' : 'Sharh qoldirish'} button="btn line" className="panel stack">
    <fieldset className="stack tight"><legend><h3>{initial ? 'Sizning bahoyingiz' : 'Kurs sizga yoqdimi?'}</h3></legend>
      <div style={{ marginTop: 8 }}><span className="rate">{[5, 4, 3, 2, 1].map(n => <span key={n} style={{ display: 'contents' }}><input type="radio" id={`baho-${n}`} name="rating" value={n} required defaultChecked={initial?.rating === n} /><label htmlFor={`baho-${n}`}><span className="sr">5 dan {n}</span><Icon name="star" /></label></span>)}</span></div></fieldset>
    <label className="field"><span>Sharh</span><textarea className="in" name="text" maxLength={1000} defaultValue={initial?.text} placeholder="Nima foydali boʻldi, nima yetishmadi?" /><small className="small">Ismingiz bilan kurs sahifasida koʻrinadi</small></label>
  </Form>
)
