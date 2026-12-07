import { supabase } from '../lib/supabase';
import type {
  AppBootstrapData,
  AutomationRunSummary,
  Customer,
  DebtAccount,
  PaymentMethod,
  ReminderLog,
  ReminderRule,
  StoreSettings,
} from '../shared/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const authHeaders: Record<string, string> = session?.access_token
    ? { Authorization: `Bearer ${session.access_token}` }
    : {};

  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error || `Erro na requisição (${response.status})`);
  }
  return data;
}

export const api = {
  getBootstrap: () => request<AppBootstrapData>('/api/bootstrap'),

  createCustomer: (payload: {
    name: string;
    phone: string;
    document?: string;
    notes?: string;
    autoRemind: boolean;
  }) =>
    request<Customer>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCustomer: (
    id: string,
    payload: Partial<Pick<Customer, 'name' | 'phone' | 'document' | 'notes' | 'autoRemind'>>,
  ) =>
    request<Customer>(`/api/customers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteCustomer: (id: string) =>
    request<{ ok: boolean }>(`/api/customers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createDebt: (payload: {
    customerId: string;
    description: string;
    amount: number;
    dueDate: string;
    installments?: number;
  }) =>
    request<DebtAccount[]>('/api/debts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDebt: (
    id: string,
    payload: Partial<Pick<DebtAccount, 'description' | 'dueDate' | 'originalAmount'>>,
  ) =>
    request<DebtAccount>(`/api/debts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteDebt: (id: string) =>
    request<{ ok: boolean }>(`/api/debts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  registerPayment: (
    debtId: string,
    payload: {
      amount: number;
      method: PaymentMethod;
      paidAt: string;
      note?: string;
    },
  ) =>
    request<DebtAccount>(`/api/debts/${encodeURIComponent(debtId)}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createRule: (payload: Omit<ReminderRule, 'id'>) =>
    request<ReminderRule>('/api/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRule: (id: string, payload: Partial<Omit<ReminderRule, 'id'>>) =>
    request<ReminderRule>(`/api/rules/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteRule: (id: string) =>
    request<{ ok: boolean }>(`/api/rules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateSettings: (payload: Partial<StoreSettings>) =>
    request<StoreSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  sendReminder: (payload: { debtId: string; ruleId?: string; customMessage?: string }) =>
    request<ReminderLog>('/api/reminders/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runAutomation: () =>
    request<AutomationRunSummary>('/api/automation/run', {
      method: 'POST',
    }),
};
