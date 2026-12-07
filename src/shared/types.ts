export type PaymentMethod = 'PIX' | 'Dinheiro' | 'Cartão' | 'Transferência';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  document?: string;
  notes?: string;
  autoRemind: boolean;
  createdAt: string;
}

export interface PaymentEntry {
  id: string;
  amount: number;
  paidAt: string;
  method: PaymentMethod;
  note?: string;
}

export interface DebtAccount {
  id: string;
  customerId: string;
  description: string;
  originalAmount: number;
  paidAmount: number;
  dueDate: string; // YYYY-MM-DD
  createdAt: string;
  status: 'open' | 'paid';
  payments: PaymentEntry[];
  lastReminderAt?: string;
  lastReminderRuleId?: string;
}

export interface ReminderRule {
  id: string;
  name: string;
  offsetDays: number; // negative = antes do vencimento, 0 = no dia, positive = dias em atraso
  enabled: boolean;
  template: string;
}

export interface StoreSettings {
  storeName: string;
  pixKey: string;
  autoSendEnabled: boolean;
  sendHour: string; // HH:mm
  cooldownHours: number;
  lastSchedulerRunAt?: string;
}

export interface ReminderLog {
  id: string;
  debtId: string;
  customerId: string;
  customerName: string;
  phone: string;
  ruleId: string;
  ruleName: string;
  triggerType: 'automatic' | 'manual';
  deliveryChannel: 'cloud_api' | 'whatsapp_web';
  status: 'sent' | 'queued_web' | 'failed';
  message: string;
  errorMessage?: string;
  createdAt: string;
}

export interface StoreDatabase {
  customers: Customer[];
  debts: DebtAccount[];
  rules: ReminderRule[];
  reminders: ReminderLog[];
  settings: StoreSettings;
}

export interface AppBootstrapData extends StoreDatabase {
  whatsappCloudConfigured: boolean;
  serverDate: string;
}

export interface AutomationRunSummary {
  evaluatedDebts: number;
  dispatchedCount: number;
  cloudSentCount: number;
  queuedWebCount: number;
  failedCount: number;
  logs: ReminderLog[];
}
