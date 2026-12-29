import {
  FileText,
  History,
  LayoutDashboard,
  MessageSquare,
  Users,
  X,
} from 'lucide-react';
import { useRef } from 'react';
import { formatDateBR } from '../utils/format';
import { CompanyLogo } from './CompanyLogo';

export type NavTab = 'overview' | 'debts' | 'customers' | 'automation' | 'logs';

export const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'debts', label: 'Contas a Receber', icon: FileText },
  { id: 'customers', label: 'Clientes Devedores', icon: Users },
  { id: 'automation', label: 'Régua WhatsApp', icon: MessageSquare },
  { id: 'logs', label: 'Histórico de Envios', icon: History },
];

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  storeName?: string;
  serverDate?: string;
}

interface SidebarNavListProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

function SidebarNavList({ activeTab, onSelect }: SidebarNavListProps) {
  return (
    <nav className="flex-1 space-y-1 p-3">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
              active
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${
                active
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  storeName,
  serverDate,
}: SidebarProps) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5 dark:border-slate-800">
          <CompanyLogo size="md" storeName={storeName} />
          <span className="truncate font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Fiado em Dia
          </span>
        </div>

        <SidebarNavList activeTab={activeTab} onSelect={onSelectTab} />

        {storeName && serverDate && (
          <div className="flex items-center gap-3 border-t border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <CompanyLogo size="sm" storeName={storeName} />
            <div className="min-w-0">
              <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                {storeName}
              </div>
              <div className="mt-0.5">
                Base: <span className="font-mono">{formatDateBR(serverDate)}</span>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              touchStartRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
              };
            }
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start || e.changedTouches.length === 0) return;
            const dx = e.changedTouches[0].clientX - start.x;
            const dy = e.changedTouches[0].clientY - start.y;
            if (dx < -45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
              onCloseMobile();
            }
          }}
        >
          <div
            className="fixed inset-0 bg-slate-900/50 dark:bg-black/60"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] shadow-xl dark:bg-slate-900">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <CompanyLogo size="sm" storeName={storeName} />
                <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Fiado em Dia
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                aria-label="Fechar menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarNavList
              activeTab={activeTab}
              onSelect={(tab) => {
                onSelectTab(tab);
                onCloseMobile();
              }}
            />
          </aside>
        </div>
      )}
    </>
  );
}
