import type { Customer, DebtAccount, StoreSettings } from '../shared/types';

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '—';
  const clean = isoDate.slice(0, 10);
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBR(isoTimestamp: string): string {
  if (!isoTimestamp) return '—';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatPhoneBR(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  const local = clean.startsWith('55') && clean.length >= 12 ? clean.slice(2) : clean;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return digits;
}

export function diffDays(dueDate: string, referenceDate: string): number {
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00Z`);
  const ref = new Date(`${referenceDate.slice(0, 10)}T00:00:00Z`);
  return Math.round((ref.getTime() - due.getTime()) / 86_400_000);
}

export type DebtSituation = 'paid' | 'overdue' | 'due_today' | 'upcoming';

export function getDebtSituation(debt: DebtAccount, serverDate: string): {
  situation: DebtSituation;
  daysDelta: number;
  label: string;
  remaining: number;
} {
  const remaining = Math.max(0, Number((debt.originalAmount - debt.paidAmount).toFixed(2)));
  if (debt.status === 'paid' || remaining <= 0) {
    return {
      situation: 'paid',
      daysDelta: 0,
      label: 'Quitado',
      remaining: 0,
    };
  }

  const daysDelta = diffDays(debt.dueDate, serverDate);
  if (daysDelta > 0) {
    return {
      situation: 'overdue',
      daysDelta,
      label: daysDelta === 1 ? '1 dia de atraso' : `${daysDelta} dias de atraso`,
      remaining,
    };
  }
  if (daysDelta === 0) {
    return {
      situation: 'due_today',
      daysDelta: 0,
      label: 'Vence hoje',
      remaining,
    };
  }
  const daysLeft = Math.abs(daysDelta);
  return {
    situation: 'upcoming',
    daysDelta,
    label: daysLeft === 1 ? 'Vence amanhã' : `Vence em ${daysLeft} dias`,
    remaining,
  };
}

export function renderClientTemplate(
  template: string,
  params: {
    customer: Customer;
    debt: DebtAccount;
    settings: StoreSettings;
    serverDate: string;
  },
): string {
  const { customer, debt, settings, serverDate } = params;
  const remaining = Math.max(0, Number((debt.originalAmount - debt.paidAmount).toFixed(2)));
  const daysOverdue = Math.max(0, diffDays(debt.dueDate, serverDate));
  const firstName = customer.name.trim().split(/\s+/)[0] || customer.name;
  const pixText = settings.pixKey.trim() || 'solicite nossa chave PIX';

  return template
    .replace(/\{primeiro_nome\}/g, firstName)
    .replace(/\{nome\}/g, customer.name.trim())
    .replace(/\{valor\}/g, formatCurrency(remaining))
    .replace(/\{vencimento\}/g, formatDateBR(debt.dueDate))
    .replace(/\{dias_atraso\}/g, String(daysOverdue))
    .replace(/\{descricao\}/g, debt.description.trim())
    .replace(/\{loja\}/g, settings.storeName.trim() || 'Nossa Loja')
    .replace(/\{pix\}/g, pixText);
}

export function getSafeWhatsAppHref(phoneDigits: string, message: string): string {
  const digits = phoneDigits.replace(/\D/g, '');
  const normalized =
    digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  if (!/^\d{10,15}$/.test(normalized)) return '#';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
