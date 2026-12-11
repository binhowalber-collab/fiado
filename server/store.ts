import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  Customer,
  DebtAccount,
  ReminderRule,
  StoreDatabase,
} from '../src/shared/types.ts';
import { getTodayISODate } from './whatsapp.ts';

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'fiado-data')
  : path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

function addDays(isoDate: string, delta: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function createInitialDatabase(): StoreDatabase {
  const today = getTodayISODate();
  const nowIso = new Date().toISOString();

  const customers: Customer[] = [
    {
      id: 'cust_ana',
      name: 'Ana Paula Ferreira',
      phone: '5511994218830',
      document: '312.445.908-11',
      notes: 'Cliente mensalista — prefere pagamento via PIX',
      autoRemind: true,
      createdAt: nowIso,
    },
    {
      id: 'cust_marcos',
      name: 'Marcos Vinícius Oliveira',
      phone: '5511983104421',
      document: '409.118.220-04',
      notes: 'Compra de ferramentas na loja física',
      autoRemind: true,
      createdAt: nowIso,
    },
    {
      id: 'cust_juliana',
      name: 'Juliana Costa Mendes',
      phone: '5521991053349',
      document: '198.774.310-89',
      notes: '',
      autoRemind: true,
      createdAt: nowIso,
    },
    {
      id: 'cust_roberto',
      name: 'Roberto Almeida Silva',
      phone: '5531987651209',
      document: '552.890.114-50',
      notes: 'Solicitou parcelamento em 2x no crediário',
      autoRemind: true,
      createdAt: nowIso,
    },
    {
      id: 'cust_camila',
      name: 'Camila Duarte Santos',
      phone: '5511977320918',
      document: '287.641.902-33',
      notes: '',
      autoRemind: true,
      createdAt: nowIso,
    },
  ];

  const debts: DebtAccount[] = [
    {
      id: 'debt_1',
      customerId: 'cust_marcos',
      description: 'Kit Furadeira + Brocas (Parcela 2/2)',
      originalAmount: 420.0,
      paidAmount: 0,
      dueDate: addDays(today, -6),
      createdAt: nowIso,
      status: 'open',
      payments: [],
    },
    {
      id: 'debt_2',
      customerId: 'cust_roberto',
      description: 'Peças automotivas — Nota #1048',
      originalAmount: 680.0,
      paidAmount: 200.0,
      dueDate: addDays(today, -2),
      createdAt: nowIso,
      status: 'open',
      payments: [
        {
          id: 'pay_seed_1',
          amount: 200.0,
          paidAt: addDays(today, -5),
          method: 'PIX',
          note: 'Entrada no balcão',
        },
      ],
    },
    {
      id: 'debt_3',
      customerId: 'cust_ana',
      description: 'Vestido Linho + Blusa Básica',
      originalAmount: 289.9,
      paidAmount: 0,
      dueDate: today,
      createdAt: nowIso,
      status: 'open',
      payments: [],
    },
    {
      id: 'debt_4',
      customerId: 'cust_juliana',
      description: 'Cesta de Cosméticos (Crediário)',
      originalAmount: 195.0,
      paidAmount: 0,
      dueDate: addDays(today, 3),
      createdAt: nowIso,
      status: 'open',
      payments: [],
    },
    {
      id: 'debt_5',
      customerId: 'cust_camila',
      description: 'Calçado Social Couro Preto',
      originalAmount: 310.0,
      paidAmount: 310.0,
      dueDate: addDays(today, -4),
      createdAt: nowIso,
      status: 'paid',
      payments: [
        {
          id: 'pay_seed_2',
          amount: 310.0,
          paidAt: addDays(today, -4),
          method: 'PIX',
          note: 'Quitado no vencimento',
        },
      ],
    },
  ];

  const rules: ReminderRule[] = [
    {
      id: 'rule_pre_3',
      name: 'Lembrete preventivo (3 dias antes)',
      offsetDays: -3,
      enabled: true,
      template:
        'Olá, {primeiro_nome}! Tudo bem? Passando para lembrar que a sua conta ({descricao}) na {loja}, no valor de {valor}, vence em {vencimento}. Para facilitar, nossa chave PIX é: {pix}.',
    },
    {
      id: 'rule_due_0',
      name: 'Aviso no dia do vencimento',
      offsetDays: 0,
      enabled: true,
      template:
        'Oi, {primeiro_nome}! Hoje ({vencimento}) é o vencimento da sua conta ({descricao}) na {loja}, no valor de {valor}. Se já efetuou o pagamento, desconsidere. Chave PIX: {pix}.',
    },
    {
      id: 'rule_late_3',
      name: 'Cobrança leve (3 dias de atraso)',
      offsetDays: 3,
      enabled: true,
      template:
        'Olá, {primeiro_nome}. Notamos que sua parcela ({descricao}) no valor de {valor}, vencida em {vencimento}, está em aberto há {dias_atraso} dias. Podemos regularizar hoje via PIX ({pix})? Qualquer dúvida, fale conosco na {loja}.',
    },
    {
      id: 'rule_late_10',
      name: 'Cobrança firme (10 dias de atraso)',
      offsetDays: 10,
      enabled: true,
      template:
        'Prezado(a) {nome}, sua conta referente a "{descricao}" na {loja} encontra-se vencida há {dias_atraso} dias (saldo de {valor}). Pedimos a gentileza de entrar em contato ou enviar o comprovante via PIX ({pix}) para evitarmos bloqueio de crediário.',
    },
  ];

  return {
    customers,
    debts,
    rules,
    reminders: [],
    settings: {
      storeName: 'Loja Central Variedades',
      pixKey: 'financeiro@lojacentral.com.br',
      autoSendEnabled: true,
      sendHour: '09:00',
      cooldownHours: 24,
    },
  };
}

let cachedDb: StoreDatabase | null = null;

export function loadDatabase(): StoreDatabase {
  if (cachedDb) return cachedDb;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(STORE_FILE)) {
    const initial = createInitialDatabase();
    saveDatabase(initial);
    cachedDb = initial;
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoreDatabase;
    cachedDb = parsed;
    return parsed;
  } catch {
    const fallback = createInitialDatabase();
    saveDatabase(fallback);
    cachedDb = fallback;
    return fallback;
  }
}

export function saveDatabase(db: StoreDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${STORE_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
  cachedDb = db;
}

const SHARED_STORE_ID = 'main';

export async function loadUserStore(
  supabase: SupabaseClient,
  userId: string,
): Promise<StoreDatabase> {
  const { data, error } = await supabase
    .from('shared_store')
    .select('data')
    .eq('id', SHARED_STORE_ID)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao carregar dados no Supabase: ${error.message}`);
  }

  if (data?.data) {
    return data.data as StoreDatabase;
  }

  const initial = createInitialDatabase();
  await saveUserStore(supabase, userId, initial);
  return initial;
}

export async function saveUserStore(
  supabase: SupabaseClient,
  userId: string,
  db: StoreDatabase,
): Promise<void> {
  const { error } = await supabase.from('shared_store').upsert(
    {
      id: SHARED_STORE_ID,
      data: db,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );

  if (error) {
    throw new Error(`Erro ao salvar dados no Supabase: ${error.message}`);
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}
