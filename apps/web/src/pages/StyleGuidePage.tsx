import { Badge, SampleBadge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { Stepper } from '../components/Stepper';
import { Switch } from '../components/Switch';
import './StyleGuidePage.css';

const COLOURS = [
  'page', 'surface', 'surface-hover', 'border', 'border-strong', 'text', 'text-muted',
  'accent', 'accent-hover', 'accent-soft',
  'sidebar', 'sidebar-hover', 'sidebar-active', 'sidebar-brand',
  'success', 'success-soft', 'warning', 'warning-soft', 'error', 'error-soft',
];

/** Shows the shared components together, to check a change to tokens.css. Development only. */
export function StyleGuidePage() {
  return (
    <>
      <PageHeader
        title="Style guide"
        description="Change styles/tokens.css and see the result here. This page is left out of the client build. The figures are made up."
        actions={
          <>
            <Button>Secondary</Button>
            <Button variant="primary">Primary</Button>
          </>
        }
      />
      <div className="card-grid">
        <StatCard label="Sheets used" icon="sheets" tone="blue" value="9" note="3 materials" />
        <StatCard label="Wastage" icon="wastage" tone="amber" value="31.1%" note="20.1% is usable offcuts" />
        <StatCard label="Total cost" icon="total" tone="green" value="₹52,949" note="Including GST" />
      </div>
      <Card title="Buttons">
        <div className="row">
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="primary" disabled>Disabled</Button>
        </div>
      </Card>
      <Card title="Choices">
        <div className="row">
          <Chip selected>1200</Chip>
          <Chip selected={false}>1500</Chip>
          <Stepper label="Quantity" min={0} max={9} value={3} onChange={() => {}} />
          <Switch label="On" checked onChange={() => {}} />
          <Switch label="Off" checked={false} onChange={() => {}} />
        </div>
      </Card>
      <Card title="Badges">
        <div className="row">
          <Badge>Neutral</Badge>
          <Badge tone="success">Success</Badge>
          <Badge tone="warning">Warning</Badge>
          <Badge tone="error">Error</Badge>
          <SampleBadge />
        </div>
      </Card>
      <Card title="Colours">
        <ul className="style-guide__colours">
          {COLOURS.map((name) => (
            <li key={name}>
              <span className={`style-guide__swatch style-guide__swatch--${name}`} />
              {name}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
