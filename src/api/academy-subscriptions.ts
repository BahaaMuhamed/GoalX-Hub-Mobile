import { apiRequest } from '@/api/client';

export type AcademySubscriptionStatus = 'PAID' | 'PARTIALLY_PAID' | 'PENDING' | 'OVERDUE' | 'CANCELLED';

export type AcademySubscription = {
  id: string;
  organizationId: string;
  organizationName: string;
  academyId: string;
  academyName: string;
  planName: string;
  paymentMethod: string;
  amount: number;
  amountPaid: number;
  remaining: number;
  startDate: string;
  endDate: string | null;
  status: AcademySubscriptionStatus;
  notes: string;
  currency: string;
};

export type SaveAcademySubscription = {
  academyId: string;
  planName: string;
  paymentMethod: string;
  amount: number;
  amountPaid: number;
  startDate: string;
  endDate: string | null;
  status: AcademySubscriptionStatus;
  notes?: string;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function numberOf(value: unknown): number {
  return typeof value === 'number' ? value : Number(value) || 0;
}

function rowOf(value: unknown): AcademySubscription | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const status = text(row.status) as AcademySubscriptionStatus;
  return {
    id: text(row.id),
    organizationId: text(row.organizationId),
    organizationName: text(row.organizationName),
    academyId: text(row.academyId),
    academyName: text(row.academyName),
    planName: text(row.planName),
    paymentMethod: text(row.paymentMethod),
    amount: numberOf(row.amount),
    amountPaid: numberOf(row.amountPaid),
    remaining: numberOf(row.remaining),
    startDate: text(row.startDate),
    endDate: text(row.endDate) || null,
    status: status || 'PENDING',
    notes: text(row.notes),
    currency: text(row.currency) || 'EGP',
  };
}

export async function listAcademySubscriptions(): Promise<AcademySubscription[]> {
  const body = await apiRequest<unknown>('/platform-academy-subscriptions', { auth: true });
  return (Array.isArray(body) ? body : []).map(rowOf).filter((row): row is AcademySubscription => !!row);
}

export function saveAcademySubscription(id: string | null, body: SaveAcademySubscription): Promise<AcademySubscription> {
  return apiRequest<unknown>(id ? `/platform-academy-subscriptions/${id}` : '/platform-academy-subscriptions', {
    method: id ? 'PUT' : 'POST',
    auth: true,
    body,
  }).then((payload) => rowOf(payload) as AcademySubscription);
}

export function removeAcademySubscription(id: string): Promise<void> {
  return apiRequest<void>(`/platform-academy-subscriptions/${id}`, { method: 'DELETE', auth: true });
}
