import type { Metadata } from 'next'
import { MyChat } from './view'

export const metadata: Metadata = { title: 'Suhbat' }
export default function Page() { return <MyChat /> }
