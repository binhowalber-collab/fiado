import type {
  Customer,
  DebtAccount,
  ReminderRule,
  StoreSettings,
} from '../src/shared/types.ts';

export function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function isValidPhoneDigits(digits: string): boolean {
  return /^\d{10,15}$/.test(digits);
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatDateBR(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function getTodayISODate(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function getCurrentSaoPauloHHMM(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(now);
}

export function diffDaysFromToday(dueDate: string, todayDate = getTodayISODate()): number {
  const due = new Date(`${dueDate}T00:00:00Z`);
  const today = new Date(`${todayDate}T00:00:00Z`);
  return Math.round((today.getTime() - due.getTime()) / 86_400_000);
}

export function renderReminderTemplate(
  template: string,
  params: {
    customer: Customer;
    debt: DebtAccount;
    settings: StoreSettings;
    todayDate?: string;
  },
): string {
  const { customer, debt, settings, todayDate } = params;
  const remaining = Math.max(0, Number((debt.originalAmount - debt.paidAmount).toFixed(2)));
  const daysOverdue = Math.max(0, diffDaysFromToday(debt.dueDate, todayDate));
  const firstName = customer.name.trim().split(/\s+/)[0] || customer.name;
  const pixText = settings.pixKey.trim() || 'solicite nossa chave PIX';

  return template
    .replace(/\{primeiro_nome\}/g, firstName)
    .replace(/\{nome\}/g, customer.name.trim())
    .replace(/\{valor\}/g, formatCurrencyBRL(remaining))
    .replace(/\{vencimento\}/g, formatDateBR(debt.dueDate))
    .replace(/\{dias_atraso\}/g, String(daysOverdue))
    .replace(/\{descricao\}/g, debt.description.trim())
    .replace(/\{loja\}/g, settings.storeName.trim() || 'Nossa Loja')
    .replace(/\{pix\}/g, pixText);
}

export function buildWhatsAppWebUrl(phoneDigits: string, message: string): string {
  const cleanDigits = normalizePhoneDigits(phoneDigits);
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function isWhatsAppCloudConfigured(): boolean {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  return Boolean(token && phoneId);
}

export async function dispatchWhatsAppMessage(
  phoneDigits: string,
  message: string,
): Promise<{
  deliveryChannel: 'cloud_api' | 'whatsapp_web';
  status: 'sent' | 'queued_web' | 'failed';
  errorMessage?: string;
}> {
  const cleanPhone = normalizePhoneDigits(phoneDigits);
  if (!isValidPhoneDigits(cleanPhone)) {
    return {
      deliveryChannel: 'cloud_api',
      status: 'failed',
      errorMessage: 'Número de WhatsApp inválido.',
    };
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';

  if (!token || !phoneId) {
    return {
      deliveryChannel: 'whatsapp_web',
      status: 'queued_web',
    };
  }

  try {
    const endpoint = `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(phoneId)}/messages`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: message,
        },
      }),
    });

    if (!response.ok) {
      let detail = `Erro HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as { error?: { message?: string } };
        if (errJson?.error?.message) {
          detail = errJson.error.message;
        }
      } catch {
        // ignore JSON parse failure
      }
      return {
        deliveryChannel: 'cloud_api',
        status: 'failed',
        errorMessage: detail,
      };
    }

    return {
      deliveryChannel: 'cloud_api',
      status: 'sent',
    };
  } catch (err) {
    return {
      deliveryChannel: 'cloud_api',
      status: 'failed',
      errorMessage: err instanceof Error ? err.message : 'Falha de conexão com a API do WhatsApp.',
    };
  }
}
