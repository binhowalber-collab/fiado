import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Send, Trash2 } from 'lucide-react';
import type { Customer, DebtAccount } from '../shared/types';
import {
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatPhoneBR,
  getDebtSituation,
} from '../utils/format';

type StatusFilter = 'all' | 'overdue' | 'due_today' | 'upcoming' | 'paid';

interface DebtsViewProps {
  debts: DebtAccount[];
  customers: Customer[];
  serverDate: string;
  onNewDebt: () => void;
  onEditDebt: (debt: DebtAccount) => void;
  onDeleteDebt: (debt: DebtAccount) => void;
  onOpenPayment: (debt: DebtAccount) => void;
  onOpenReminder: (debt: DebtAccount) => void;
}

export function DebtsView({
  debts,
  customers,
  serverDate,
  onNewDebt,
  onEditDebt,
  onDeleteDebt,
  onOpenPayment,
  onOpenReminder,
}: DebtsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers],
  );

  const enriched = useMemo(() => {
    const query = search.trim().toLowerCase();
    return debts
      .map((debt) => {
        const customer = customerMap.get(debt.customerId);
        const sit = getDebtSituation(debt, serverDate);
        return { debt, customer, sit };
      })
      .filter(({ debt, customer, sit }) => {
        if (filter !== 'all' && sit.situation !== filter) return false;
        if (customerFilter !== 'all' && debt.customerId !== customerFilter) return false;
        if (!query) return true;
        const nameMatch = customer?.name.toLowerCase().includes(query) ?? false;
        const phoneMatch = customer?.phone.includes(query.replace(/\D/g, '')) ?? false;
        const descMatch = debt.description.toLowerCase().includes(query);
        return nameMatch || phoneMatch || descMatch;
      })
      .sort((a, b) => {
        if (a.sit.situation === 'paid' && b.sit.situation !== 'paid') return 1;
        if (a.sit.situation !== 'paid' && b.sit.situation === 'paid') return -1;
        return a.debt.dueDate.localeCompare(b.debt.dueDate);
      });
  }, [debts, customerMap, serverDate, filter, customerFilter, search]);

  const filterTabs: Array<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: 'Todas' },
    { id: 'overdue', label: 'Em atraso' },
    { id: 'due_today', label: 'Vence hoje' },
    { id: 'upcoming', label: 'A vencer' },
    { id: 'paid', label: 'Quitadas' },
  ];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente ou nota..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">Todos os clientes</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onNewDebt}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Conta
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {enriched.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhuma conta encontrada para os filtros selecionados
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Ajuste a busca ou cadastre um novo lançamento no crediário.
            </p>
            <button
              type="button"
              onClick={onNewDebt}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Lançar Primeira Conta
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-4 py-3">Descrição</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3 text-right">Valor Original</th>
                  <th className="px-4 py-3 text-right">Saldo Aberto</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3">Último Lembrete</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {enriched.map(({ debt, customer, sit }) => (
                  <tr key={debt.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {customer?.name ?? 'Cliente removido'}
                      </div>
                      {customer && (
                        <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {formatPhoneBR(customer.phone)}
                        </div>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <div
                        className="truncate text-slate-800 dark:text-slate-200"
                        title={debt.description}
                      >
                        {debt.description}
                      </div>
                      {debt.paidAmount > 0 && debt.status === 'open' && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Já pago:{' '}
                          <span className="font-mono tabular-nums">
                            {formatCurrency(debt.paidAmount)}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDateBR(debt.dueDate)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      {formatCurrency(debt.originalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(sit.remaining)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          sit.situation === 'overdue'
                            ? 'text-red-700 dark:text-red-400'
                            : sit.situation === 'due_today'
                              ? 'text-amber-700 dark:text-amber-400'
                              : sit.situation === 'paid'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {sit.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {debt.lastReminderAt ? (
                        <span className="font-mono">{formatDateTimeBR(debt.lastReminderAt)}</span>
                      ) : (
                        'Nunca enviado'
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {debt.status === 'open' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenReminder(debt)}
                              title="Enviar cobrança no WhatsApp"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                            >
                              <Send className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                              WhatsApp
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenPayment(debt)}
                              className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
                            >
                              Receber
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditDebt(debt)}
                          title="Editar conta"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          aria-label="Editar conta"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDebt(debt)}
                          title="Excluir conta"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          aria-label="Excluir conta"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
    </div>
  );
}
