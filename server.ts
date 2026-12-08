import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { loadUserStore, newId, saveUserStore } from './server/store.ts';
import {
  diffDaysFromToday,
  dispatchWhatsAppMessage,
  getTodayISODate,
  isValidPhoneDigits,
  isWhatsAppCloudConfigured,
  normalizePhoneDigits,
  renderReminderTemplate,
} from './server/whatsapp.ts';
import type {
  AutomationRunSummary,
  Customer,
  DebtAccount,
  PaymentMethod,
  ReminderLog,
  ReminderRule,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const VALID_METHODS: PaymentMethod[] = ['PIX', 'Dinheiro', 'Cartão', 'Transferência'];

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey =
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const supabaseServer =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

interface AuthenticatedRequest extends express.Request {
  userId: string;
  supabase: SupabaseClient;
}

function asyncRoute(
  handler: (req: AuthenticatedRequest, res: express.Response) => Promise<void>,
): express.RequestHandler {
  return (req, res, next) => {
    void handler(req as AuthenticatedRequest, res).catch(next);
  };
}

async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (!supabaseServer) {
    res.status(500).json({ error: 'Autenticação Supabase não configurada no servidor.' });
    return;
  }

  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Sessão não autenticada. Faça login novamente.' });
    return;
  }

  const { data, error } = await supabaseServer.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }

  const authedReq = req as AuthenticatedRequest;
  authedReq.userId = data.user.id;
  authedReq.supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  next();
}

function isISODateString(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function addMonths(isoDate: string, monthsToAdd: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + monthsToAdd, d));
  // Clamp end-of-month overflow (e.g., Jan 31 + 1 month -> Feb 28/29)
  const expectedMonth = (m - 1 + monthsToAdd) % 12;
  if (target.getUTCMonth() !== (expectedMonth + 12) % 12) {
    target.setUTCDate(0);
  }
  return target.toISOString().slice(0, 10);
}

function findBestRuleForDebt(
  rules: ReminderRule[],
  diffDays: number,
  alreadySentRuleIds: Set<string>,
): ReminderRule | null {
  const enabledRules = [...rules]
    .filter((r) => r.enabled)
    .sort((a, b) => a.offsetDays - b.offsetDays);

  // First check exact day match (e.g., -3, 0, 3, 10)
  const exact = enabledRules.find(
    (r) => r.offsetDays === diffDays && !alreadySentRuleIds.has(r.id),
  );
  if (exact) return exact;

  // For overdue rules (offsetDays > 0), catch up with the highest applicable overdue stage not yet sent
  if (diffDays > 0) {
    const overdueCandidates = enabledRules.filter(
      (r) => r.offsetDays > 0 && diffDays >= r.offsetDays && !alreadySentRuleIds.has(r.id),
    );
    if (overdueCandidates.length > 0) {
      return overdueCandidates[overdueCandidates.length - 1];
    }
  }

  return null;
}

async function runAutomationSweep(
  supabase: SupabaseClient,
  userId: string,
  forceToday = false,
): Promise<AutomationRunSummary> {
  const db = await loadUserStore(supabase, userId);
  const today = getTodayISODate();
  const now = new Date();
  const cooldownMs = Math.max(1, db.settings.cooldownHours || 24) * 3_600_000;

  let evaluatedDebts = 0;
  let dispatchedCount = 0;
  let cloudSentCount = 0;
  let queuedWebCount = 0;
  let failedCount = 0;
  const createdLogs: ReminderLog[] = [];

  for (const debt of db.debts) {
    if (debt.status !== 'open') continue;
    const remaining = Number((debt.originalAmount - debt.paidAmount).toFixed(2));
    if (remaining <= 0) continue;

    const customer = db.customers.find((c) => c.id === debt.customerId);
    if (!customer || !customer.autoRemind) continue;

    evaluatedDebts += 1;

    // Respect cooldown between automatic reminders on the same debt
    if (debt.lastReminderAt && !forceToday) {
      const elapsed = now.getTime() - new Date(debt.lastReminderAt).getTime();
      if (elapsed < cooldownMs) continue;
    }

    const diffDays = diffDaysFromToday(debt.dueDate, today);
    const sentRuleIds = new Set(
      db.reminders
        .filter(
          (log) =>
            log.debtId === debt.id &&
            log.status !== 'failed' &&
            (log.createdAt.slice(0, 10) === today || log.ruleId !== 'manual'),
        )
        .map((log) => log.ruleId),
    );

    const matchedRule = findBestRuleForDebt(db.rules, diffDays, sentRuleIds);
    if (!matchedRule) continue;

    const message = renderReminderTemplate(matchedRule.template, {
      customer,
      debt,
      settings: db.settings,
      todayDate: today,
    });

    const result = await dispatchWhatsAppMessage(customer.phone, message);
    const logEntry: ReminderLog = {
      id: newId('rem'),
      debtId: debt.id,
      customerId: customer.id,
      customerName: customer.name,
      phone: customer.phone,
      ruleId: matchedRule.id,
      ruleName: matchedRule.name,
      triggerType: 'automatic',
      deliveryChannel: result.deliveryChannel,
      status: result.status,
      message,
      errorMessage: result.errorMessage,
      createdAt: new Date().toISOString(),
    };

    db.reminders.unshift(logEntry);
    createdLogs.push(logEntry);
    dispatchedCount += 1;

    if (result.status === 'sent') {
      cloudSentCount += 1;
      debt.lastReminderAt = logEntry.createdAt;
      debt.lastReminderRuleId = matchedRule.id;
    } else if (result.status === 'queued_web') {
      queuedWebCount += 1;
      debt.lastReminderAt = logEntry.createdAt;
      debt.lastReminderRuleId = matchedRule.id;
    } else {
      failedCount += 1;
    }
  }

  // Keep reminder logs bounded to last 500 entries
  if (db.reminders.length > 500) {
    db.reminders = db.reminders.slice(0, 500);
  }

  db.settings.lastSchedulerRunAt = new Date().toISOString();
  await saveUserStore(supabase, userId, db);

  return {
    evaluatedDebts,
    dispatchedCount,
    cloudSentCount,
    queuedWebCount,
    failedCount,
    logs: createdLogs,
  };
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req, res, next) => {
    void requireAuth(req, res, next);
  });

  app.get(
    '/api/bootstrap',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      res.json({
        ...db,
        whatsappCloudConfigured: isWhatsAppCloudConfigured(),
        serverDate: getTodayISODate(),
      });
    }),
  );

  // Customers CRUD
  app.post(
    '/api/customers',
    asyncRoute(async (req, res) => {
      const { name, phone, document, notes, autoRemind } = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 120) {
        res.status(400).json({ error: 'Informe um nome válido (2 a 120 caracteres).' });
        return;
      }

      const normalizedPhone = normalizePhoneDigits(typeof phone === 'string' ? phone : '');
      if (!isValidPhoneDigits(normalizedPhone)) {
        res.status(400).json({ error: 'Informe um número de WhatsApp válido com DDD.' });
        return;
      }

      const db = await loadUserStore(req.supabase, req.userId);
      const customer: Customer = {
        id: newId('cust'),
        name: name.trim(),
        phone: normalizedPhone,
        document: typeof document === 'string' ? document.trim().slice(0, 40) : '',
        notes: typeof notes === 'string' ? notes.trim().slice(0, 400) : '',
        autoRemind: typeof autoRemind === 'boolean' ? autoRemind : true,
        createdAt: new Date().toISOString(),
      };

      db.customers.unshift(customer);
      await saveUserStore(req.supabase, req.userId, db);
      res.status(201).json(customer);
    }),
  );

  app.patch(
    '/api/customers/:id',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      const customer = db.customers.find((c) => c.id === req.params.id);
      if (!customer) {
        res.status(404).json({ error: 'Cliente não encontrado.' });
        return;
      }

      const { name, phone, document, notes, autoRemind } = req.body ?? {};
      if (name !== undefined) {
        if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 120) {
          res.status(400).json({ error: 'Nome inválido.' });
          return;
        }
        customer.name = name.trim();
      }

      if (phone !== undefined) {
        const normalized = normalizePhoneDigits(typeof phone === 'string' ? phone : '');
        if (!isValidPhoneDigits(normalized)) {
          res.status(400).json({ error: 'WhatsApp inválido.' });
          return;
        }
        customer.phone = normalized;
      }

      if (document !== undefined && typeof document === 'string') {
        customer.document = document.trim().slice(0, 40);
      }

      if (notes !== undefined && typeof notes === 'string') {
        customer.notes = notes.trim().slice(0, 400);
      }

      if (typeof autoRemind === 'boolean') {
        customer.autoRemind = autoRemind;
      }

      await saveUserStore(req.supabase, req.userId, db);
      res.json(customer);
    }),
  );

  app.delete(
    '/api/customers/:id',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      const index = db.customers.findIndex((c) => c.id === req.params.id);
      if (index === -1) {
        res.status(404).json({ error: 'Cliente não encontrado.' });
        return;
      }

      const hasOpenDebt = db.debts.some(
        (d) => d.customerId === req.params.id && d.status === 'open',
      );
      if (hasOpenDebt) {
        res.status(400).json({
          error: 'Não é possível excluir um cliente com contas em aberto. Quite ou remova as contas primeiro.',
        });
        return;
      }

      db.customers.splice(index, 1);
      db.debts = db.debts.filter((d) => d.customerId !== req.params.id);
      await saveUserStore(req.supabase, req.userId, db);
      res.json({ ok: true });
    }),
  );

  // Debts CRUD
  app.post(
    '/api/debts',
    asyncRoute(async (req, res) => {
      const { customerId, description, amount, dueDate, installments } = req.body ?? {};
      const db = await loadUserStore(req.supabase, req.userId);

    const customer = db.customers.find((c) => c.id === customerId);
    if (!customer) {
      res.status(400).json({ error: 'Selecione um cliente válido.' });
      return;
    }

    if (typeof description !== 'string' || description.trim().length < 2 || description.trim().length > 180) {
      res.status(400).json({ error: 'Informe uma descrição válida (2 a 180 caracteres).' });
      return;
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1_000_000) {
      res.status(400).json({ error: 'Informe um valor válido maior que zero.' });
      return;
    }

    if (!isISODateString(dueDate)) {
      res.status(400).json({ error: 'Data de vencimento inválida.' });
      return;
    }

    const numInstallments =
      installments !== undefined ? Math.floor(Number(installments)) : 1;
    if (!Number.isFinite(numInstallments) || numInstallments < 1 || numInstallments > 24) {
      res.status(400).json({ error: 'Número de parcelas deve estar entre 1 e 24.' });
      return;
    }

    const created: DebtAccount[] = [];
    const perInstallment = Number((parsedAmount / numInstallments).toFixed(2));
    const remainder = Number((parsedAmount - perInstallment * numInstallments).toFixed(2));
    const nowIso = new Date().toISOString();

    for (let i = 0; i < numInstallments; i += 1) {
      const installmentAmount = i === 0 ? Number((perInstallment + remainder).toFixed(2)) : perInstallment;
      const suffix = numInstallments > 1 ? ` (Parcela ${i + 1}/${numInstallments})` : '';
      const debt: DebtAccount = {
        id: newId('debt'),
        customerId: customer.id,
        description: `${description.trim()}${suffix}`.slice(0, 200),
        originalAmount: installmentAmount,
        paidAmount: 0,
        dueDate: addMonths(dueDate, i),
        createdAt: nowIso,
        status: 'open',
        payments: [],
      };
      db.debts.unshift(debt);
      created.push(debt);
    }

      await saveUserStore(req.supabase, req.userId, db);
      res.status(201).json(created);
    }),
  );

  app.patch(
    '/api/debts/:id',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      const debt = db.debts.find((d) => d.id === req.params.id);
      if (!debt) {
        res.status(404).json({ error: 'Conta não encontrada.' });
        return;
      }

      const { description, dueDate, originalAmount } = req.body ?? {};
      if (description !== undefined) {
        if (typeof description !== 'string' || description.trim().length < 2 || description.trim().length > 200) {
          res.status(400).json({ error: 'Descrição inválida.' });
          return;
        }
        debt.description = description.trim();
      }

      if (dueDate !== undefined) {
        if (!isISODateString(dueDate)) {
          res.status(400).json({ error: 'Data de vencimento inválida.' });
          return;
        }
        debt.dueDate = dueDate;
      }

      if (originalAmount !== undefined) {
        const parsed = Number(originalAmount);
        if (!Number.isFinite(parsed) || parsed < debt.paidAmount || parsed <= 0 || parsed > 1_000_000) {
          res.status(400).json({
            error: 'O valor total não pode ser menor que o valor já pago.',
          });
          return;
        }
        debt.originalAmount = Number(parsed.toFixed(2));
        debt.status = debt.paidAmount >= debt.originalAmount ? 'paid' : 'open';
      }

      await saveUserStore(req.supabase, req.userId, db);
      res.json(debt);
    }),
  );

  app.delete(
    '/api/debts/:id',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      const idx = db.debts.findIndex((d) => d.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Conta não encontrada.' });
        return;
      }

      db.debts.splice(idx, 1);
      await saveUserStore(req.supabase, req.userId, db);
      res.json({ ok: true });
    }),
  );

  // Register full or partial payment
  app.post(
    '/api/debts/:id/payments',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
    const debt = db.debts.find((d) => d.id === req.params.id);
    if (!debt) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }

    const remaining = Number((debt.originalAmount - debt.paidAmount).toFixed(2));
    if (remaining <= 0 || debt.status === 'paid') {
      res.status(400).json({ error: 'Esta conta já está quitada.' });
      return;
    }

    const { amount, method, paidAt, note } = req.body ?? {};
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > remaining + 0.01) {
      res.status(400).json({
        error: `Informe um valor entre R$ 0,01 e ${remaining.toFixed(2).replace('.', ',')}.`,
      });
      return;
    }

    const safeAmount = Math.min(remaining, Number(parsedAmount.toFixed(2)));
    const safeMethod: PaymentMethod = VALID_METHODS.includes(method) ? method : 'PIX';
    const safePaidAt = isISODateString(paidAt) ? paidAt : getTodayISODate();

    debt.payments.unshift({
      id: newId('pay'),
      amount: safeAmount,
      paidAt: safePaidAt,
      method: safeMethod,
      note: typeof note === 'string' ? note.trim().slice(0, 180) : '',
    });

    debt.paidAmount = Number((debt.paidAmount + safeAmount).toFixed(2));
    if (debt.paidAmount >= debt.originalAmount - 0.005) {
      debt.paidAmount = debt.originalAmount;
      debt.status = 'paid';
    }

      await saveUserStore(req.supabase, req.userId, db);
      res.json(debt);
    }),
  );

  // Rules management
  app.post(
    '/api/rules',
    asyncRoute(async (req, res) => {
      const { name, offsetDays, enabled, template } = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
        res.status(400).json({ error: 'Nome da regra inválido.' });
        return;
      }
      const parsedOffset = Math.floor(Number(offsetDays));
      if (!Number.isFinite(parsedOffset) || parsedOffset < -60 || parsedOffset > 365) {
        res.status(400).json({ error: 'Dias de disparo deve estar entre -60 e 365.' });
        return;
      }
      if (typeof template !== 'string' || template.trim().length < 5 || template.trim().length > 1200) {
        res.status(400).json({ error: 'Modelo de mensagem inválido.' });
        return;
      }

      const db = await loadUserStore(req.supabase, req.userId);
      const rule: ReminderRule = {
        id: newId('rule'),
        name: name.trim(),
        offsetDays: parsedOffset,
        enabled: typeof enabled === 'boolean' ? enabled : true,
        template: template.trim(),
      };
      db.rules.push(rule);
      db.rules.sort((a, b) => a.offsetDays - b.offsetDays);
      await saveUserStore(req.supabase, req.userId, db);
      res.status(201).json(rule);
    }),
  );

  app.put(
    '/api/rules/:id',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      const rule = db.rules.find((r) => r.id === req.params.id);
      if (!rule) {
        res.status(404).json({ error: 'Regra não encontrada.' });
        return;
      }

      const { name, offsetDays, enabled, template } = req.body ?? {};
      if (name !== undefined) {
        if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
          res.status(400).json({ error: 'Nome da regra inválido.' });
          return;
        }
        rule.name = name.trim();
      }

      if (offsetDays !== undefined) {
        const parsed = Math.floor(Number(offsetDays));
        if (!Number.isFinite(parsed) || parsed < -60 || parsed > 365) {
          res.status(400).json({ error: 'Dias de disparo inválido.' });
          return;
        }
        rule.offsetDays = parsed;
      }

      if (typeof enabled === 'boolean') {
        rule.enabled = enabled;
      }

      if (template !== undefined) {
        if (typeof template !== 'string' || template.trim().length < 5 || template.trim().length > 1200) {
          res.status(400).json({ error: 'Modelo de mensagem inválido.' });
          return;
        }
        rule.template = template.trim();
      }

      db.rules.sort((a, b) => a.offsetDays - b.offsetDays);
      await saveUserStore(req.supabase, req.userId, db);
      res.json(rule);
    }),
  );

  app.delete(
    '/api/rules/:id',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      const idx = db.rules.findIndex((r) => r.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Regra não encontrada.' });
        return;
      }
      db.rules.splice(idx, 1);
      await saveUserStore(req.supabase, req.userId, db);
      res.json({ ok: true });
    }),
  );

  // Settings
  app.put(
    '/api/settings',
    asyncRoute(async (req, res) => {
      const db = await loadUserStore(req.supabase, req.userId);
      const { storeName, pixKey, autoSendEnabled, sendHour, cooldownHours } = req.body ?? {};

      if (storeName !== undefined) {
        if (typeof storeName !== 'string' || storeName.trim().length < 2 || storeName.trim().length > 100) {
          res.status(400).json({ error: 'Nome da loja inválido.' });
          return;
        }
        db.settings.storeName = storeName.trim();
      }

      if (pixKey !== undefined && typeof pixKey === 'string') {
        db.settings.pixKey = pixKey.trim().slice(0, 140);
      }

      if (typeof autoSendEnabled === 'boolean') {
        db.settings.autoSendEnabled = autoSendEnabled;
      }

      if (sendHour !== undefined) {
        if (typeof sendHour !== 'string' || !/^\d{2}:\d{2}$/.test(sendHour)) {
          res.status(400).json({ error: 'Horário de envio inválido.' });
          return;
        }
        db.settings.sendHour = sendHour;
      }

      if (cooldownHours !== undefined) {
        const parsed = Math.floor(Number(cooldownHours));
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 168) {
          res.status(400).json({ error: 'Intervalo mínimo deve ser entre 1 e 168 horas.' });
          return;
        }
        db.settings.cooldownHours = parsed;
      }

      await saveUserStore(req.supabase, req.userId, db);
      res.json(db.settings);
    }),
  );

  // Manual WhatsApp Reminder Send
  app.post(
    '/api/reminders/send',
    asyncRoute(async (req, res) => {
      const { debtId, ruleId, customMessage } = req.body ?? {};
      const db = await loadUserStore(req.supabase, req.userId);

    const debt = db.debts.find((d) => d.id === debtId);
    if (!debt) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }

    const customer = db.customers.find((c) => c.id === debt.customerId);
    if (!customer) {
      res.status(404).json({ error: 'Cliente não encontrado.' });
      return;
    }

    const selectedRule = ruleId
      ? db.rules.find((r) => r.id === ruleId)
      : findBestRuleForDebt(db.rules, diffDaysFromToday(debt.dueDate), new Set()) || db.rules[0];

    const rawMessage =
      typeof customMessage === 'string' && customMessage.trim().length > 0
        ? customMessage.trim().slice(0, 1500)
        : selectedRule
          ? renderReminderTemplate(selectedRule.template, {
              customer,
              debt,
              settings: db.settings,
            })
          : renderReminderTemplate(
              'Olá, {primeiro_nome}! Lembramos da sua conta ({descricao}) no valor de {valor}, vencida em {vencimento}, na {loja}. Chave PIX: {pix}.',
              { customer, debt, settings: db.settings },
            );

    const dispatchResult = await dispatchWhatsAppMessage(customer.phone, rawMessage);
    const logEntry: ReminderLog = {
      id: newId('rem'),
      debtId: debt.id,
      customerId: customer.id,
      customerName: customer.name,
      phone: customer.phone,
      ruleId: selectedRule?.id || 'manual',
      ruleName: selectedRule?.name || 'Envio Manual',
      triggerType: 'manual',
      deliveryChannel: dispatchResult.deliveryChannel,
      status: dispatchResult.status,
      message: rawMessage,
      errorMessage: dispatchResult.errorMessage,
      createdAt: new Date().toISOString(),
    };

    db.reminders.unshift(logEntry);
    if (db.reminders.length > 500) {
      db.reminders = db.reminders.slice(0, 500);
    }

    if (dispatchResult.status !== 'failed') {
      debt.lastReminderAt = logEntry.createdAt;
      debt.lastReminderRuleId = logEntry.ruleId;
    }

      await saveUserStore(req.supabase, req.userId, db);
      res.json(logEntry);
    }),
  );

  // Trigger WhatsApp Web daily queue sweep
  app.post(
    '/api/automation/run',
    asyncRoute(async (req, res) => {
      const summary = await runAutomationSweep(req.supabase, req.userId, true);
      res.json(summary);
    }),
  );

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro interno no servidor.',
      });
    },
  );

  return app;
}

async function startLocalServer() {
  const app = createApiApp();

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fiado em Dia server listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  void startLocalServer();
}
