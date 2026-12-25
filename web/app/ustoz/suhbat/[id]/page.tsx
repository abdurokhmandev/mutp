import type { Metadata } from 'next'
import { DeskChat } from '../view'

export const metadata: Metadata = { title: 'Suhbat' }
export default async function Page({ params }: PageProps<'/ustoz/suhbat/[id]'>) { return <DeskChat id={Number((await params).id) || -1} /> }
