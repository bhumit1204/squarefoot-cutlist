import { createProduct } from './createProduct';
import { defaultMaterials } from './jobMaterials';
import { emptyOrder, putProduct } from './order';
import { SAMPLE_IDS, sampleSettings } from './sampleSettings';
import type { Customer, NewRecord, Order, Product } from './types';

/** Made-up customers and a job, so the demo has something to show straight away. */

let count = 200;
const record: NewRecord = () => ({
  id: `00000000-0000-4000-8000-${String(++count).padStart(12, '0')}`,
  createdAt: sampleSettings.createdAt,
  updatedAt: sampleSettings.updatedAt,
});

export const sampleCustomers: Customer[] = [
  { ...record(), name: 'Asha Patil (sample)', phone: '00000 00001', address: 'Flat 12, Sample Heights\nPune', stateCode: '27' },
  { ...record(), name: 'Rahul Mehta (sample)', phone: '00000 00002', address: '8 Example Road\nNashik', stateCode: '27' },
  // In another state, to show IGST.
  { ...record(), name: 'Neha Shah (sample)', phone: '00000 00003', address: '45 Demo Society\nAhmedabad', stateCode: '24' },
];

function buildSampleOrder(): Order {
  let order: Order = {
    ...emptyOrder('JOB-001', sampleSettings, record, {
      ...defaultMaterials(sampleSettings), shutterMaterialId: SAMPLE_IDS.laminatePly18,
    }),
    customerId: sampleCustomers[0]!.id,
  };
  const add = (type: Product['type'], sqftRate: number) => {
    const product = createProduct(type, order.products, sampleSettings, record, { materials: order.materials });
    order = putProduct(order, { ...product, sqftRate }, record);
  };
  add('wardrobe', 1_400_00);
  add('kitchenBase', 1_600_00);
  add('tvUnit', 1_300_00);
  return order;
}

export const sampleOrder: Order = buildSampleOrder();
