import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Send, Trash2, X } from 'lucide-react';
import type { Customer, DebtAccount, ReminderLog } from '../shared/types';
import {
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatPhoneBR,
  getDebtSituation,
} from '../utils/format';

interface CustomersViewProps {
  customers: Customer[];
  debts: DebtAccount[];
  reminders: ReminderLog[];
  serverDate: string;
  onNewCustomer: () => void;
  onEditCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customer: Customer) => void;
  onToggleAutoRemind: (customer: Customer) => Promise<void>;
  onNewDebtForCustomer: (customerId: string) => void;
  onOpenPayment: (debt: DebtAccount) => void;
  onOpenReminder: (debt: DebtAccount) => void;
}

export function CustomersView({
  customers,
  debts,
  reminders,
  serverDate,
  onNewCustomer,
  onEditCustomer,
  onDeleteCustomer,
  onToggleAutoRemind,
  onNewDebtForCustomer,
  onOpenPayment,
  onOpenReminder,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  const customerSummaries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return customers
      .map((customer) => {
        const custDebts = debts.filter((d) => d.customerId === customer.id);
        let openTotal = 0;
        let overdueTotal = 0;
        let openCount = 0;

        for (const debt of custDebts) {
          if (debt.status === 'paid') continue;
          const sit = getDebtSituation(debt, serverDate);
          openTotal += sit.remaining;
          openCount += 1;
          if (sit.situation === 'overdue') {
            overdueTotal += sit.remaining;
          }
        }

        return { customer, openTotal, overdueTotal, openCount, custDebts };
      })
      .filter(({ customer }) => {
        if (!query) return true;
        return (
          customer.name.toLowerCase().includes(query) ||
          customer.phone.includes(query.replace(/\D/g, '')) ||
          (customer.document?.toLowerCase().includes(query) ?? false)
        );
      });
  }, [customers, debts, serverDate, search]);

  const selectedDetail = useMemo(
    () => customerSummaries.find((s) => s.customer.id === selectedCustomerId) ?? null,
    [customerSummaries, selectedCustomerId],
  );

  const selectedLogs = useMemo(() => {
    if (!selectedCustomerId) return [];
    return reminders.filter((r) => r.customerId === selectedCustomerId).slice(0, 10);
  }, [reminders, selectedCustomerId]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente por nome, WhatsApp ou CPF..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <button
          type="button"
          onClick={onNewCustomer}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Novo Cliente
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {customerSummaries.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhum cliente encontrado
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Cadastre os clientes do seu crediário para controlar contas e enviar cobranças.
            </p>
            <button
              type="button"
              onClick={onNewCustomer}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Cadastrar Primeiro Cliente
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-4 py-3">WhatsApp</th>
                  <th className="px-4 py-3 text-right">Contas Abertas</th>
                  <th className="px-4 py-3 text-right">Saldo Devedor</th>
                  <th className="px-4 py-3 text-right">Em Atraso</th>
                  <th className="px-4 py-3">Cobrança Automática</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {customerSummaries.map(
                  ({ customer, openTotal, overdueTotal, openCount }) => (
                    <tr
                      key={customer.id}
                      onClick={() => setSelectedCustomerId(customer.id)}
                      className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {customer.name}
                        </div>
                        {customer.document && (
                          <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {customer.document}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatPhoneBR(customer.phone)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {openCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(openTotal)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs font-medium tabular-nums ${
                          overdueTotal > 0
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-slate-400 dark:text-slate-600'
                        }`}
                      >
                        {overdueTotal > 0 ? formatCurrency(overdueTotal) : '—'}
                      </td>
                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => void onToggleAutoRemind(customer)}
                          className={`text-xs font-medium ${
                            customer.autoRemind
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          } hover:underline`}
                        >
                          {customer.autoRemind ? 'Ativada' : 'Desativada'}
                        </button>
                      </td>
                      <td
                        className="px-5 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onNewDebtForCustomer(customer.id)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                          >
                            + Conta
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditCustomer(customer)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            aria-label="Editar cliente"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomer(customer)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                            aria-label="Excluir cliente"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Detail Drawer */}
      {selectedDetail && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 dark:bg-black/60">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {selectedDetail.customer.name}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {formatPhoneBR(selectedDetail.customer.phone)}
                  {selectedDetail.customer.document
                    ? ` · ${selectedDetail.customer.document}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                aria-label="Fechar detalhes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {selectedDetail.customer.notes && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  {selectedDetail.customer.notes}
                </div>
              )}

              <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Saldo em Aberto</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(selectedDetail.openTotal)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Em Atraso</div>
                  <div
                    className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                      selectedDetail.overdueTotal > 0
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatCurrency(selectedDetail.overdueTotal)}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Contas do Cliente ({selectedDetail.custDebts.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => onNewDebtForCustomer(selectedDetail.customer.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Nova Conta
                  </button>
                </div>

                {selectedDetail.custDebts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma conta lançada ainda.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {selectedDetail.custDebts.map((debt) => {
                      const sit = getDebtSituation(debt, serverDate);
                      return (
                        <div key={debt.id} className="p-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {debt.description}
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                Vencimento {formatDateBR(debt.dueDate)} ·{' '}
                                <span
                                  className={
                                    sit.situation === 'overdue'
                                      ? 'font-medium text-red-700 dark:text-red-400'
                                      : sit.situation === 'due_today'
                                        ? 'font-medium text-amber-700 dark:text-amber-400'
                                        : sit.situation === 'paid'
                                          ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                          : 'text-slate-600 dark:text-slate-400'
                                  }
                                >
                                  {sit.label}
                                </span>
                              </div>
                            </div>
                            <div className="text-right font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatCurrency(sit.remaining)}
                            </div>
                          </div>

                          {debt.payments.length > 0 && (
                            <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                              {debt.payments.map((p) => (
                                <div key={p.id} className="flex items-center justify-between">
                                  <span>
                                    Pago em {formatDateBR(p.paidAt)} ({p.method})
                                  </span>
                                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                    +{formatCurrency(p.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          {debt.status === 'open' && (
                            <div className="mt-3 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenReminder(debt)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Send className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                                Cobrar
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenPayment(debt)}
                                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                              >
                                Receber
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Últimos Lembretes Enviados
                </h4>
                {selectedLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhum lembrete registrado para este cliente.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {selectedLogs.map((log) => (
                      <div key={log.id} className="p-3 text-xs">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {log.ruleName}
                          </span>
                          <span className="font-mono">{formatDateTimeBR(log.createdAt)}</span>
                        </div>
                        <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                          {log.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
