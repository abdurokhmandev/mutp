import type { Metadata } from 'next'
import { MyChat } from '../view'

export const metadata: Metadata = { title: 'Suhbat' }
export default async function Page({ params }: PageProps<'/kabinet/suhbat/[id]'>) { return <MyChat id={Number((await params).id) || -1} /> }
