import type { Session } from '@supabase/supabase-js';
import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthView } from './components/AuthView';
import { AutomationView } from './components/AutomationView';
import { CustomersView } from './components/CustomersView';
import { DebtsView } from './components/DebtsView';
import { LogsView } from './components/LogsView';
import {
  ConfirmDeleteModal,
  CustomerModal,
  DebtModal,
  PaymentModal,
  SendReminderModal,
} from './components/Modals';
import { Navbar } from './components/Navbar';
import { OverviewView } from './components/OverviewView';
import { NAV_ITEMS, type NavTab, Sidebar } from './components/Sidebar';
import { supabase } from './lib/supabase';
import { api } from './services/api';
import type {
  AppBootstrapData,
  AutomationRunSummary,
  Customer,
  DebtAccount,
  PaymentMethod,
  ReminderRule,
  StoreSettings,
} from './shared/types';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [data, setData] = useState<AppBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const pullRef = useRef<{ startX: number; startY: number; active: boolean }>({
    startX: 0,
    startY: 0,
    active: false,
  });
  const edgeSwipeRef = useRef<{ x: number; y: number; edge: 'left' | 'right' | null }>({
    x: 0,
    y: 0,
    edge: null,
  });

  useEffect(() => {
    const EDGE_ZONE_PX = 64;
    const MIN_SWIPE_PX = 36;

    const handleTouchStart = (e: TouchEvent) => {
      if (mobileMenuOpen || window.innerWidth >= 1024 || e.touches.length !== 1) {
        edgeSwipeRef.current.edge = null;
        return;
      }
      const touch = e.touches[0];
      let edge: 'left' | 'right' | null = null;
      if (touch.clientX <= EDGE_ZONE_PX) {
        edge = 'left';
      } else if (touch.clientX >= window.innerWidth - EDGE_ZONE_PX) {
        edge = 'right';
      }
      edgeSwipeRef.current = { x: touch.clientX, y: touch.clientY, edge };
    };

    const tryOpenFromTouch = (touch: Touch) => {
      const start = edgeSwipeRef.current;
      if (!start.edge || mobileMenuOpen) return;

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;

      if (Math.abs(dy) > 20 && Math.abs(dy) > Math.abs(dx)) {
        edgeSwipeRef.current.edge = null;
        return;
      }

      if (Math.abs(dx) < MIN_SWIPE_PX || Math.abs(dx) <= Math.abs(dy) * 1.1) return;

      if ((start.edge === 'left' && dx > 0) || (start.edge === 'right' && dx < 0)) {
        edgeSwipeRef.current.edge = null;
        setMobileMenuOpen(true);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      tryOpenFromTouch(e.touches[0]);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.changedTouches.length > 0) {
        tryOpenFromTouch(e.changedTouches[0]);
      }
      edgeSwipeRef.current.edge = null;
    };

    const handleTouchCancel = () => {
      edgeSwipeRef.current.edge = null;
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: true });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchcancel', handleTouchCancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    const PULL_THRESHOLD = 64;
    const MAX_PULL = 96;
    let currentPull = 0;

    const resetPull = () => {
      pullRef.current.active = false;
      currentPull = 0;
      setPullDistance(0);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (
        isRefreshing ||
        mobileMenuOpen ||
        window.scrollY > 0 ||
        e.touches.length !== 1
      ) {
        pullRef.current.active = false;
        return;
      }
      const touch = e.touches[0];
      pullRef.current = { startX: touch.clientX, startY: touch.clientY, active: true };
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!pullRef.current.active || isRefreshing || e.touches.length !== 1) return;
      if (window.scrollY > 0) {
        resetPull();
        return;
      }

      const touch = e.touches[0];
      const dy = touch.clientY - pullRef.current.startY;
      const dx = touch.clientX - pullRef.current.startX;

      if (dy <= 0) {
        if (currentPull > 0) {
          currentPull = 0;
          setPullDistance(0);
        }
        return;
      }

      if (currentPull === 0 && (dy < 12 || dy <= Math.abs(dx) * 1.5)) {
        if (Math.abs(dx) > 20 && Math.abs(dx) > dy) {
          pullRef.current.active = false;
        }
        return;
      }

      currentPull = Math.min(MAX_PULL, Math.round(dy * 0.45));
      setPullDistance(currentPull);
    };

    const handleTouchEnd = () => {
      if (!pullRef.current.active) return;
      pullRef.current.active = false;

      if (currentPull >= PULL_THRESHOLD) {
        setIsRefreshing(true);
        setPullDistance(PULL_THRESHOLD);
        window.location.reload();
      } else {
        currentPull = 0;
        setPullDistance(0);
      }
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: true });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchcancel', resetPull, { passive: true });
    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', resetPull);
    };
  }, [isRefreshing, mobileMenuOpen]);

  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false,
  );

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [runningAutomation, setRunningAutomation] = useState(false);
  const [lastRunSummary, setLastRunSummary] = useState<AutomationRunSummary | null>(null);

  // Modal states
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtAccount | null>(null);
  const [defaultDebtCustomerId, setDefaultDebtCustomerId] = useState<string | undefined>(undefined);

  const [paymentDebt, setPaymentDebt] = useState<DebtAccount | null>(null);
  const [reminderDebt, setReminderDebt] = useState<DebtAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { type: 'customer'; item: Customer } | { type: 'debt'; item: DebtAccount } | null
  >(null);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('fiado_theme', next ? 'dark' : 'light');
      return next;
    });
  }, []);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 4000);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const fresh = await api.getBootstrap();
      setData(fresh);
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar os dados.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data: { session: currentSession } }) => {
        if (!active) return;
        setSession(currentSession);
        setAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (!nextSession) {
        setData(null);
        setLoadError('');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    setLoading(true);
    void refreshData();
  }, [session, refreshData]);

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  async function handleSaveCustomer(payload: {
    name: string;
    phone: string;
    document: string;
    notes: string;
    autoRemind: boolean;
  }) {
    if (editingCustomer) {
      await api.updateCustomer(editingCustomer.id, payload);
      showToast('Cadastro do cliente atualizado.');
    } else {
      await api.createCustomer(payload);
      showToast('Cliente cadastrado com sucesso.');
    }
    await refreshData();
  }

  async function handleToggleAutoRemind(customer: Customer) {
    await api.updateCustomer(customer.id, { autoRemind: !customer.autoRemind });
    showToast(
      !customer.autoRemind
        ? `Cobrança automática ativada para ${customer.name}.`
        : `Cobrança automática pausada para ${customer.name}.`,
    );
    await refreshData();
  }

  async function handleCreateDebt(payload: {
    customerId: string;
    description: string;
    amount: number;
    dueDate: string;
    installments: number;
  }) {
    const created = await api.createDebt(payload);
    showToast(
      created.length > 1
        ? `${created.length} parcelas lançadas com sucesso.`
        : 'Conta a receber lançada.',
    );
    await refreshData();
  }

  async function handleUpdateDebt(
    id: string,
    payload: { description: string; dueDate: string; originalAmount: number },
  ) {
    await api.updateDebt(id, payload);
    showToast('Conta atualizada.');
    await refreshData();
  }

  async function handleConfirmPayment(
    debtId: string,
    payload: { amount: number; method: PaymentMethod; paidAt: string; note: string },
  ) {
    const updated = await api.registerPayment(debtId, payload);
    showToast(
      updated.status === 'paid'
        ? 'Conta quitada integralmente.'
        : 'Pagamento parcial registrado.',
    );
    await refreshData();
  }

  async function handleDispatchReminder(payload: {
    debtId: string;
    ruleId?: string;
    customMessage: string;
  }) {
    const log = await api.sendReminder(payload);
    if (log.status === 'sent') {
      showToast(`Lembrete enviado via WhatsApp para ${log.customerName}.`);
    } else if (log.status === 'queued_web') {
      showToast(`Cobrança registrada para ${log.customerName}.`);
    } else {
      showToast(log.errorMessage || 'Falha no envio via API.', 'error');
    }
    await refreshData();
  }

  async function handleRunAutomation() {
    setRunningAutomation(true);
    try {
      const summary = await api.runAutomation();
      setLastRunSummary(summary);
      if (summary.dispatchedCount === 0) {
        showToast('Nenhuma conta elegível para disparo neste momento.');
      } else if (summary.cloudSentCount > 0) {
        showToast(`${summary.cloudSentCount} lembrete(s) enviados automaticamente via WhatsApp.`);
      } else {
        showToast(
          `${summary.queuedWebCount} mensagem(ns) preparada(s) na fila do Histórico para envio.`,
        );
      }
      await refreshData();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao executar régua de cobrança.',
        'error',
      );
    } finally {
      setRunningAutomation(false);
    }
  }

  async function handleSaveSettings(payload: Partial<StoreSettings>) {
    await api.updateSettings(payload);
    showToast('Configurações da loja atualizadas.');
    await refreshData();
  }

  async function handleCreateRule(payload: Omit<ReminderRule, 'id'>) {
    await api.createRule(payload);
    showToast('Nova etapa adicionada à régua.');
    await refreshData();
  }

  async function handleUpdateRule(id: string, payload: Partial<Omit<ReminderRule, 'id'>>) {
    await api.updateRule(id, payload);
    showToast('Etapa da régua atualizada.');
    await refreshData();
  }

  async function handleDeleteRule(id: string) {
    await api.deleteRule(id);
    showToast('Etapa removida.');
    await refreshData();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'customer') {
      await api.deleteCustomer(deleteTarget.item.id);
      showToast('Cliente excluído.');
    } else {
      await api.deleteDebt(deleteTarget.item.id);
      showToast('Conta excluída.');
    }
    await refreshData();
  }

  const currentTabMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const reminderCustomer =
    reminderDebt && data
      ? data.customers.find((c) => c.id === reminderDebt.customerId) ?? null
      : null;

  const paymentCustomerName =
    paymentDebt && data
      ? data.customers.find((c) => c.id === paymentDebt.customerId)?.name ?? 'Cliente'
      : '';

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Verificando sessão...
      </div>
    );
  }

  if (!session) {
    return <AuthView isDark={isDark} onToggleTheme={toggleTheme} />;
  }

  const userLabel =
    (session.user.user_metadata?.full_name as string | undefined) ||
    session.user.email ||
    '';

  return (
    <div className="flex min-h-screen touch-pan-y bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {(pullDistance > 0 || isRefreshing) && (
        <div
          style={{
            transform: `translate(-50%, ${Math.max(8, pullDistance - 24)}px)`,
          }}
          className="pointer-events-none fixed top-[env(safe-area-inset-top)] left-1/2 z-50 flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            style={
              isRefreshing
                ? undefined
                : { transform: `rotate(${Math.min(360, pullDistance * 4)}deg)` }
            }
          />
          <span>
            {isRefreshing
              ? 'Recarregando...'
              : pullDistance >= 64
                ? 'Solte para recarregar'
                : 'Puxe para recarregar'}
          </span>
        </div>
      )}

      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        storeName={data?.settings.storeName}
        serverDate={data?.serverDate}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          currentTitle={currentTabMeta.label}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewDebt={() => {
            setEditingDebt(null);
            setDefaultDebtCustomerId(undefined);
            setDebtModalOpen(true);
          }}
          userLabel={userLabel}
          onSignOut={() => void handleSignOut()}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6 lg:p-8">
          {toast && (
            <div
              className={`mb-5 flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
                toast.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-4 text-xs font-medium underline"
              >
                Fechar
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            </div>
          ) : loadError || !data ? (
            <div className="rounded-xl border border-red-200 bg-white p-8 text-center dark:border-red-900/50 dark:bg-slate-900">
              <p className="text-sm font-medium text-red-700 dark:text-red-400">
                {loadError || 'Não foi possível carregar os dados.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void refreshData();
                }}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  data={data}
                  runningAutomation={runningAutomation}
                  onRunAutomation={handleRunAutomation}
                  onOpenPayment={(debt) => setPaymentDebt(debt)}
                  onOpenReminder={(debt) => setReminderDebt(debt)}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'debts' && (
                <DebtsView
                  debts={data.debts}
                  customers={data.customers}
                  serverDate={data.serverDate}
                  onNewDebt={() => {
                    setEditingDebt(null);
                    setDefaultDebtCustomerId(undefined);
                    setDebtModalOpen(true);
                  }}
                  onEditDebt={(debt) => {
                    setEditingDebt(debt);
                    setDebtModalOpen(true);
                  }}
                  onDeleteDebt={(debt) => setDeleteTarget({ type: 'debt', item: debt })}
                  onOpenPayment={(debt) => setPaymentDebt(debt)}
                  onOpenReminder={(debt) => setReminderDebt(debt)}
                />
              )}

              {activeTab === 'customers' && (
                <CustomersView
                  customers={data.customers}
                  debts={data.debts}
                  reminders={data.reminders}
                  serverDate={data.serverDate}
                  onNewCustomer={() => {
                    setEditingCustomer(null);
                    setCustomerModalOpen(true);
                  }}
                  onEditCustomer={(customer) => {
                    setEditingCustomer(customer);
                    setCustomerModalOpen(true);
                  }}
                  onDeleteCustomer={(customer) =>
                    setDeleteTarget({ type: 'customer', item: customer })
                  }
                  onToggleAutoRemind={handleToggleAutoRemind}
                  onNewDebtForCustomer={(customerId) => {
                    setEditingDebt(null);
                    setDefaultDebtCustomerId(customerId);
                    setDebtModalOpen(true);
                  }}
                  onOpenPayment={(debt) => setPaymentDebt(debt)}
                  onOpenReminder={(debt) => setReminderDebt(debt)}
                />
              )}

              {activeTab === 'automation' && (
                <AutomationView
                  settings={data.settings}
                  rules={data.rules}
                  customers={data.customers}
                  debts={data.debts}
                  serverDate={data.serverDate}
                  whatsappCloudConfigured={data.whatsappCloudConfigured}
                  runningAutomation={runningAutomation}
                  lastRunSummary={lastRunSummary}
                  onSaveSettings={handleSaveSettings}
                  onCreateRule={handleCreateRule}
                  onUpdateRule={handleUpdateRule}
                  onDeleteRule={handleDeleteRule}
                  onRunAutomation={handleRunAutomation}
                />
              )}

              {activeTab === 'logs' && (
                <LogsView
                  reminders={data.reminders}
                  runningAutomation={runningAutomation}
                  onRunAutomation={handleRunAutomation}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {data && (
        <>
          <CustomerModal
            open={customerModalOpen}
            customer={editingCustomer}
            onClose={() => setCustomerModalOpen(false)}
            onSave={handleSaveCustomer}
          />

          <DebtModal
            open={debtModalOpen}
            customers={data.customers}
            defaultCustomerId={defaultDebtCustomerId}
            debt={editingDebt}
            serverDate={data.serverDate}
            onClose={() => setDebtModalOpen(false)}
            onCreate={handleCreateDebt}
            onUpdate={handleUpdateDebt}
          />

          <PaymentModal
            open={Boolean(paymentDebt)}
            debt={paymentDebt}
            customerName={paymentCustomerName}
            serverDate={data.serverDate}
            onClose={() => setPaymentDebt(null)}
            onConfirm={handleConfirmPayment}
          />

          <SendReminderModal
            open={Boolean(reminderDebt)}
            debt={reminderDebt}
            customer={reminderCustomer}
            rules={data.rules}
            settings={data.settings}
            serverDate={data.serverDate}
            whatsappCloudConfigured={data.whatsappCloudConfigured}
            onClose={() => setReminderDebt(null)}
            onDispatch={handleDispatchReminder}
          />

          <ConfirmDeleteModal
            open={Boolean(deleteTarget)}
            title={
              deleteTarget?.type === 'customer'
                ? 'Excluir Cliente'
                : 'Excluir Conta a Receber'
            }
            description={
              deleteTarget?.type === 'customer'
                ? `Tem certeza que deseja excluir ${deleteTarget.item.name}? Clientes com contas em aberto não podem ser removidos.`
                : `Tem certeza que deseja excluir a conta "${deleteTarget?.item.description ?? ''}"?`
            }
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleConfirmDelete}
          />
        </>
      )}
    </div>
  );
}
