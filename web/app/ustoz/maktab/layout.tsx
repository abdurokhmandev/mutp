import { Tabs } from '@/components/desk'
import { Head } from '@/components/desk-ui'

export default function SettingsLayout({ children }: LayoutProps<'/ustoz/maktab'>) {
  return <><Head title="Maktab sozlamalari" /><Tabs label="Sozlamalar" items={[{ href: '/ustoz/maktab', label: 'Maʼlumotlar' }, { href: '/ustoz/maktab/qoidalar', label: 'Qoidalar va sertifikat' }, { href: '/ustoz/maktab/tolov', label: 'Toʻlov kartasi' }]} />{children}</>
}
