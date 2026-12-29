import { LogOut, Menu, Moon, Plus, Sun } from 'lucide-react';

interface NavbarProps {
  currentTitle: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onNewDebt: () => void;
  userLabel?: string;
  onSignOut: () => void;
}

export function Navbar({
  currentTitle,
  isDark,
  onToggleTheme,
  onOpenMobileMenu,
  onNewDebt,
  userLabel,
  onSignOut,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="truncate text-sm text-slate-500 dark:text-slate-400">
            <span>Crediário</span>
            <span className="mx-2 text-slate-300 dark:text-slate-700">/</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {currentTitle}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo noturno'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden sm:inline">Modo Claro</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-600" />
                <span className="hidden sm:inline">Modo Noturno</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNewDebt}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Cobrança
          </button>

          {userLabel && (
            <span
              title={userLabel}
              className="hidden max-w-[160px] truncate text-xs text-slate-500 dark:text-slate-400 md:inline"
            >
              {userLabel}
            </span>
          )}

          <button
            type="button"
            onClick={onSignOut}
            title="Sair da conta"
            aria-label="Sair da conta"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>
    </header>
  );
}
