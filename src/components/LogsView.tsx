import { useMemo, useState } from 'react';
import { ExternalLink, Play, Search } from 'lucide-react';
import type { ReminderLog } from '../shared/types';
import {
  formatDateTimeBR,
  formatPhoneBR,
  getSafeWhatsAppHref,
} from '../utils/format';

interface LogsViewProps {
  reminders: ReminderLog[];
  runningAutomation: boolean;
  onRunAutomation: () => Promise<void>;
}

type LogFilter = 'all' | 'sent' | 'queued_web' | 'failed';

export function LogsView({
  reminders,
  runningAutomation,
  onRunAutomation,
}: LogsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LogFilter>('all');

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reminders.filter((log) => {
      if (filter !== 'all' && log.status !== filter) return false;
      if (!query) return true;
      return (
        log.customerName.toLowerCase().includes(query) ||
        log.ruleName.toLowerCase().includes(query) ||
        log.message.toLowerCase().includes(query)
      );
    });
  }, [reminders, filter, search]);

  const filterTabs: Array<{ id: LogFilter; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'sent', label: 'Enviados API' },
    { id: 'queued_web', label: 'WhatsApp Web' },
    { id: 'failed', label: 'Falhas' },
  ];

  return (
    <div className="space-y-4">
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
              placeholder="Buscar cliente ou mensagem..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <button
            type="button"
            disabled={runningAutomation}
            onClick={onRunAutomation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {runningAutomation ? 'Gerando...' : 'Gerar Cobranças do Dia (WhatsApp Web)'}
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Nenhum disparo registrado ainda
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Clique em &ldquo;Gerar Cobranças do Dia (WhatsApp Web)&rdquo; ou envie um lembrete diretamente por uma conta a receber.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((log) => {
              const statusLabel =
                log.status === 'sent'
                  ? 'Enviado via API'
                  : log.status === 'queued_web'
                    ? 'Pronto para WhatsApp Web'
                    : 'Falha no envio';
              const statusClass =
                log.status === 'sent'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : log.status === 'queued_web'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-red-700 dark:text-red-400';

              return (
                <div
                  key={log.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {log.customerName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatPhoneBR(log.phone)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{log.ruleName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${statusClass}`}>{statusLabel}</span>
                    </div>

                    <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                      {log.message}
                    </p>

                    {log.errorMessage && (
                      <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">
                        Motivo: {log.errorMessage}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTimeBR(log.createdAt)}
                    </span>

                    <a
                      href={getSafeWhatsAppHref(log.phone, log.message)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                      Abrir no WhatsApp
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
