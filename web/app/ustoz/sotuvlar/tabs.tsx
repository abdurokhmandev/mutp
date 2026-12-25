import { Tabs } from '@/components/desk'

export const SaleTabs = ({ open }: { open: number }) => <Tabs label="Sotuvlar" items={[{ href: '/ustoz/sotuvlar', label: 'Hamma toʻlovlar' }, { href: '/ustoz/sotuvlar/bolib', label: 'Boʻlib toʻlayotganlar', count: open }]} />
