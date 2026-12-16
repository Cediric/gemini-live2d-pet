import React, { useEffect, useMemo, useState } from 'react';
import { Layers, Monitor, PanelRightClose, PanelRightOpen, Sparkles } from 'lucide-react';
import { getBrowserFallbackBridge, isElectronRuntime } from './companion/bridge';
import type { AppCategory } from './companion/types';
import { CompanionConsole, type ConsoleTab } from './components/CompanionConsole';
import { PetStage } from './components/PetStage';

type AppViewMode = 'pet' | 'console' | 'studio' | 'preview';

const SIMULATED_APPS: readonly {
  id: string;
  label: string;
  appName: string;
  windowTitle: string;
  category: AppCategory;
}[] = [
  {
    id: 'vscode',
    label: 'VS Code',
    appName: 'VS Code',
    windowTitle: 'gemini-live2d-pet · PetStage.tsx',
    category: 'coding',
  },
  {
    id: 'chrome',
    label: 'Chrome 资料',
    appName: 'Google Chrome',
    windowTitle: 'Gemini 4 Hydrogen API Docs',
    category: 'browser',
  },
  {
    id: 'video',
    label: 'Bilibili 追番',
    appName: 'Bilibili',
    windowTitle: '星光动画 · 番剧连播',
    category: 'video',
  },
  {
    id: 'music',
    label: '网易云音乐',
    appName: '网易云音乐',
    windowTitle: 'Starlight Nocturne · Lo-Fi OST',
    category: 'video',
  },
  {
    id: 'privacy',
    label: '1Password (隐私)',
    appName: '1Password',
    windowTitle: 'Vault · Personal Passwords',
    category: 'system',
  },
];

function parseQueryParams(): { mode: AppViewMode; tab: ConsoleTab } {
  const params = new URLSearchParams(window.location.search);
  const rawMode = (params.get('mode') || '').toLowerCase();
  const rawTab = (params.get('tab') || 'chat').toLowerCase();
  const tab: ConsoleTab = (['chat', 'memory', 'vision', 'settings'] as const).includes(
    rawTab as ConsoleTab
  )
    ? (rawTab as ConsoleTab)
    : 'chat';

  if (rawMode === 'pet' || rawMode === 'console' || rawMode === 'studio') {
    return { mode: rawMode, tab };
  }
  return { mode: 'preview', tab };
}

export const App: React.FC = () => {
  const { mode, tab: initialTab } = useMemo(() => parseQueryParams(), []);
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>(initialTab);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(mode === 'studio');
  const [simAppId, setSimAppId] = useState('vscode');

  // Toggle transparent pet mode classes on html/body cleanly
  useEffect(() => {
    const isTransparent = mode === 'pet';
    document.documentElement.classList.toggle('pet-transparent-mode', isTransparent);
    document.body.classList.toggle('pet-transparent-mode', isTransparent);
    return () => {
      document.documentElement.classList.remove('pet-transparent-mode');
      document.body.classList.remove('pet-transparent-mode');
    };
  }, [mode]);

  // Pure Transparent Electron Desktop Pet Window
  if (mode === 'pet') {
    return (
      <div className="w-screen h-screen bg-transparent overflow-hidden">
        <PetStage mode="pet" />
      </div>
    );
  }

  // Pure Electron Companion Console Window
  if (mode === 'console') {
    return (
      <div className="w-screen h-screen overflow-hidden">
        <CompanionConsole initialTab={initialTab} standalone />
      </div>
    );
  }

  const handleSwitchSimApp = (id: string) => {
    setSimAppId(id);
    const found = SIMULATED_APPS.find((a) => a.id === id);
    if (found) {
      getBrowserFallbackBridge()?.setSimulatedApp(found.appName, found.windowTitle, found.category);
    }
  };

  // Interactive Browser Live Desktop Preview (or ?mode=studio)
  return (
    <div className="w-screen h-screen flex flex-col lg:flex-row overflow-hidden bg-[#090b18] text-indigo-50">
      {/* Left / Main Atmospheric Cosmic Desktop Stage */}
      <div className="relative flex-1 min-w-0 min-h-0 cosmic-desktop-stage overflow-hidden flex flex-col">
        <div className="absolute inset-0 cosmic-grid-overlay pointer-events-none" />

        {/* Non-overlapping Top Preview Toolbar */}
        <div className="relative z-30 shrink-0 px-3 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2">
          <div className="starlight-glass rounded-full px-3 py-1.5 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-purple-300 animate-star-pulse" />
            <span className="text-xs font-semibold gemini-gradient-text">
              Gemini娘 · Live2D Desktop Pet
            </span>
            <span className="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-300/25">
              Live2D WebGL2
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isElectronRuntime() && (
              <div className="hidden md:flex items-center gap-1 starlight-glass rounded-full px-2 py-1 text-[10.5px]">
                <Monitor className="w-3 h-3 text-sky-300 ml-1" />
                <span className="text-indigo-300/80 mr-0.5">模拟前台:</span>
                {SIMULATED_APPS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => handleSwitchSimApp(a.id)}
                    className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
                      simAppId === a.id
                        ? 'bg-indigo-500/40 text-white border border-indigo-300/40'
                        : 'text-indigo-300/75 hover:text-white hover:bg-indigo-400/15'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              className={`starlight-glass rounded-full px-3 py-1.5 text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer ${
                inspectorOpen
                  ? 'border-purple-400/60 text-white shadow-[0_0_16px_rgba(183,148,246,0.3)]'
                  : 'text-indigo-200 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-purple-300" />
              <span>Live2D 检视</span>
            </button>

            {mode !== 'studio' && (
              <button
                type="button"
                onClick={() => setConsoleOpen((v) => !v)}
                className="starlight-glass rounded-full px-2.5 py-1.5 text-[11px] font-medium flex items-center gap-1 text-indigo-200 hover:text-white transition cursor-pointer"
                title={consoleOpen ? '收起伴侣控制台' : '展开伴侣控制台'}
              >
                {consoleOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{consoleOpen ? '收起面板' : '控制台'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Interactive Pet Stage */}
        <div className="relative flex-1 min-h-0 w-full">
          <PetStage
            mode="preview"
            inspectorOpenExternal={inspectorOpen}
            onInspectorOpenChange={setInspectorOpen}
            onOpenConsoleTab={(t) => {
              if (['chat', 'memory', 'vision', 'settings'].includes(t)) {
                setConsoleTab(t as ConsoleTab);
              }
              setConsoleOpen(true);
            }}
          />
        </div>

        {/* Non-overlapping Bottom Interaction Guide */}
        <div className="hidden sm:flex relative z-10 shrink-0 px-3 pb-2 pt-0.5 justify-center pointer-events-none">
          <div className="px-2.5 py-1 rounded-full bg-indigo-950/55 border border-indigo-200/12 text-[10px] text-indigo-300/75 backdrop-blur-md">
            摸头互动 · 快速晃鼠标逗她 · 拖入图片/代码文件给Gemini娘 · 悬停换装与16动作 · 右键菜单
          </div>
        </div>
      </div>

      {/* Right Docked Companion Console */}
      {mode !== 'studio' && consoleOpen && (
        <aside className="w-full lg:w-[430px] xl:w-[460px] h-[48vh] lg:h-full border-t lg:border-t-0 lg:border-l border-indigo-200/15 shrink-0 overflow-hidden shadow-2xl shadow-black/60">
          <CompanionConsole
            initialTab={consoleTab}
            activeTabExternal={consoleTab}
            onTabChange={setConsoleTab}
            standalone={false}
          />
        </aside>
      )}
    </div>
  );
};

export default App;
