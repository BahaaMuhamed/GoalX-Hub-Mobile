import { apiRequest } from '@/api/client';
import { apiBaseUrl } from '@/config';
import { ApiError } from '@/api/errors';
import { getAccessToken } from '@/auth/storage';

export type PlayerIntakeStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export type PlayerIntake = {
  id: string;
  organizationId: string;
  academyId: string | null;
  fullName: string;
  phone: string;
  subscriptionMonths: number;
  branchId: string;
  branchName: string;
  groupId: string;
  groupName: string;
  totalPaid: number;
  status: PlayerIntakeStatus;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  approvedBy: string;
  approvedByName: string;
  approvedAt: string;
  rejectedReason: string;
  playerId: string;
  completedBy: string;
  completedAt: string;
  notes: string;
};

export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'INSTAPAY'] as const;
export type IntakePayMethod = (typeof PAYMENT_METHODS)[number];

function text(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function numberOf(value: unknown): number {
  return typeof value === 'number' ? value : Number(value) || 0;
}

function mapIntake(value: unknown): PlayerIntake | null {
  const row = record(value);
  const id = text(row?.id);
  if (!id) return null;
  const status = text(row?.status).toUpperCase();
  return {
    id,
    organizationId: text(row?.organizationId),
    academyId: text(row?.academyId) || null,
    fullName: text(row?.fullName),
    phone: text(row?.phone),
    subscriptionMonths: numberOf(row?.subscriptionMonths),
    branchId: text(row?.branchId),
    branchName: text(row?.branchName),
    groupId: text(row?.groupId),
    groupName: text(row?.groupName),
    totalPaid: numberOf(row?.totalPaid),
    status: status === 'APPROVED' || status === 'REJECTED' || status === 'COMPLETED' ? status : 'PENDING',
    createdBy: text(row?.createdBy),
    createdByName: text(row?.createdByName),
    createdAt: text(row?.createdAt),
    approvedBy: text(row?.approvedBy),
    approvedByName: text(row?.approvedByName),
    approvedAt: text(row?.approvedAt),
    rejectedReason: text(row?.rejectedReason),
    playerId: text(row?.playerId),
    completedBy: text(row?.completedBy),
    completedAt: text(row?.completedAt),
    notes: text(row?.notes),
  };
}

export async function listPlayerIntakes(organizationId: string): Promise<PlayerIntake[]> {
  const query = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
  const body = await apiRequest<unknown>(`/player-intakes${query}`, { auth: true });
  return (Array.isArray(body) ? body : []).map(mapIntake).filter((item): item is PlayerIntake => !!item);
}

export async function createPlayerIntake(body: {
  organizationId?: string;
  fullName: string;
  phone: string;
  subscriptionMonths: number;
  branchId: string;
  groupId: string;
  totalPaid: number;
  notes?: string;
}): Promise<PlayerIntake> {
  return mapIntake(await apiRequest<unknown>('/player-intakes', { method: 'POST', auth: true, body })) as PlayerIntake;
}

export async function approvePlayerIntake(id: string): Promise<PlayerIntake> {
  return mapIntake(await apiRequest<unknown>(`/player-intakes/${id}/approve`, { method: 'POST', auth: true, body: {} })) as PlayerIntake;
}

export async function rejectPlayerIntake(id: string, reason?: string): Promise<PlayerIntake> {
  return mapIntake(
    await apiRequest<unknown>(`/player-intakes/${id}/reject`, {
      method: 'POST',
      auth: true,
      body: { reason: reason || undefined },
    }),
  ) as PlayerIntake;
}

export async function completePlayerIntake(
  id: string,
  body: {
    username: string;
    email: string;
    password: string;
    paymentPlanId: string;
    paymentMethodName: string;
    startDate?: string;
    attendedSessions?: number;
  },
): Promise<PlayerIntake> {
  return mapIntake(await apiRequest<unknown>(`/player-intakes/${id}/complete`, { method: 'POST', auth: true, body })) as PlayerIntake;
}

export async function uploadPlayerPhoto(playerId: string, file: { uri: string; name: string; mimeType: string }): Promise<void> {
  const token = await getAccessToken();
  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.mimeType || 'image/jpeg',
  } as unknown as Blob);
  const response = await fetch(`${apiBaseUrl()}/players/${playerId}/photo`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: form,
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new ApiError(response.status, 'PHOTO_FAILED', payload?.message || 'Photo upload failed');
  }
}
