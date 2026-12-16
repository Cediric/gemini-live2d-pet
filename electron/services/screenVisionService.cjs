'use strict';

const path = require('node:path');

const POLL_INTERVAL_MS = 1500;
const VISIBLE_WINDOWS_EVERY_N_POLLS = 3;
const AFK_THRESHOLD_SEC = 300;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const MONITOR_DEFAULTTONEAREST = 2;
const DWMWA_EXTENDED_FRAME_BOUNDS = 9;
const DWMWA_CLOAKED = 14;
const GWL_STYLE = -16;
const GWL_EXSTYLE = -20;
const WS_CAPTION = 0x00c00000;
const WS_EX_TOOLWINDOW = 0x00000080;
const MAX_VISIBLE_WINDOWS = 12;
const MIN_VISIBLE_WINDOW_WIDTH = 180;
const MIN_VISIBLE_WINDOW_HEIGHT = 120;

let cachedEnumWindowsProc = null;
function getEnumWindowsProc(koffi) {
  if (!cachedEnumWindowsProc) {
    cachedEnumWindowsProc = koffi.proto(
      'int __stdcall GeminiEnumWindowsProc(void* hWnd, intptr lParam)'
    );
  }
  return cachedEnumWindowsProc;
}

const DESKTOP_SHELL_CLASSES = new Set([
  'progman',
  'workerw',
  'shell_traywnd',
  'shell_secondarytraywnd',
  'notifyiconoverflowwindow',
  'tasklistthumbnailwnd',
  'multitaskingviewframe',
  'windows.ui.core.corewindow',
]);

const DEDICATED_MUSIC_PATTERNS = [
  'cloudmusic',
  'netease',
  '网易云音乐',
  'music.163',
  'qqmusic',
  'qq音乐',
  'y.qq.com',
  'spotify',
  'apple music',
  'applemusic',
  'music.apple',
  'itunes',
  'foobar2000',
  'foobar',
  'kugou',
  '酷狗',
  'kuwo',
  '酷我',
  'yesplaymusic',
  'lx-music',
  '洛雪音乐',
  'musicbee',
  'aimp',
  'winamp',
  'tidal',
  'deezer',
  'youtube music',
  'soundcloud',
];

const AUDIO_EXT_RE = /\.(mp3|flac|wav|aac|ogg|m4a|ape|opus|wma)(?:$|[^a-z0-9])/i;
const MUSIC_KEYWORD_EN_RE =
  /(?:^|[^a-z0-9])(mv|bgm|ost|lofi|lo-fi|vocaloid|official\s*(?:music\s*)?video|official\s*audio|lyrics?|piano|guitar|remix|acoustic|album|playlist|soundtrack|live\s*ver|amv|music)(?:$|[^a-z0-9])/i;
const MUSIC_KEYWORD_ZH_RE =
  /(音乐|歌曲|翻唱|纯音乐|演唱会|歌单|钢琴|吉他|单曲循环|完整版|主题曲|片尾曲|片头曲|初音|电台|听歌|轻音乐|助眠|原声带|【歌|《[^》]{1,28}》)/;
const GENERIC_MUSIC_TITLES = new Set([
  'spotify',
  'spotify free',
  'spotify premium',
  '网易云音乐',
  'cloudmusic',
  'qq音乐',
  'qqmusic',
  'apple music',
  'itunes',
  'foobar2000',
  'potplayer',
  'potplayer64',
  '酷狗音乐',
  '酷我音乐',
  '洛雪音乐',
]);

const CATEGORY_RULES = [
  {
    category: 'coding',
    patterns: [
      'code',
      'vscode',
      'visual studio',
      'antigravity',
      'cursor',
      'windsurf',
      'idea64',
      'intellij',
      'pycharm',
      'webstorm',
      'clion',
      'goland',
      'rider',
      'devenv',
      'windowsterminal',
      'powershell',
      'pwsh',
      'cmd.exe',
      'alacritty',
      'wezterm',
      'github',
      'gitlab',
      'stackoverflow',
      'jupyter',
      'colab',
      'leetcode',
      'neovim',
      'sublime_text',
      'zed',
      'android studio',
      'docker desktop',
      'postman',
    ],
  },
  {
    category: 'video',
    patterns: [
      'bilibili',
      '哔哩哔哩',
      'youtube',
      'netflix',
      'twitch',
      'douyu',
      '斗鱼',
      'huya',
      '虎牙',
      'potplayer',
      'vlc',
      'mpv',
      'iqiyi',
      '爱奇艺',
      'youku',
      '腾讯视频',
      '抖音',
      'tiktok',
      'acfun',
    ],
  },
  {
    category: 'gaming',
    patterns: [
      'steam',
      'genshin',
      'yuanshen',
      '原神',
      'starrail',
      '崩坏',
      'zenless',
      '绝区零',
      'valorant',
      'league of legends',
      'leagueclient',
      'minecraft',
      'apex',
      'cs2',
      'csgo',
      'wegame',
      'epicgames',
      'wuthering',
      '鸣潮',
      'eldenring',
      'cyberpunk',
      'dota2',
      'overwatch',
      'osu!',
    ],
  },
  {
    category: 'chat',
    patterns: [
      'wechat',
      'weixin',
      '微信',
      'qq.exe',
      'qqnt',
      'tim.exe',
      'discord',
      'telegram',
      'slack',
      'feishu',
      '飞书',
      'lark',
      'dingtalk',
      '钉钉',
      'teams',
      'whatsapp',
      'line',
    ],
  },
  {
    category: 'writing',
    patterns: [
      'winword',
      'microsoft word',
      'notion',
      'obsidian',
      'typora',
      'wps',
      'docs.google',
      'overleaf',
      'texstudio',
      'logseq',
      'onenote',
      'ulysses',
      'scrivener',
      '语雀',
      'yuque',
      '腾讯文档',
      '飞书文档',
      'notepad++',
    ],
  },
  {
    category: 'design',
    patterns: [
      'photoshop',
      'figma',
      'blender',
      'aseprite',
      'clip studio',
      'clipstudiopaint',
      'live2d',
      'cubism',
      'illustrator',
      'afterfx',
      'premiere',
      'davinci',
      'resolve',
      'canva',
      'krita',
      'sai2',
      'cinema 4d',
      'zbrush',
      'spine',
    ],
  },
  {
    category: 'browser',
    patterns: [
      'chrome',
      'msedge',
      'microsoft edge',
      'firefox',
      'arc',
      'brave',
      'opera',
      'vivaldi',
      'safari',
      '360se',
      'quark',
    ],
  },
];

function getElectronModule() {
  try {
    return require('electron');
  } catch {
    return null;
  }
}

function toDipBounds(rawBounds, electron) {
  if (!rawBounds || rawBounds.width <= 0 || rawBounds.height <= 0) return null;
  try {
    if (electron && electron.screen && typeof electron.screen.screenToDipRect === 'function') {
      const dip = electron.screen.screenToDipRect(null, {
        x: Math.round(rawBounds.x),
        y: Math.round(rawBounds.y),
        width: Math.round(rawBounds.width),
        height: Math.round(rawBounds.height),
      });
      if (
        dip &&
        Number.isFinite(dip.x) &&
        Number.isFinite(dip.y) &&
        dip.width > 0 &&
        dip.height > 0
      ) {
        return {
          x: Math.round(dip.x),
          y: Math.round(dip.y),
          width: Math.round(dip.width),
          height: Math.round(dip.height),
        };
      }
    }
    if (electron && electron.screen && typeof electron.screen.screenToDipPoint === 'function') {
      const tl = electron.screen.screenToDipPoint({
        x: Math.round(rawBounds.x),
        y: Math.round(rawBounds.y),
      });
      const br = electron.screen.screenToDipPoint({
        x: Math.round(rawBounds.x + rawBounds.width),
        y: Math.round(rawBounds.y + rawBounds.height),
      });
      if (
        tl &&
        br &&
        Number.isFinite(tl.x) &&
        Number.isFinite(tl.y) &&
        Number.isFinite(br.x) &&
        Number.isFinite(br.y) &&
        br.x > tl.x &&
        br.y > tl.y
      ) {
        return {
          x: Math.round(tl.x),
          y: Math.round(tl.y),
          width: Math.round(br.x - tl.x),
          height: Math.round(br.y - tl.y),
        };
      }
    }
  } catch {
    // Fallback to raw pixel rect outside Electron or if DPI API unavailable
  }
  return {
    x: Math.round(rawBounds.x),
    y: Math.round(rawBounds.y),
    width: Math.round(rawBounds.width),
    height: Math.round(rawBounds.height),
  };
}

function createWin32WindowDetector() {
  if (process.platform !== 'win32') return null;
  let koffi;
  try {
    koffi = require('koffi');
  } catch {
    return null;
  }
  if (!koffi || typeof koffi.load !== 'function') return null;

  try {
    const user32 = koffi.load('user32.dll');
    const kernel32 = koffi.load('kernel32.dll');
    let DwmGetWindowAttribute = null;
    let DwmGetWindowAttributeU32 = null;
    try {
      const dwmapi = koffi.load('dwmapi.dll');
      DwmGetWindowAttribute = dwmapi.func(
        'long __stdcall DwmGetWindowAttribute(void* hWnd, uint32 dwAttribute, _Out_ int32* pvAttribute, uint32 cbAttribute)'
      );
      DwmGetWindowAttributeU32 = dwmapi.func(
        'long __stdcall DwmGetWindowAttribute(void* hWnd, uint32 dwAttribute, _Out_ uint32* pvAttribute, uint32 cbAttribute)'
      );
    } catch {
      DwmGetWindowAttribute = null;
      DwmGetWindowAttributeU32 = null;
    }

    const EnumWindowsProc = getEnumWindowsProc(koffi);
    const EnumWindows = user32.func(
      'int __stdcall EnumWindows(GeminiEnumWindowsProc* lpEnumFunc, intptr lParam)'
    );
    const GetForegroundWindow = user32.func('void* __stdcall GetForegroundWindow()');
    const GetWindowTextW = user32.func(
      'int __stdcall GetWindowTextW(void* hWnd, _Out_ uint16* lpString, int nMaxCount)'
    );
    const GetClassNameW = user32.func(
      'int __stdcall GetClassNameW(void* hWnd, _Out_ uint16* lpClassName, int nMaxCount)'
    );
    const GetWindowThreadProcessId = user32.func(
      'uint32 __stdcall GetWindowThreadProcessId(void* hWnd, _Out_ uint32* lpdwProcessId)'
    );
    const GetWindowRect = user32.func(
      'int __stdcall GetWindowRect(void* hWnd, _Out_ int32* lpRect)'
    );
    const IsZoomed = user32.func('int __stdcall IsZoomed(void* hWnd)');
    const IsIconic = user32.func('int __stdcall IsIconic(void* hWnd)');
    const IsWindow = user32.func('int __stdcall IsWindow(void* hWnd)');
    const IsWindowVisible = user32.func('int __stdcall IsWindowVisible(void* hWnd)');
    const GetWindowLongW = user32.func('int __stdcall GetWindowLongW(void* hWnd, int nIndex)');
    const MonitorFromWindow = user32.func(
      'void* __stdcall MonitorFromWindow(void* hWnd, uint32 dwFlags)'
    );
    const GetMonitorInfoW = user32.func(
      'int __stdcall GetMonitorInfoW(void* hMonitor, _Inout_ int32* lpmi)'
    );
    const OpenProcess = kernel32.func(
      'void* __stdcall OpenProcess(uint32 dwDesiredAccess, int bInheritHandle, uint32 dwProcessId)'
    );
    const QueryFullProcessImageNameW = kernel32.func(
      'int __stdcall QueryFullProcessImageNameW(void* hProcess, uint32 dwFlags, _Out_ uint16* lpExeName, _Inout_ uint32* lpdwSize)'
    );
    const CloseHandle = kernel32.func('int __stdcall CloseHandle(void* hObject)');

    const titleBuf = new Uint16Array(512);
    const classBuf = new Uint16Array(128);
    const pathBuf = new Uint16Array(1024);
    const rectBuf = new Int32Array(4);
    const dwmRectBuf = new Int32Array(4);
    const cloakOut = [0];
    const monInfoBuf = new Int32Array(10);
    const pidOut = [0];
    const sizeOut = [1024];

    // Keep recent HWNDs mapped by opaque string id so perched window tracking can probe at 10Hz
    const hwndById = new Map();

    function registerHwnd(hwnd) {
      if (!hwnd) return null;
      let id = null;
      try {
        const addr = typeof koffi.address === 'function' ? koffi.address(hwnd) : 0n;
        if (!addr) return null;
        id = `0x${addr.toString(16)}`;
      } catch {
        return null;
      }
      hwndById.set(id, hwnd);
      if (hwndById.size > 28) {
        const oldestKey = hwndById.keys().next().value;
        if (oldestKey && oldestKey !== id) {
          hwndById.delete(oldestKey);
        }
      }
      return id;
    }

    function readProcessAppName(pid) {
      if (!pid || pid <= 0) return '';
      const hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
      if (!hProc) return '';
      try {
        sizeOut[0] = pathBuf.length;
        const ok = QueryFullProcessImageNameW(hProc, 0, pathBuf, sizeOut);
        if (ok && sizeOut[0] > 0) {
          const fullPath = Buffer.from(pathBuf.buffer, pathBuf.byteOffset, sizeOut[0] * 2)
            .toString('utf16le')
            .replace(/\0+$/g, '')
            .trim();
          return path.basename(fullPath).replace(/\.exe$/i, '');
        }
      } finally {
        CloseHandle(hProc);
      }
      return '';
    }

    function isWindowCloaked(hwnd) {
      if (!DwmGetWindowAttributeU32) return false;
      try {
        cloakOut[0] = 0;
        const hr = DwmGetWindowAttributeU32(hwnd, DWMWA_CLOAKED, cloakOut, 4);
        return hr === 0 && cloakOut[0] !== 0;
      } catch {
        return false;
      }
    }

    function readWindowClassName(hwnd) {
      try {
        const len = GetClassNameW(hwnd, classBuf, classBuf.length);
        if (len <= 0) return '';
        return Buffer.from(classBuf.buffer, classBuf.byteOffset, len * 2)
          .toString('utf16le')
          .replace(/\0+$/g, '')
          .trim();
      } catch {
        return '';
      }
    }

    function readWindowGeometry(hwnd) {
      if (!hwnd) {
        return {
          alive: false,
          visible: false,
          isCloaked: false,
          isMinimized: false,
          isMaximized: false,
          isFullscreen: false,
          isDesktopShell: false,
          windowBounds: null,
        };
      }

      const alive = Boolean(IsWindow(hwnd));
      if (!alive) {
        return {
          alive: false,
          visible: false,
          isCloaked: false,
          isMinimized: false,
          isMaximized: false,
          isFullscreen: false,
          isDesktopShell: false,
          windowBounds: null,
        };
      }

      const visible = Boolean(IsWindowVisible(hwnd));
      const isMinimized = Boolean(IsIconic(hwnd));
      const isMaximized = Boolean(IsZoomed(hwnd));
      const isCloaked = visible && !isMinimized ? isWindowCloaked(hwnd) : false;
      const className = readWindowClassName(hwnd).toLowerCase();
      const isDesktopShell = DESKTOP_SHELL_CLASSES.has(className);

      if (!visible || isCloaked || isMinimized || isDesktopShell) {
        return {
          alive: true,
          visible: visible && !isCloaked,
          isCloaked,
          isMinimized,
          isMaximized,
          isFullscreen: false,
          isDesktopShell,
          windowBounds: null,
        };
      }

      let left = 0;
      let top = 0;
      let right = 0;
      let bottom = 0;
      let hasRect = false;

      // Prefer DWM extended frame bounds so invisible Win10/11 shadow margins do not offset perching
      if (DwmGetWindowAttribute) {
        try {
          dwmRectBuf.fill(0);
          const hr = DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, dwmRectBuf, 16);
          if (hr === 0 && dwmRectBuf[2] > dwmRectBuf[0] && dwmRectBuf[3] > dwmRectBuf[1]) {
            left = dwmRectBuf[0];
            top = dwmRectBuf[1];
            right = dwmRectBuf[2];
            bottom = dwmRectBuf[3];
            hasRect = true;
          }
        } catch {
          hasRect = false;
        }
      }

      if (!hasRect) {
        rectBuf.fill(0);
        if (GetWindowRect(hwnd, rectBuf) && rectBuf[2] > rectBuf[0] && rectBuf[3] > rectBuf[1]) {
          left = rectBuf[0];
          top = rectBuf[1];
          right = rectBuf[2];
          bottom = rectBuf[3];
          hasRect = true;
        }
      }

      if (!hasRect) {
        return {
          alive: true,
          visible,
          isCloaked: false,
          isMinimized,
          isMaximized,
          isFullscreen: false,
          isDesktopShell: false,
          windowBounds: null,
        };
      }

      const rawBounds = {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      };

      let isFullscreen = false;
      try {
        const hMon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        if (hMon) {
          monInfoBuf.fill(0);
          monInfoBuf[0] = 40; // sizeof(MONITORINFO)
          if (GetMonitorInfoW(hMon, monInfoBuf)) {
            const monLeft = monInfoBuf[1];
            const monTop = monInfoBuf[2];
            const monRight = monInfoBuf[3];
            const monBottom = monInfoBuf[4];
            const workLeft = monInfoBuf[5];
            const workTop = monInfoBuf[6];
            const workRight = monInfoBuf[7];
            const workBottom = monInfoBuf[8];

            const coversMonitorStrictly =
              left <= monLeft + 1 &&
              top <= monTop + 1 &&
              right >= monRight - 1 &&
              bottom >= monBottom - 1 &&
              right - left >= monRight - monLeft - 2 &&
              bottom - top >= monBottom - monTop - 2;

            if (coversMonitorStrictly) {
              const style = GetWindowLongW(hwnd, GWL_STYLE) >>> 0;
              const hasCaption = (style & WS_CAPTION) === WS_CAPTION;
              const hasTaskbarInset =
                monRight - monLeft - (workRight - workLeft) > 8 ||
                monBottom - monTop - (workBottom - workTop) > 8;
              // Require TRUE exclusive/borderless fullscreen covering 100% of full monitor bounds
              // (never false-trigger on normal titled maximized apps or Explorer!)
              if (hasTaskbarInset) {
                isFullscreen = !hasCaption || !isMaximized;
              } else {
                isFullscreen = !isMaximized && !hasCaption;
              }
            }
          }
        }
      } catch {
        isFullscreen = false;
      }

      const dipBounds = toDipBounds(rawBounds, getElectronModule());

      return {
        alive: true,
        visible,
        isCloaked: false,
        isMinimized,
        isMaximized,
        isFullscreen,
        isDesktopShell: false,
        windowBounds: dipBounds,
      };
    }

    function getForegroundWindowInfo() {
      try {
        const hwnd = GetForegroundWindow();
        if (!hwnd) return null;

        const windowId = registerHwnd(hwnd);
        const titleLen = GetWindowTextW(hwnd, titleBuf, titleBuf.length);
        const windowTitle =
          titleLen > 0
            ? Buffer.from(titleBuf.buffer, titleBuf.byteOffset, titleLen * 2)
                .toString('utf16le')
                .replace(/\0+$/g, '')
                .trim()
            : '';

        pidOut[0] = 0;
        GetWindowThreadProcessId(hwnd, pidOut);
        const pid = pidOut[0] >>> 0;

        const appName = readProcessAppName(pid);

        const geom = readWindowGeometry(hwnd);
        const isExplorerShell =
          geom.isDesktopShell || appName.toLowerCase() === 'explorer';

        return {
          appName: geom.isDesktopShell ? 'Desktop' : appName || 'Desktop',
          windowTitle: geom.isDesktopShell ? '' : windowTitle,
          pid,
          windowId: geom.isDesktopShell ? null : windowId,
          windowBounds: geom.windowBounds,
          isFullscreen: isExplorerShell ? false : geom.isFullscreen,
          isMaximized: geom.isMaximized,
          isMinimized: geom.isMinimized,
        };
      } catch {
        return null;
      }
    }

    function probeWindowById(windowId) {
      if (!windowId || typeof windowId !== 'string') return null;
      const hwnd = hwndById.get(windowId);
      if (!hwnd) return null;
      try {
        const geom = readWindowGeometry(hwnd);
        if (!geom.alive) {
          hwndById.delete(windowId);
        }
        return {
          windowId,
          alive: geom.alive,
          visible: geom.visible,
          isMinimized: geom.isMinimized,
          isMaximized: geom.isMaximized,
          isFullscreen: geom.isFullscreen,
          windowBounds: geom.windowBounds,
        };
      } catch {
        return null;
      }
    }

    function enumVisibleWindows(blacklist = []) {
      const results = [];
      let cb = null;
      try {
        cb = koffi.register((hwnd) => {
          if (results.length >= MAX_VISIBLE_WINDOWS) return 0;
          if (!hwnd) return 1;
          try {
            if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) return 1;
            if (isWindowCloaked(hwnd)) return 1;

            const exStyle = GetWindowLongW(hwnd, GWL_EXSTYLE) >>> 0;
            if ((exStyle & WS_EX_TOOLWINDOW) !== 0) return 1;

            pidOut[0] = 0;
            GetWindowThreadProcessId(hwnd, pidOut);
            const pid = pidOut[0] >>> 0;
            if (pid === process.pid) return 1;

            const titleLen = GetWindowTextW(hwnd, titleBuf, titleBuf.length);
            if (titleLen <= 0) return 1;
            const title = Buffer.from(titleBuf.buffer, titleBuf.byteOffset, titleLen * 2)
              .toString('utf16le')
              .replace(/\0+$/g, '')
              .trim();
            if (!title) return 1;

            const geom = readWindowGeometry(hwnd);
            if (
              geom.isDesktopShell ||
              !geom.windowBounds ||
              geom.windowBounds.width <= MIN_VISIBLE_WINDOW_WIDTH ||
              geom.windowBounds.height <= MIN_VISIBLE_WINDOW_HEIGHT
            ) {
              return 1;
            }

            const appName = readProcessAppName(pid) || 'Window';
            if (checkPrivateApp(appName, title, blacklist)) {
              return 1;
            }

            const windowId = registerHwnd(hwnd);
            if (!windowId) return 1;

            results.push({
              windowId,
              appName,
              title: title.slice(0, 120),
              bounds: geom.windowBounds,
              isMaximized: Boolean(geom.isMaximized),
              isFullscreen: Boolean(geom.isFullscreen),
            });
          } catch {
            // Skip unreadable window cleanly
          }
          return results.length >= MAX_VISIBLE_WINDOWS ? 0 : 1;
        }, koffi.pointer(EnumWindowsProc));

        EnumWindows(cb, 0);
      } catch {
        // Ignore EnumWindows errors on restricted desktops
      } finally {
        if (cb) {
          try {
            koffi.unregister(cb);
          } catch {
            // ignore unregister error
          }
        }
      }
      return results;
    }

    return {
      getForegroundWindowInfo,
      probeWindowById,
      enumVisibleWindows,
    };
  } catch {
    return null;
  }
}

function cleanMediaHint(windowTitle) {
  if (typeof windowTitle !== 'string') return '';
  let hint = windowTitle
    .replace(/\s*[-–—|]\s*(Google Chrome|Microsoft Edge|Mozilla Firefox|Arc|Brave|Opera|Vivaldi)\s*$/i, '')
    .replace(/\s*(_哔哩哔哩_bilibili|-\s*哔哩哔哩|-\s*bilibili|-\s*YouTube|-\s*YouTube Music)\s*$/i, '')
    .replace(/\s*[-–—]\s*(网易云音乐|QQ音乐|Spotify(?:\s+(?:Free|Premium))?|Apple Music|foobar2000|PotPlayer(?:\s*64)?|酷狗音乐|酷我音乐|洛雪音乐)\s*$/i, '')
    .replace(/^\[\d+\/\d+\]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!hint) return '';
  if (GENERIC_MUSIC_TITLES.has(hint.toLowerCase())) {
    return '';
  }
  return hint.slice(0, 80);
}

function detectMusicContext(appName, windowTitle) {
  const appLower = String(appName || '').toLowerCase();
  const titleStr = String(windowTitle || '').trim();
  const titleLower = titleStr.toLowerCase();
  const haystack = `${appLower} ${titleLower}`;

  for (const pat of DEDICATED_MUSIC_PATTERNS) {
    if (haystack.includes(pat)) {
      return {
        isMusicApp: true,
        mediaHint: cleanMediaHint(titleStr),
      };
    }
  }

  // PotPlayer playing audio tracks or music videos
  if (appLower.includes('potplayer') || titleLower.includes('potplayer')) {
    const isAudio = AUDIO_EXT_RE.test(titleStr);
    const hasMusicCue = MUSIC_KEYWORD_EN_RE.test(titleStr) || MUSIC_KEYWORD_ZH_RE.test(titleStr);
    const looksLikeTrack = titleStr.includes(' - ') && !/\b(1080p|2160p|720p|bluray|webrip|s\d{2}e\d{2})\b/i.test(titleStr);
    if (isAudio || hasMusicCue || looksLikeTrack) {
      return {
        isMusicApp: true,
        mediaHint: cleanMediaHint(titleStr),
      };
    }
  }

  // Bilibili / YouTube music & MV tabs
  if (
    haystack.includes('bilibili') ||
    haystack.includes('哔哩哔哩') ||
    haystack.includes('youtube')
  ) {
    if (MUSIC_KEYWORD_EN_RE.test(titleStr) || MUSIC_KEYWORD_ZH_RE.test(titleStr)) {
      return {
        isMusicApp: true,
        mediaHint: cleanMediaHint(titleStr),
      };
    }
  }

  return {
    isMusicApp: false,
    mediaHint: '',
  };
}

function cloneBounds(bounds) {
  if (!bounds || typeof bounds !== 'object') return null;
  if (
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height)
  ) {
    return null;
  }
  return {
    x: Math.round(bounds.x),
    y: Math.round(bounds.y),
    width: Math.round(bounds.width),
    height: Math.round(bounds.height),
  };
}

function cloneVisibleWindows(list) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const b = cloneBounds(item.bounds);
    if (!b) continue;
    out.push({
      windowId: String(item.windowId || ''),
      appName: typeof item.appName === 'string' ? item.appName : '',
      title: typeof item.title === 'string' ? item.title : '',
      bounds: b,
      isMaximized: Boolean(item.isMaximized),
      isFullscreen: Boolean(item.isFullscreen),
    });
  }
  return out;
}

function visibleWindowsChanged(prev, next) {
  if (prev.length !== next.length) return true;
  for (let i = 0; i < next.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (!a || !b) return true;
    if (a.windowId !== b.windowId || a.title !== b.title || Boolean(a.isMaximized) !== Boolean(b.isMaximized)) return true;
    if (boundsSignificantlyChanged(a.bounds, b.bounds)) return true;
  }
  return false;
}

/**
 * Maps DIP target window bounds inside a display's DIP bounds into captured image pixel space.
 * Returns null if intersection is too small to yield a readable crop.
 */
function computeCropRectForDisplay(targetBounds, displayBounds, imageSize) {
  const target = cloneBounds(targetBounds);
  const display = cloneBounds(displayBounds);
  if (!target || !display || !imageSize) return null;
  const imgW = Math.round(Number(imageSize.width) || 0);
  const imgH = Math.round(Number(imageSize.height) || 0);
  if (imgW <= 0 || imgH <= 0 || display.width <= 0 || display.height <= 0) return null;

  const interLeft = Math.max(target.x, display.x);
  const interTop = Math.max(target.y, display.y);
  const interRight = Math.min(target.x + target.width, display.x + display.width);
  const interBottom = Math.min(target.y + target.height, display.y + display.height);
  if (interRight - interLeft < 48 || interBottom - interTop < 48) {
    return null;
  }

  const scaleX = imgW / display.width;
  const scaleY = imgH / display.height;

  const cropX = Math.max(0, Math.min(imgW - 1, Math.floor((interLeft - display.x) * scaleX)));
  const cropY = Math.max(0, Math.min(imgH - 1, Math.floor((interTop - display.y) * scaleY)));
  const cropRight = Math.max(cropX + 1, Math.min(imgW, Math.ceil((interRight - display.x) * scaleX)));
  const cropBottom = Math.max(cropY + 1, Math.min(imgH, Math.ceil((interBottom - display.y) * scaleY)));

  const cropW = cropRight - cropX;
  const cropH = cropBottom - cropY;
  if (cropW < 48 || cropH < 48) return null;

  return { x: cropX, y: cropY, width: cropW, height: cropH };
}

function boundsSignificantlyChanged(a, b) {
  if (!a && !b) return false;
  if (!a || !b) return true;
  return (
    Math.abs(a.x - b.x) >= 4 ||
    Math.abs(a.y - b.y) >= 4 ||
    Math.abs(a.width - b.width) >= 4 ||
    Math.abs(a.height - b.height) >= 4
  );
}

function classifyApp(appName, windowTitle, idleSeconds) {
  if (idleSeconds >= AFK_THRESHOLD_SEC) {
    return 'idle';
  }
  const haystack = `${appName || ''} ${windowTitle || ''}`.toLowerCase();
  if (!haystack.trim()) return 'system';

  // Check exact qq token separately so random strings don't collide
  for (const rule of CATEGORY_RULES) {
    for (const pat of rule.patterns) {
      if (haystack.includes(pat)) {
        return rule.category;
      }
    }
  }
  const appLower = String(appName || '').toLowerCase();
  if (/\bqq\b/.test(haystack) || appLower === 'qq' || appLower === 'tim') {
    return 'chat';
  }
  if (appLower === 'wt' || appLower === 'cmd') {
    return 'coding';
  }
  if (/\b(zotero|anki|arxiv|acrobat|sumatrapdf|foxit|cajviewer)\b/.test(haystack) || haystack.includes('知网')) {
    return 'writing';
  }
  return 'system';
}

function checkPrivateApp(appName, windowTitle, blacklist) {
  if (!Array.isArray(blacklist) || blacklist.length === 0) return false;
  const haystack = `${appName || ''} ${windowTitle || ''}`.toLowerCase();
  for (const entry of blacklist) {
    const keyword = typeof entry === 'string' ? entry.trim().toLowerCase() : '';
    if (keyword && haystack.includes(keyword)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes a fast perceptual fingerprint from a 16x9 thumbnail bitmap (or JPEG byte sampling fallback)
 * so tiny clock/cursor jitter does not trigger false screen-change positives.
 */
function computeFrameSignature(thumbImage, jpegBuf, appName, windowTitle) {
  let buckets = null;
  try {
    if (thumbImage && typeof thumbImage.resize === 'function' && typeof thumbImage.toBitmap === 'function') {
      const tiny = thumbImage.resize({ width: 16, height: 9, quality: 'good' });
      const bmp = tiny.toBitmap();
      if (bmp && bmp.length >= 16 * 9 * 4) {
        buckets = new Uint8Array(16 * 9);
        for (let i = 0; i < 16 * 9; i += 1) {
          const offset = i * 4;
          const b = bmp[offset];
          const g = bmp[offset + 1];
          const r = bmp[offset + 2];
          const luma = (r * 77 + g * 150 + b * 29) >> 8;
          buckets[i] = luma >> 4; // 0..15 quantized brightness bucket
        }
      }
    }
  } catch {
    buckets = null;
  }

  // Build FNV-1a hex hash string
  let hashVal = 0x811c9dc5;
  const sourceBytes = buckets || jpegBuf;
  const step = buckets ? 1 : Math.max(1, Math.floor(sourceBytes.length / 128));
  for (let i = 0; i < sourceBytes.length; i += step) {
    hashVal ^= sourceBytes[i];
    hashVal = Math.imul(hashVal, 0x01000193) >>> 0;
  }

  return {
    hash: `${hashVal.toString(16).padStart(8, '0')}_${sourceBytes.length}`,
    buckets,
    windowKey: `${appName || ''}|${windowTitle || ''}`,
  };
}

function didFrameMeaningfullyChange(prevSig, nextSig) {
  if (!prevSig) return true;
  if (prevSig.windowKey !== nextSig.windowKey) return true;
  if (prevSig.buckets && nextSig.buckets && prevSig.buckets.length === nextSig.buckets.length) {
    let diffCells = 0;
    for (let i = 0; i < nextSig.buckets.length; i += 1) {
      if (Math.abs(nextSig.buckets[i] - prevSig.buckets[i]) >= 2) {
        diffCells += 1;
      }
    }
    return diffCells / nextSig.buckets.length >= 0.06;
  }
  return prevSig.hash !== nextSig.hash;
}

function createScreenVisionService(configStore, onContextUpdate) {
  const winDetector = createWin32WindowDetector();

  let pollTimer = null;
  let pollCounter = 0;
  let lastPollMs = Date.now();
  let continuousFocusSeconds = 0;
  let lastFrameSig = null;
  let lastNonSelfWindow = null;

  const context = {
    appName: 'Desktop',
    windowTitle: '',
    category: 'system',
    idleSeconds: 0,
    continuousFocusMinutes: 0,
    isPrivateApp: false,
    capturedAt: new Date().toISOString(),
    lastSummary: '',
    screenshotThumbDataUrl: undefined,
    windowBounds: null,
    isFullscreen: false,
    isMaximized: false,
    isMinimized: false,
    isMusicApp: false,
    mediaHint: '',
    windowId: null,
    visibleWindows: [],
  };

  function getCfg() {
    return configStore ? configStore.getConfig() : {
      screenVisionEnabled: true,
      privacyBlindfold: false,
      privacyBlacklist: [],
    };
  }

  function readIdleSeconds() {
    try {
      const electron = getElectronModule();
      if (electron && electron.powerMonitor && typeof electron.powerMonitor.getSystemIdleTime === 'function') {
        const idle = Number(electron.powerMonitor.getSystemIdleTime());
        return Number.isFinite(idle) && idle >= 0 ? Math.floor(idle) : 0;
      }
    } catch {
      // ignore if outside Electron main process
    }
    return 0;
  }

  function emitUpdate() {
    if (typeof onContextUpdate === 'function') {
      try {
        onContextUpdate(getContext());
      } catch {
        // ignore listener failure
      }
    }
  }

  function pollOnce() {
    const nowMs = Date.now();
    const deltaSec = Math.max(0, Math.min(12, (nowMs - lastPollMs) / 1000));
    lastPollMs = nowMs;

    const cfg = getCfg();
    const idleSeconds = readIdleSeconds();

    if (idleSeconds >= AFK_THRESHOLD_SEC) {
      continuousFocusSeconds = 0;
    } else if (idleSeconds < 60) {
      continuousFocusSeconds += deltaSec;
    }

    let appName = context.appName;
    let windowTitle = context.windowTitle;
    let windowBounds = context.windowBounds;
    let isFullscreen = context.isFullscreen;
    let isMaximized = context.isMaximized;
    let isMinimized = context.isMinimized;
    let windowId = context.windowId;

    if (winDetector) {
      const info = winDetector.getForegroundWindowInfo();
      if (info) {
        const isSelfWindow = info.pid === process.pid;
        if (isSelfWindow && lastNonSelfWindow && nowMs - lastNonSelfWindow.seenAt < 180000) {
          // Keep the user's actual working app when they pop open Gemini娘's chat console
          appName = lastNonSelfWindow.appName;
          windowTitle = lastNonSelfWindow.windowTitle;
          windowId = lastNonSelfWindow.windowId || null;
          if (windowId && typeof winDetector.probeWindowById === 'function') {
            const probed = winDetector.probeWindowById(windowId);
            if (probed && probed.alive && probed.visible && !probed.isMinimized) {
              windowBounds = probed.windowBounds;
              isFullscreen = probed.isFullscreen;
              isMaximized = probed.isMaximized;
              isMinimized = probed.isMinimized;
            } else {
              windowBounds = null;
              isFullscreen = false;
              isMaximized = false;
              isMinimized = Boolean(probed && probed.isMinimized);
            }
          } else {
            windowBounds = lastNonSelfWindow.windowBounds || null;
            isFullscreen = Boolean(lastNonSelfWindow.isFullscreen);
            isMaximized = Boolean(lastNonSelfWindow.isMaximized);
            isMinimized = Boolean(lastNonSelfWindow.isMinimized);
          }
        } else {
          appName = info.appName || 'Desktop';
          windowTitle = info.windowTitle || '';
          windowBounds = cloneBounds(info.windowBounds);
          isFullscreen = Boolean(info.isFullscreen);
          isMaximized = Boolean(info.isMaximized);
          isMinimized = Boolean(info.isMinimized);
          windowId = info.windowId || null;
          if (!isSelfWindow) {
            lastNonSelfWindow = {
              appName,
              windowTitle,
              windowBounds,
              isFullscreen,
              isMaximized,
              isMinimized,
              windowId,
              seenAt: nowMs,
            };
          }
        }
      }
    }

    const nextCategory = classifyApp(appName, windowTitle, idleSeconds);
    const nextIsPrivate =
      Boolean(cfg.privacyBlindfold) ||
      checkPrivateApp(appName, windowTitle, cfg.privacyBlacklist);
    const nextFocusMinutes = Math.floor(continuousFocusSeconds / 60);

    const musicInfo = nextIsPrivate
      ? { isMusicApp: false, mediaHint: '' }
      : detectMusicContext(appName, windowTitle);
    const nextBounds = nextIsPrivate ? null : cloneBounds(windowBounds);

    let nextVisibleWindows = context.visibleWindows;
    const foregroundWindowChanged =
      windowId !== context.windowId || appName !== context.appName;
    if (cfg.privacyBlindfold) {
      nextVisibleWindows = [];
    } else if (
      winDetector &&
      typeof winDetector.enumVisibleWindows === 'function' &&
      (foregroundWindowChanged || pollCounter % VISIBLE_WINDOWS_EVERY_N_POLLS === 0)
    ) {
      nextVisibleWindows = winDetector.enumVisibleWindows(cfg.privacyBlacklist);
    }
    pollCounter = (pollCounter + 1) % 1000000;

    const changed =
      appName !== context.appName ||
      windowTitle !== context.windowTitle ||
      nextCategory !== context.category ||
      nextIsPrivate !== context.isPrivateApp ||
      nextFocusMinutes !== context.continuousFocusMinutes ||
      isFullscreen !== context.isFullscreen ||
      isMaximized !== context.isMaximized ||
      isMinimized !== context.isMinimized ||
      musicInfo.isMusicApp !== context.isMusicApp ||
      musicInfo.mediaHint !== context.mediaHint ||
      windowId !== context.windowId ||
      boundsSignificantlyChanged(nextBounds, context.windowBounds) ||
      visibleWindowsChanged(context.visibleWindows, nextVisibleWindows) ||
      Math.abs(idleSeconds - context.idleSeconds) >= 15;

    context.appName = appName;
    context.windowTitle = windowTitle;
    context.category = nextCategory;
    context.idleSeconds = idleSeconds;
    context.continuousFocusMinutes = nextFocusMinutes;
    context.isPrivateApp = nextIsPrivate;
    context.windowBounds = nextBounds;
    context.isFullscreen = Boolean(isFullscreen);
    context.isMaximized = Boolean(isMaximized);
    context.isMinimized = Boolean(isMinimized);
    context.isMusicApp = musicInfo.isMusicApp;
    context.mediaHint = musicInfo.mediaHint;
    context.windowId = nextIsPrivate ? null : windowId;
    context.visibleWindows = nextVisibleWindows;

    if (changed) {
      emitUpdate();
    }
  }

  function start() {
    if (pollTimer) return;
    lastPollMs = Date.now();
    pollOnce();
    pollTimer = setInterval(pollOnce, POLL_INTERVAL_MS);
  }

  function stop() {
    if (!pollTimer) return;
    clearInterval(pollTimer);
    pollTimer = null;
  }

  function getContext() {
    return {
      ...context,
      windowBounds: cloneBounds(context.windowBounds),
      visibleWindows: cloneVisibleWindows(context.visibleWindows),
    };
  }

  function getVisibleWindows({ refresh = true } = {}) {
    const cfg = getCfg();
    if (cfg.privacyBlindfold) {
      context.visibleWindows = [];
      return [];
    }
    if (refresh && winDetector && typeof winDetector.enumVisibleWindows === 'function') {
      context.visibleWindows = winDetector.enumVisibleWindows(cfg.privacyBlacklist);
    }
    return cloneVisibleWindows(context.visibleWindows);
  }

  function probeWindowById(windowId) {
    if (!winDetector || typeof winDetector.probeWindowById !== 'function') {
      return null;
    }
    return winDetector.probeWindowById(windowId);
  }

  function updateLastSummary(summary, thumbDataUrl) {
    if (typeof summary === 'string') {
      context.lastSummary = summary.trim().slice(0, 240);
    }
    if (typeof thumbDataUrl === 'string' && thumbDataUrl.startsWith('data:image/')) {
      context.screenshotThumbDataUrl = thumbDataUrl;
    }
    context.capturedAt = new Date().toISOString();
    emitUpdate();
  }

  async function captureScreen({
    force = false,
    focusActiveWindow = false,
    regionBounds = null,
  } = {}) {
    pollOnce();
    const cfg = getCfg();

    // ALWAYS respect privacyBlindfold even when force=true
    if (cfg.privacyBlindfold) {
      return {
        skipped: true,
        reason: 'privacy_blindfold',
        isPrivateApp: true,
        changed: false,
        appName: context.appName,
        windowTitle: context.windowTitle,
        category: context.category,
      };
    }

    if (!force && !cfg.screenVisionEnabled) {
      return {
        skipped: true,
        reason: 'vision_disabled',
        isPrivateApp: context.isPrivateApp,
        changed: false,
        appName: context.appName,
        windowTitle: context.windowTitle,
        category: context.category,
      };
    }

    if (context.isPrivateApp) {
      return {
        skipped: true,
        reason: 'private_app',
        isPrivateApp: true,
        changed: false,
        appName: context.appName,
        windowTitle: context.windowTitle,
        category: context.category,
      };
    }

    const electron = getElectronModule();
    if (!electron || !electron.desktopCapturer) {
      return {
        skipped: true,
        reason: 'desktop_capturer_unavailable',
        isPrivateApp: false,
        changed: false,
        appName: context.appName,
        windowTitle: context.windowTitle,
        category: context.category,
      };
    }

    const desiredCropBounds =
      cloneBounds(regionBounds) ||
      (focusActiveWindow && !context.isFullscreen ? cloneBounds(context.windowBounds) : null);

    try {
      const captureThumbSize = desiredCropBounds
        ? { width: 1600, height: 900 }
        : { width: 1024, height: 576 };

      const sources = await electron.desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: captureThumbSize,
      });

      if (!Array.isArray(sources) || sources.length === 0) {
        return {
          skipped: true,
          reason: 'no_screen_sources',
          isPrivateApp: false,
          changed: false,
          appName: context.appName,
          windowTitle: context.windowTitle,
          category: context.category,
        };
      }

      let targetDisplay = null;
      let targetSource = sources[0];
      try {
        if (electron.screen) {
          if (desiredCropBounds && typeof electron.screen.getDisplayMatching === 'function') {
            targetDisplay = electron.screen.getDisplayMatching(desiredCropBounds);
          } else if (typeof electron.screen.getPrimaryDisplay === 'function') {
            targetDisplay = electron.screen.getPrimaryDisplay();
          }
          if (targetDisplay) {
            const matched = sources.find((s) => String(s.display_id) === String(targetDisplay.id));
            if (matched) targetSource = matched;
          }
        }
      } catch {
        // fallback to sources[0]
      }

      let workingImg = targetSource.thumbnail;
      if (!workingImg || workingImg.isEmpty()) {
        return {
          skipped: true,
          reason: 'empty_thumbnail',
          isPrivateApp: false,
          changed: false,
          appName: context.appName,
          windowTitle: context.windowTitle,
          category: context.category,
        };
      }

      let cropped = false;
      let appliedCropBounds = null;
      if (
        desiredCropBounds &&
        targetDisplay &&
        targetDisplay.bounds &&
        typeof workingImg.crop === 'function' &&
        typeof workingImg.getSize === 'function'
      ) {
        try {
          const imgSize = workingImg.getSize();
          const cropRect = computeCropRectForDisplay(desiredCropBounds, targetDisplay.bounds, imgSize);
          if (cropRect) {
            const croppedImg = workingImg.crop(cropRect);
            if (croppedImg && !croppedImg.isEmpty()) {
              workingImg = croppedImg;
              cropped = true;
              appliedCropBounds = desiredCropBounds;
              const croppedSize = workingImg.getSize();
              if (croppedSize && croppedSize.width > 1280 && typeof workingImg.resize === 'function') {
                workingImg = workingImg.resize({ width: 1280, quality: 'good' });
              }
            }
          }
        } catch {
          cropped = false;
        }
      }

      const jpegBuf = workingImg.toJPEG(cropped ? 82 : 72);
      const base64 = jpegBuf.toString('base64');
      const dataUrl = `data:image/jpeg;base64,${base64}`;

      let thumbImg = workingImg;
      try {
        thumbImg = workingImg.resize({ width: 320, height: 180, quality: 'good' });
      } catch {
        thumbImg = workingImg;
      }
      const thumbBuf = thumbImg.toJPEG(50);
      const thumbDataUrl = `data:image/jpeg;base64,${thumbBuf.toString('base64')}`;

      const nextSig = computeFrameSignature(thumbImg, jpegBuf, context.appName, context.windowTitle);
      const changed = didFrameMeaningfullyChange(lastFrameSig, nextSig);
      lastFrameSig = nextSig;

      const nowIso = new Date().toISOString();
      context.capturedAt = nowIso;
      context.screenshotThumbDataUrl = thumbDataUrl;
      emitUpdate();

      return {
        skipped: false,
        cropped,
        cropBounds: appliedCropBounds,
        base64,
        mime: 'image/jpeg',
        dataUrl,
        thumbDataUrl,
        hash: nextSig.hash,
        changed,
        appName: context.appName,
        windowTitle: context.windowTitle,
        category: context.category,
        isPrivateApp: false,
        capturedAt: nowIso,
      };
    } catch (err) {
      return {
        skipped: true,
        reason: `capture_error:${err.message}`,
        isPrivateApp: false,
        changed: false,
        appName: context.appName,
        windowTitle: context.windowTitle,
        category: context.category,
      };
    }
  }

  async function captureWindowRegion(bounds) {
    const target = cloneBounds(bounds) || cloneBounds(context.windowBounds);
    if (!target) {
      return {
        skipped: true,
        reason: 'invalid_region_bounds',
        isPrivateApp: context.isPrivateApp,
        changed: false,
        appName: context.appName,
        windowTitle: context.windowTitle,
        category: context.category,
      };
    }
    return captureScreen({ force: true, focusActiveWindow: true, regionBounds: target });
  }

  return {
    start,
    stop,
    pollNow: pollOnce,
    getContext,
    getVisibleWindows,
    probeWindowById,
    updateLastSummary,
    captureScreen,
    captureWindowRegion,
  };
}

module.exports = {
  createScreenVisionService,
  detectMusicContext,
  cleanMediaHint,
  computeCropRectForDisplay,
  toDipBounds,
};
