import { Tabs } from '../components/Tabs';
import { PageHeader } from '../components/PageHeader';
import { goTo, usePagePart } from '../routes';
import { useSession } from '../state/SessionContext';
import { ActivityTab } from './company/ActivityTab';
import { DetailsTab } from './company/DetailsTab';
import { ProductsTab } from './company/ProductsTab';
import { UsersTab } from './company/UsersTab';
import { WhatsAppTab } from './company/WhatsAppTab';

const TABS = [
  { id: 'details', label: 'Company details', content: DetailsTab, ownerOnly: true },
  { id: 'users', label: 'Users', content: UsersTab, ownerOnly: true },
  { id: 'whatsapp', label: 'WhatsApp', content: WhatsAppTab, ownerOnly: true },
  { id: 'activity', label: 'Activity', content: ActivityTab, ownerOnly: true },
  { id: 'products', label: 'Products', content: ProductsTab, ownerOnly: false },
];

/** The business itself: its details, who can log in, and what it sells. Staff only see the products. */
export function CompanyPage() {
  const { isOwner } = useSession();
  const part = usePagePart();
  const tabs = TABS.filter((tab) => isOwner || !tab.ownerOnly);
  const { id, content: Content } = tabs.find((tab) => tab.id === part) ?? tabs[0]!;

  return (
    <>
      <PageHeader title={isOwner ? 'My company' : 'Products'} description={isOwner ? 'Your details, the people who log in, and your standard products.' : 'With a code and a price, and their stickers.'} />
      <Tabs label="My company" tabs={tabs} selected={id} onSelect={(next) => goTo('company', next)}>
        <div className="stack"><Content /></div>
      </Tabs>
    </>
  );
}
