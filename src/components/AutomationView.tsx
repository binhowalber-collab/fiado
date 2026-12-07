import React, { useEffect, useMemo, useState } from 'react';
import { Check, Play, Plus, Save, Trash2 } from 'lucide-react';
import type {
  AutomationRunSummary,
  Customer,
  DebtAccount,
  ReminderRule,
  StoreSettings,
} from '../shared/types';
import { renderClientTemplate } from '../utils/format';
import { CompanyLogo } from './CompanyLogo';

interface AutomationViewProps {
  settings: StoreSettings;
  rules: ReminderRule[];
  customers: Customer[];
  debts: DebtAccount[];
  serverDate: string;
  whatsappCloudConfigured: boolean;
  runningAutomation: boolean;
  lastRunSummary: AutomationRunSummary | null;
  onSaveSettings: (payload: Partial<StoreSettings>) => Promise<void>;
  onCreateRule: (payload: Omit<ReminderRule, 'id'>) => Promise<void>;
  onUpdateRule: (id: string, payload: Partial<Omit<ReminderRule, 'id'>>) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onRunAutomation: () => Promise<void>;
}

const VARIABLES_HELP = [
  '{primeiro_nome}',
  '{nome}',
  '{valor}',
  '{vencimento}',
  '{dias_atraso}',
  '{descricao}',
  '{loja}',
  '{pix}',
];

function formatOffsetLabel(offsetDays: number): string {
  if (offsetDays < 0) {
    const abs = Math.abs(offsetDays);
    return abs === 1 ? '1 dia antes do vencimento' : `${abs} dias antes do vencimento`;
  }
  if (offsetDays === 0) return 'No dia do vencimento';
  return offsetDays === 1 ? '1 dia após o vencimento' : `${offsetDays} dias após o vencimento`;
}

export function AutomationView({
  settings,
  rules,
  customers,
  debts,
  serverDate,
  whatsappCloudConfigured,
  runningAutomation,
  lastRunSummary,
  onSaveSettings,
  onCreateRule,
  onUpdateRule,
  onDeleteRule,
  onRunAutomation,
}: AutomationViewProps) {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [pixKey, setPixKey] = useState(settings.pixKey);
  const [autoSendEnabled, setAutoSendEnabled] = useState(settings.autoSendEnabled);
  const [sendHour, setSendHour] = useState(settings.sendHour);
  const [cooldownHours, setCooldownHours] = useState(settings.cooldownHours);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [editingRuleId, setEditingRuleId] = useState<string>(rules[0]?.id ?? '');
  const [ruleName, setRuleName] = useState('');
  const [ruleOffset, setRuleOffset] = useState(0);
  const [ruleEnabled, setRuleEnabled] = useState(true);
  const [ruleTemplate, setRuleTemplate] = useState('');
  const [creatingRule, setCreatingRule] = useState(false);
  const [savingRule, setSavingRule] = useState(false);

  useEffect(() => {
    setStoreName(settings.storeName);
    setPixKey(settings.pixKey);
    setAutoSendEnabled(settings.autoSendEnabled);
    setSendHour(settings.sendHour);
    setCooldownHours(settings.cooldownHours);
  }, [settings]);

  useEffect(() => {
    if (creatingRule) return;
    const current = rules.find((r) => r.id === editingRuleId) ?? rules[0];
    if (current) {
      setEditingRuleId(current.id);
      setRuleName(current.name);
      setRuleOffset(current.offsetDays);
      setRuleEnabled(current.enabled);
      setRuleTemplate(current.template);
    }
  }, [rules, editingRuleId, creatingRule]);

  const sampleCustomer: Customer = customers[0] ?? {
    id: 'sample',
    name: 'Maria Clara Souza',
    phone: '5511999998888',
    autoRemind: true,
    createdAt: '',
  };

  const sampleDebt: DebtAccount =
    debts.find((d) => d.status === 'open') ??
    debts[0] ?? {
      id: 'sample_debt',
      customerId: sampleCustomer.id,
      description: 'Compra na loja — Parcela 1/2',
      originalAmount: 245.5,
      paidAmount: 0,
      dueDate: serverDate,
      createdAt: '',
      status: 'open',
      payments: [],
    };

  const previewText = useMemo(
    () =>
      renderClientTemplate(ruleTemplate, {
        customer: sampleCustomer,
        debt: sampleDebt,
        settings: {
          ...settings,
          storeName,
          pixKey,
        },
        serverDate,
      }),
    [ruleTemplate, sampleCustomer, sampleDebt, settings, storeName, pixKey, serverDate],
  );

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await onSaveSettings({
        storeName,
        pixKey,
        autoSendEnabled,
        sendHour,
        cooldownHours: Number(cooldownHours),
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    } finally {
      setSavingSettings(false);
    }
  }

  function startNewRule() {
    setCreatingRule(true);
    setRuleName('Nova etapa de cobrança');
    setRuleOffset(5);
    setRuleEnabled(true);
    setRuleTemplate(
      'Olá, {primeiro_nome}! Sua conta ({descricao}) de {valor} na {loja} venceu em {vencimento}. Chave PIX: {pix}.',
    );
  }

  async function handleSaveRule(e: React.FormEvent) {
    e.preventDefault();
    setSavingRule(true);
    try {
      if (creatingRule) {
        await onCreateRule({
          name: ruleName,
          offsetDays: Number(ruleOffset),
          enabled: ruleEnabled,
          template: ruleTemplate,
        });
        setCreatingRule(false);
      } else if (editingRuleId) {
        await onUpdateRule(editingRuleId, {
          name: ruleName,
          offsetDays: Number(ruleOffset),
          enabled: ruleEnabled,
          template: ruleTemplate,
        });
      }
    } finally {
      setSavingRule(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top configuration row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <CompanyLogo size="lg" storeName={storeName} />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Configurações da Loja e Agendamento
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Dados inseridos automaticamente nas mensagens e horário da rotina diária
                </p>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
            >
              {settingsSaved ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Salvo
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  {savingSettings ? 'Salvando...' : 'Salvar Dados'}
                </>
              )}
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nome da Loja
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Chave PIX para Pagamento
              </label>
              <input
                type="text"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                placeholder="CNPJ, e-mail ou telefone PIX"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Horário diário de disparo (Brasília)
              </label>
              <input
                type="time"
                value={sendHour}
                onChange={(e) => setSendHour(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Intervalo mínimo entre cobranças (horas)
              </label>
              <input
                type="number"
                min={1}
                max={168}
                value={cooldownHours}
                onChange={(e) => setCooldownHours(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <label className="mt-4 flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={autoSendEnabled}
              onChange={(e) => setAutoSendEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-950"
            />
            <span>Ativar disparo automático diário no horário programado</span>
          </label>
        </form>

        {/* Execution & WhatsApp Channel status */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Canal de Envio WhatsApp
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {whatsappCloudConfigured
                ? 'A integração com a WhatsApp Business Cloud API está configurada nas variáveis do servidor. Os disparos automáticos e manuais são enviados diretamente para o WhatsApp dos clientes.'
                : 'Nenhuma credencial da Meta Cloud API detectada no servidor. Ao executar a régua, o sistema gera e enfileira todas as mensagens personalizadas na aba Histórico para envio em 1 clique pelo WhatsApp Web/Desktop.'}
            </p>

            {lastRunSummary && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Última execução manual
                </div>
                <div className="mt-1">
                  Contas avaliadas: <strong className="font-mono">{lastRunSummary.evaluatedDebts}</strong> ·{' '}
                  Disparos gerados: <strong className="font-mono">{lastRunSummary.dispatchedCount}</strong>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={runningAutomation}
              onClick={onRunAutomation}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {runningAutomation
                ? 'Avaliando contas e disparando...'
                : 'Executar Régua Agora'}
            </button>
          </div>
        </div>
      </div>

      {/* Rules list + template editor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Rule selector column */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Etapas da Régua ({rules.length})
            </h3>
            <button
              type="button"
              onClick={startNewRule}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova Etapa
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {rules.map((rule) => {
              const active = !creatingRule && editingRuleId === rule.id;
              return (
                <div
                  key={rule.id}
                  onClick={() => {
                    setCreatingRule(false);
                    setEditingRuleId(rule.id);
                  }}
                  className={`cursor-pointer px-5 py-3.5 transition-colors ${
                    active
                      ? 'bg-slate-50 dark:bg-slate-800/70'
                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {rule.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatOffsetLabel(rule.offsetDays)} ·{' '}
                        <span
                          className={
                            rule.enabled
                              ? 'font-medium text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }
                        >
                          {rule.enabled ? 'Ativa' : 'Desativada'}
                        </span>
                      </div>
                    </div>
                    {rules.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteRule(rule.id);
                        }}
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        aria-label="Excluir etapa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rule editor & preview */}
        <form
          onSubmit={handleSaveRule}
          className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {creatingRule ? 'Criar Nova Etapa' : 'Editar Modelo de Mensagem'}
            </h3>
            <div className="flex items-center gap-2">
              {creatingRule && (
                <button
                  type="button"
                  onClick={() => setCreatingRule(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={savingRule}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
              >
                <Save className="h-3.5 w-3.5" />
                {savingRule ? 'Salvando...' : creatingRule ? 'Adicionar Etapa' : 'Salvar Etapa'}
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nome da etapa
              </label>
              <input
                type="text"
                required
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Dias vs. vencimento
              </label>
              <input
                type="number"
                min={-60}
                max={365}
                required
                value={ruleOffset}
                onChange={(e) => setRuleOffset(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">
                Negativo = antes · 0 = no dia · Positivo = atraso
              </span>
            </div>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={ruleEnabled}
              onChange={(e) => setRuleEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-950"
            />
            <span>Etapa habilitada na régua automática</span>
          </label>

          <div className="mt-4">
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Texto do lembrete
            </label>
            <textarea
              rows={4}
              required
              value={ruleTemplate}
              onChange={(e) => setRuleTemplate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {VARIABLES_HELP.map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => setRuleTemplate((prev) => `${prev} ${token}`.trim())}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  {token}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pré-visualização no WhatsApp ({sampleCustomer.name})
            </div>
            <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-sm leading-relaxed text-slate-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100">
              {previewText}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
