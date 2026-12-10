/* Single source of truth for order statuses across Admin, Customer Dashboard, Order Tracker, and Receipt */

export const ORDER_STATUS_META = {
  pending_payment: { label: 'Awaiting payment', tone: 'amber' },
  confirmed: { label: 'Order Placed', tone: 'green' },
  in_progress: { label: 'In Progress', tone: 'blue' },
  in_making: { label: 'In Making', tone: 'blue' },
  processing: { label: 'Preparing', tone: 'blue' },
  shipped: { label: 'Shipped', tone: 'blue' },
  out_for_delivery: { label: 'Out for Delivery', tone: 'amber' },
  delivered: { label: 'Delivered', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'grey' },
  refunded: { label: 'Refunded', tone: 'grey' },
  payment_failed: { label: 'Payment failed', tone: 'red' },
};

export const PROGRESS_STEPS = [
  { key: 'confirmed', label: 'Order Placed' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'in_making', label: 'In Making' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
];

export const ACTIVE_TERMINAL = new Set(['delivered', 'cancelled', 'refunded', 'payment_failed']);
export const isActiveOrder = (status) => !ACTIVE_TERMINAL.has(status);

export const statusLabel = (s) => ORDER_STATUS_META[s]?.label || s;
export const statusTone = (s) => ORDER_STATUS_META[s]?.tone || 'grey';

export function progressStepIndex(status) {
  if (status === 'pending_payment') return 0;
  if (status === 'confirmed') return 0;
  if (status === 'in_progress' || status === 'processing') return 1;
  if (status === 'in_making') return 2;
  if (status === 'shipped' || status === 'out_for_delivery') return 3;
  if (status === 'delivered') return 4;
  return -1;
}

export const INDIAN_STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
