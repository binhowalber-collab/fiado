import { ArrowRight, CheckCircle2, Play, Send } from 'lucide-react';
import type {
  AppBootstrapData,
  Customer,
  DebtAccount,
} from '../shared/types';
import {
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatPhoneBR,
  getDebtSituation,
} from '../utils/format';
import { CompanyLogo } from './CompanyLogo';

interface OverviewViewProps {
  data: AppBootstrapData;
  runningAutomation: boolean;
  onRunAutomation: () => Promise<void>;
  onOpenPayment: (debt: DebtAccount) => void;
  onOpenReminder: (debt: DebtAccount) => void;
  onNavigate: (tab: 'debts' | 'customers' | 'automation' | 'logs') => void;
}

export function OverviewView({
  data,
  runningAutomation,
  onRunAutomation,
  onOpenPayment,
  onOpenReminder,
  onNavigate,
}: OverviewViewProps) {
  const customerMap = new Map<string, Customer>(
    data.customers.map((c) => [c.id, c]),
  );

  let totalOpen = 0;
  let openCount = 0;
  let totalOverdue = 0;
  let overdueCount = 0;
  let totalDueToday = 0;
  let dueTodayCount = 0;
  let totalUpcoming = 0;
  let totalPaid = 0;
  let paidCount = 0;

  const urgentDebts: Array<{
    debt: DebtAccount;
    customer: Customer;
    label: string;
    situation: 'overdue' | 'due_today' | 'upcoming' | 'paid';
    remaining: number;
    daysDelta: number;
  }> = [];

  for (const debt of data.debts) {
    totalPaid += debt.paidAmount;
    if (debt.status === 'paid') {
      paidCount += 1;
      continue;
    }

    const sit = getDebtSituation(debt, data.serverDate);
    totalOpen += sit.remaining;
    openCount += 1;

    if (sit.situation === 'overdue') {
      totalOverdue += sit.remaining;
      overdueCount += 1;
    } else if (sit.situation === 'due_today') {
      totalDueToday += sit.remaining;
      dueTodayCount += 1;
    } else if (sit.situation === 'upcoming') {
      totalUpcoming += sit.remaining;
    }

    const customer = customerMap.get(debt.customerId);
    if (customer && (sit.situation === 'overdue' || sit.situation === 'due_today')) {
      urgentDebts.push({
        debt,
        customer,
        label: sit.label,
        situation: sit.situation,
        remaining: sit.remaining,
        daysDelta: sit.daysDelta,
      });
    }
  }

  urgentDebts.sort((a, b) => b.daysDelta - a.daysDelta);

  const portfolioDenominator = Math.max(1, totalOverdue + totalDueToday + totalUpcoming + totalPaid);
  const pctOverdue = (totalOverdue / portfolioDenominator) * 100;
  const pctToday = (totalDueToday / portfolioDenominator) * 100;
  const pctUpcoming = (totalUpcoming / portfolioDenominator) * 100;
  const pctPaid = (totalPaid / portfolioDenominator) * 100;

  const enabledRulesCount = data.rules.filter((r) => r.enabled).length;

  return (
    <div className="space-y-6">
      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total em Aberto
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(totalOpen)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {openCount} {openCount === 1 ? 'conta ativa' : 'contas ativas'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Vencido / Em Atraso
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-red-700 dark:text-red-400">
            {formatCurrency(totalOverdue)}
          </div>
          <div className="mt-1 text-xs text-red-700 dark:text-red-400">
            {overdueCount} {overdueCount === 1 ? 'conta vencida' : 'contas vencidas'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Vence Hoje
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
            {formatCurrency(totalDueToday)}
          </div>
          <div className="mt-1 text-xs text-amber-700 dark:text-amber-400">
            {dueTodayCount} {dueTodayCount === 1 ? 'vencimento hoje' : 'vencimentos hoje'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Recebido
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalPaid)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {paidCount} {paidCount === 1 ? 'conta quitada' : 'contas quitadas'}
          </div>
        </div>
      </div>

      {/* Portfolio composition bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Composição da Carteira de Crediário
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Proporção entre valores recebidos, a vencer, vencendo hoje e em atraso
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-medium text-red-700 dark:text-red-400">
              Atrasado: <span className="font-mono tabular-nums">{formatCurrency(totalOverdue)}</span>
            </span>
            <span className="font-medium text-amber-700 dark:text-amber-400">
              Hoje: <span className="font-mono tabular-nums">{formatCurrency(totalDueToday)}</span>
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-300">
              A vencer: <span className="font-mono tabular-nums">{formatCurrency(totalUpcoming)}</span>
            </span>
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              Recebido: <span className="font-mono tabular-nums">{formatCurrency(totalPaid)}</span>
            </span>
          </div>
        </div>
        <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          {pctOverdue > 0 && (
            <div style={{ width: `${pctOverdue}%` }} className="bg-red-600 dark:bg-red-500" />
          )}
          {pctToday > 0 && (
            <div style={{ width: `${pctToday}%` }} className="bg-amber-500" />
          )}
          {pctUpcoming > 0 && (
            <div style={{ width: `${pctUpcoming}%` }} className="bg-slate-400 dark:bg-slate-500" />
          )}
          {pctPaid > 0 && (
            <div style={{ width: `${pctPaid}%` }} className="bg-emerald-600 dark:bg-emerald-500" />
          )}
        </div>
      </div>

      {/* Main split: Urgent Queue + Automation Control */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cobranças Prioritárias (Atrasadas e Hoje)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Contas que precisam de atenção imediata ou disparo de lembrete
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('debts')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 whitespace-nowrap shrink-0"
            >
              Ver todas <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {urgentDebts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
                Nenhuma conta vencida ou vencendo hoje
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Todas as contas do crediário estão em dia no momento.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="px-5 py-3">Cliente</th>
                    <th className="px-4 py-3">Vencimento</th>
                    <th className="px-4 py-3">Situação</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                    <th className="px-5 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {urgentDebts.slice(0, 6).map(({ debt, customer, label, situation, remaining }) => (
                    <tr key={debt.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {customer.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {formatPhoneBR(customer.phone)} · {debt.description}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {formatDateBR(debt.dueDate)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        <span
                          className={
                            situation === 'overdue'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(remaining)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenReminder(debt)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                          >
                            <Send className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                            Cobrar
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPayment(debt)}
                            className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
                          >
                            Receber
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Automation summary panel */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <div>
            <div className="flex items-center gap-3">
              <CompanyLogo size="md" storeName={data.settings.storeName} />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Régua Automática WhatsApp
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {data.settings.storeName}
                </p>
              </div>
            </div>

            <dl className="mt-5 divide-y divide-slate-200 border-y border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Agendamento automático</dt>
                <dd
                  className={`font-medium ${
                    data.settings.autoSendEnabled
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {data.settings.autoSendEnabled
                    ? `Ativo (${data.settings.sendHour})`
                    : 'Pausado'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Canal configurado</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {data.whatsappCloudConfigured
                    ? 'WhatsApp Cloud API'
                    : 'WhatsApp Web (fila)'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Regras habilitadas</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {enabledRulesCount} de {data.rules.length}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Última varredura</dt>
                <dd className="font-mono text-slate-700 dark:text-slate-300">
                  {data.settings.lastSchedulerRunAt
                    ? formatDateTimeBR(data.settings.lastSchedulerRunAt)
                    : 'Nunca executada'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={runningAutomation}
              onClick={onRunAutomation}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {runningAutomation ? 'Processando régua...' : 'Executar Régua Agora'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('automation')}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              Configurar Mensagens e Chave PIX
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
