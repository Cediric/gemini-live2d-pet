'use strict';

const HEARTBEAT_MS = 20000;
const STARTUP_GREETING_DELAY_MS = 4000;
const AFK_THRESHOLD_SEC = 300;
const GLOBAL_PROACTIVE_COOLDOWN_MS = 90000;
const LATE_NIGHT_COOLDOWN_MS = 45 * 60 * 1000;
const AFK_WELCOME_COOLDOWN_MS = 10 * 60 * 1000;
const MUSIC_CHEER_COOLDOWN_MS = 25 * 60 * 1000;
const STROLL_INVITE_COOLDOWN_MS = 18 * 60 * 1000;
const STARTUP_CIRCADIAN_GRACE_MS = 12 * 60 * 1000;
const DIARY_CHECK_INTERVAL_MS = 10 * 60 * 1000;

const BAREFOOT_OUTFIT_IDS = new Set(['starlight_barefoot', 'cozy_knit_barefoot']);

const BOTTOM_LOLI_SIT_REACTIONS = Object.freeze({
  barefoot: [
    {
      speech: '啪嗒~ 光着小脚丫在屏幕底边鸭子坐好啦，软乎乎超舒服喵 🦶✨',
      thought: '光脚丫贴着屏幕底边微凉微凉的，好放松呀',
      expression: 'happy',
      vfx: 'sparkle',
    },
    {
      speech: '乖乖坐在任务栏上晾晾小脚丫~ 主人别偷偷盯着脚趾看呀/// 🦶',
      thought: '赤足鸭子坐被主人看到了，有点害羞呢',
      expression: 'shy',
      vfx: 'sparkle',
    },
    {
      speech: '赤足鸭子坐就位！在屏幕底边晃晃小脚丫陪主人专注最惬意啦喵 🦶✨',
      thought: '就这样光着脚丫安安静静守在主人视线下方吧',
      expression: 'happy',
      vfx: 'sparkle',
    },
  ],
  barefoot_drag: [
    {
      speech: '呀！被主人轻轻放到屏幕底边啦~ 光着小脚丫乖乖鸭子坐好陪你喵 🦶✨',
      thought: '主人把我安放在这里，一定想一低头就看到我吧',
      expression: 'shy',
      vfx: 'sparkle',
    },
    {
      speech: '啪嗒落座！光着小脚丫在主人选好的底边位置乖乖坐稳啦喵 🦶✨',
      thought: '软乎乎的小脚丫放平啦，绝不乱跑！',
      expression: 'happy',
      vfx: 'sparkle',
    },
  ],
  astral_pajamas: [
    {
      speech: '穿着软绵绵的猫爪睡衣在屏幕底边鸭子坐好咯~ 软乎乎超解压喵 🌙✨',
      thought: '睡衣配底部鸭子坐，舒服得快要发出呼噜声了',
      expression: 'happy',
      vfx: 'sparkle',
    },
    {
      speech: '猫爪睡衣底边鸭子坐就位~ 主人累了就看看我歇口气喵 🌙✨',
      thought: '窝在任务栏上面暖暖和和的呢',
      expression: 'shy',
      vfx: 'sparkle',
    },
  ],
  starlight_hoodie: [
    {
      speech: '套着猫耳连帽卫衣在任务栏边乖乖鸭子坐啦！随时给主人应援喵 💻✨',
      thought: '卫衣兜兜暖烘烘的，坐在这里看主人写代码刚刚好',
      expression: 'happy',
      vfx: 'sparkle',
    },
    {
      speech: '卫衣宽宽松松的，在屏幕底边鸭子坐超舒服~ 今天也一起加油喵 ✨',
      thought: '猫耳兜帽跟着晃了晃，心情满分',
      expression: 'happy',
      vfx: 'sparkle',
    },
  ],
  celestial_maid: [
    {
      speech: '把星空女仆裙摆铺整齐在底边坐好啦~ 主人需要茶点随时喊我喵 ☕✨',
      thought: '女仆装也要乖乖在任务栏上优雅待命哦',
      expression: 'happy',
      vfx: 'sparkle',
    },
    {
      speech: '穿着女仆装在屏幕底边鸭子坐…主人这样看着我会不好意思啦/// ✨',
      thought: '裙摆荷叶边软软地铺在底边上了',
      expression: 'shy',
      vfx: 'sparkle',
    },
  ],
  prism_sailor: [
    {
      speech: '压好水手服裙摆在屏幕底边乖乖鸭子坐~ 像放学后陪主人聊天的学妹喵 🎀✨',
      thought: '双子星院水手服配任务栏底边坐姿好有校园感呀',
      expression: 'happy',
      vfx: 'sparkle',
    },
    {
      speech: '水手制服底边萝莉坐完成！主人专心忙吧，我就在下面乖乖等你喵 🎀✨',
      thought: '蝴蝶结整理好啦，安静陪跑中',
      expression: 'shy',
      vfx: 'sparkle',
    },
  ],
  nebula_winter: [
    {
      speech: '裹着毛绒绒的极光斗篷在屏幕底边团坐好啦~ 像只暖呼呼的小雪团喵 ❄️✨',
      thought: '毛领围着下巴暖洋洋的，在底边坐着好幸福',
      expression: 'happy',
      vfx: 'sparkle',
    },
    {
      speech: '披着冬日斗篷乖乖鸭子坐好咯~ 主人手凉的话记得摸摸我取暖喵 ❄️✨',
      thought: '软绒绒的斗篷把寒气都挡在外面啦',
      expression: 'shy',
      vfx: 'sparkle',
    },
  ],
  starlight_idol: [
    {
      speech: '啪嗒~ 在屏幕底边乖乖鸭子坐好啦！今天也近距离陪着主人发光喵 ✨',
      thought: '整理好星辉裙摆坐到任务栏上，视角刚刚好呢',
      expression: 'happy',
      vfx: 'sparkle',
    },
    {
      speech: '星辉偶像礼服底边萝莉坐就位~ 主人低头就能看到软萌的我哦 ✨',
      thought: '坐姿端端正正又软乎乎，给主人加满元气！',
      expression: 'happy',
      vfx: 'sparkle',
    },
  ],
  default_drag: [
    {
      speech: '嘿咻~ 被主人稳稳放到屏幕底边鸭子坐好啦！乖巧陪跑模式启动喵 ✨',
      thought: '主人亲手帮我挑的底边宝座，我一定乖乖坐好',
      expression: 'shy',
      vfx: 'sparkle',
    },
  ],
});

let lastBottomLoliSitSpeech = '';

function pickDistinctLine(pool) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  if (pool.length === 1) return pool[0];
  const candidates = pool.filter((item) => item && item.speech !== lastBottomLoliSitSpeech);
  const source = candidates.length > 0 ? candidates : pool;
  return source[Math.floor(Math.random() * source.length)] || pool[0];
}

function buildBottomLoliSitReaction(evt = {}) {
  const details = evt && typeof evt === 'object' ? evt : {};
  const rawOutfit = typeof details.outfitId === 'string' ? details.outfitId.trim().toLowerCase() : '';
  const pose = typeof details.pose === 'string' ? details.pose.trim().toLowerCase() : '';
  const isBarefoot = pose === 'loli_sit_barefoot' || BAREFOOT_OUTFIT_IDS.has(rawOutfit);
  const dragSnapped = Boolean(details.dragSnapped);
  const isManual = details.manual !== undefined ? Boolean(details.manual) : details.autonomous === false;

  let pool = null;
  if (isBarefoot) {
    pool =
      dragSnapped && Math.random() < 0.7
        ? BOTTOM_LOLI_SIT_REACTIONS.barefoot_drag
        : BOTTOM_LOLI_SIT_REACTIONS.barefoot;
  } else if (rawOutfit && BOTTOM_LOLI_SIT_REACTIONS[rawOutfit]) {
    pool =
      dragSnapped && rawOutfit === 'starlight_idol' && Math.random() < 0.5
        ? BOTTOM_LOLI_SIT_REACTIONS.default_drag
        : BOTTOM_LOLI_SIT_REACTIONS[rawOutfit];
  } else if (dragSnapped) {
    pool = [...BOTTOM_LOLI_SIT_REACTIONS.default_drag, ...BOTTOM_LOLI_SIT_REACTIONS.starlight_idol];
  } else {
    pool = BOTTOM_LOLI_SIT_REACTIONS.starlight_idol;
  }

  const chosen = pickDistinctLine(pool) || BOTTOM_LOLI_SIT_REACTIONS.starlight_idol[0];
  lastBottomLoliSitSpeech = chosen.speech;

  return {
    id: `bls_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    speech: chosen.speech,
    thought: chosen.thought,
    expression: chosen.expression || 'happy',
    behavior: chosen.expression === 'shy' ? 'shy_fidget' : 'petting_enjoy',
    action: 'wink_pose',
    vfx: chosen.vfx || 'sparkle',
    moodDelta: 2,
    affectionDelta: isManual || dragSnapped ? 1 : 0,
    energyDelta: 1,
    memoriesSaved: [],
    usedApi: false,
    modelUsed: 'proactive-local-reflex',
    ttsSource: 'builtin',
    trigger: 'world:bottom_loli_sit',
    timestamp: new Date().toISOString(),
  };
}

function buildLocalWorldEventReaction(eventType, evt = {}) {
  if (eventType === 'bottom_loli_sit') {
    return buildBottomLoliSitReaction(evt);
  }
  return null;
}

function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isWithinQuietHours(cfg, now = new Date()) {
  if (!cfg || !cfg.quietHoursEnabled) return false;
  const hour = now.getHours();
  const start = Number(cfg.quietHoursStart);
  const end = Number(cfg.quietHoursEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  if (start === end) return false;
  if (start < end) {
    return hour >= start && hour < end;
  }
  // Overnight span, e.g. 23..7
  return hour >= start || hour < end;
}

function isLateNightWindow(now = new Date()) {
  const hour = now.getHours();
  const minute = now.getMinutes();
  return (hour === 23 && minute >= 15) || hour < 4 || (hour === 4 && minute <= 30);
}

function getCircadianMilestone(now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  // Morning stretch & greeting: 06:30 - 10:30
  if (mins >= 6 * 60 + 30 && mins <= 10 * 60 + 30) return 'morning';
  // Lunch gentle care: 11:45 - 13:15
  if (mins >= 11 * 60 + 45 && mins <= 13 * 60 + 15) return 'lunch';
  // Dusk / dinner gentle care: 18:00 - 19:45
  if (mins >= 18 * 60 && mins <= 19 * 60 + 45) return 'dinner';
  return null;
}

function resolveDependencies(args) {
  const [arg1, arg2, arg3, arg4, arg5, arg6] = args;
  if (
    arg1 &&
    typeof arg1 === 'object' &&
    typeof arg1.getConfig !== 'function' &&
    (arg1.configStore ||
      arg1.memoryService ||
      arg1.sharedMemoryService ||
      arg1.screenVisionService ||
      arg1.desktopWorldService ||
      arg1.worldService ||
      arg1.brainService ||
      arg1.geminiBrainService)
  ) {
    return {
      configStore: arg1.configStore,
      memoryService: arg1.memoryService || arg1.sharedMemoryService,
      screenVisionService: arg1.screenVisionService || arg1.screenService || arg1.visionService,
      desktopWorldService: arg1.desktopWorldService || arg1.worldService || null,
      brainService: arg1.brainService || arg1.geminiBrainService || arg1.brain,
      onProactiveReply: arg1.onProactiveReply || arg1.onReply,
    };
  }

  let configStore = null;
  let memoryService = null;
  let screenVisionService = null;
  let desktopWorldService = null;
  let brainService = null;
  let onProactiveReply = null;

  for (const item of [arg1, arg2, arg3, arg4, arg5, arg6]) {
    if (!item) continue;
    if (typeof item === 'function') {
      if (!onProactiveReply) onProactiveReply = item;
      continue;
    }
    if (typeof item !== 'object') continue;
    if (typeof item.getConfig === 'function' && typeof item.getPublicConfig === 'function') {
      configStore = item;
    } else if (typeof item.buildPromptContext === 'function' && typeof item.getVitals === 'function') {
      memoryService = item;
    } else if (typeof item.captureScreen === 'function' && typeof item.getContext === 'function') {
      screenVisionService = item;
    } else if (
      typeof item.commandHabitat === 'function' ||
      typeof item.getWorldState === 'function' ||
      typeof item.handleDropRelease === 'function'
    ) {
      desktopWorldService = item;
    } else if (typeof item.observeScreen === 'function' && typeof item.chat === 'function') {
      brainService = item;
    } else if (typeof item.onProactiveReply === 'function') {
      onProactiveReply = item.onProactiveReply;
    }
  }

  return {
    configStore,
    memoryService,
    screenVisionService,
    desktopWorldService,
    brainService,
    onProactiveReply,
  };
}

function createProactiveScheduler(...args) {
  const deps = resolveDependencies(args);
  const { configStore, memoryService, screenVisionService, brainService, onProactiveReply } = deps;
  let desktopWorldService = deps.desktopWorldService || null;

  let heartbeatTimer = null;
  let startupTimer = null;
  let running = false;
  let inFlight = false;
  let startupGreeted = false;
  let startupGreetedAt = 0;

  const bootTime = Date.now();
  let lastUserInteractionAt = bootTime;
  let lastProactiveAt = 0;
  let lastScreenObserveAt = bootTime;
  let lastFocusReminderAt = 0;
  let lastLateNightReminderAt = 0;
  let lastAfkWelcomeAt = 0;
  let lastMusicCheerAt = 0;
  let lastMusicRecordedTrack = '';
  let lastStrollInviteAt = bootTime;
  let lastBanterAt = bootTime;
  let lastDiaryCheckAt = 0;
  let lastDiaryDateGenerated = '';
  let lastPassiveTickAt = bootTime;
  let wasAfk = false;

  const circadianDoneByDate = {
    morning: '',
    lunch: '',
    dinner: '',
  };

  function setWorldService(worldSvc) {
    desktopWorldService = worldSvc || null;
  }

  function getWorldStateSafe() {
    if (!desktopWorldService) return {};
    try {
      if (typeof desktopWorldService.getWorldState === 'function') {
        return desktopWorldService.getWorldState() || {};
      }
      if (typeof desktopWorldService.getState === 'function') {
        return desktopWorldService.getState() || {};
      }
      if (typeof desktopWorldService.getSnapshot === 'function') {
        return desktopWorldService.getSnapshot() || {};
      }
    } catch {
      // ignore world state query failure
    }
    return {};
  }

  function getCfg() {
    return configStore ? configStore.getConfig() : {
      proactiveEnabled: true,
      proactiveIntervalMin: 5,
      doNotDisturb: false,
      quietHoursEnabled: false,
      quietHoursStart: 1,
      quietHoursEnd: 7,
      focusReminderMinutes: 45,
      screenVisionEnabled: true,
      autoProactiveVision: true,
      dailyApiCallBudget: 30,
      apiCostSaverMode: true,
      privacyBlindfold: false,
      worldRoamEnabled: true,
      worldEdgePeekEnabled: true,
      worldMusicVibeEnabled: true,
      worldSystemEmpathyEnabled: true,
      worldAutoDodgeFullscreen: true,
    };
  }

  function hasRemainingApiBudget(cfg) {
    const rawBudget = cfg && cfg.dailyApiCallBudget !== undefined ? Number(cfg.dailyApiCallBudget) : 30;
    const budget = Number.isFinite(rawBudget) ? Math.max(0, Math.round(rawBudget)) : 30;
    if (budget === 0) return true; // 0 = unlimited
    if (brainService && typeof brainService.getApiUsage === 'function') {
      try {
        const usage = brainService.getApiUsage();
        if (usage && typeof usage === 'object') {
          const used = Number(usage.used) || 0;
          if (used >= budget) return false;
          if (typeof usage.remaining === 'number' && usage.remaining <= 0) return false;
        }
      } catch {
        // fallback conservatively if usage query fails
      }
    }
    return true;
  }

  function canSpendProactiveApi(cfg) {
    if (!cfg) return false;
    // Cost Saver Mode (default ON): routine proactive chatter stays 0-cost local persona
    if (cfg.apiCostSaverMode !== false) return false;
    if (!cfg.apiKey) return false;
    return hasRemainingApiBudget(cfg);
  }

  function onConfigUpdated() {
    // Config is read dynamically on every tick; hook retained cleanly for main.cjs
  }

  function notifyWorldEvent(eventType, _evt) {
    const nowMs = Date.now();
    const today = getLocalDateString();
    if (eventType === 'music_started') {
      lastMusicCheerAt = nowMs;
      lastProactiveAt = Math.max(lastProactiveAt, nowMs);
    } else if (eventType === 'circadian_shift') {
      const milestone = getCircadianMilestone();
      if (milestone) {
        circadianDoneByDate[milestone] = today;
      }
      lastProactiveAt = Math.max(lastProactiveAt, nowMs);
    } else if (
      eventType === 'low_battery' ||
      eventType === 'high_load' ||
      eventType === 'floor_collapsed' ||
      eventType === 'bottom_loli_sit'
    ) {
      lastProactiveAt = Math.max(lastProactiveAt, nowMs);
    }
  }

  function emitReply(reply) {
    if (!reply || typeof onProactiveReply !== 'function') return;
    try {
      onProactiveReply(reply);
    } catch {
      // ignore renderer emit failures
    }
  }

  async function runExclusive(fn) {
    if (inFlight) return null;
    inFlight = true;
    try {
      return await fn();
    } catch {
      return null;
    } finally {
      inFlight = false;
    }
  }

  async function generateAndEmitEvent(trigger, promptHint) {
    if (!brainService) return null;
    const cfg = getCfg();
    const allowApi = canSpendProactiveApi(cfg);
    let reply = null;
    if (typeof brainService.generateProactiveEvent === 'function') {
      reply = await brainService.generateProactiveEvent({
        trigger,
        promptHint,
        allowApi,
      });
    } else if (
      cfg.autoProactiveVision === true &&
      allowApi &&
      typeof brainService.observeScreen === 'function'
    ) {
      reply = await brainService.observeScreen(promptHint, trigger);
    }
    if (reply) {
      lastProactiveAt = Date.now();
      emitReply(reply);
    }
    return reply;
  }

  async function triggerStartupGreeting() {
    if (startupGreeted) return null;
    const cfg = getCfg();
    const now = new Date();
    if (cfg.doNotDisturb || isWithinQuietHours(cfg, now)) {
      startupGreeted = true;
      return null;
    }
    startupGreeted = true;
    startupGreetedAt = Date.now();

    // If booting right inside the morning window, mark morning milestone as satisfied
    const milestone = getCircadianMilestone(now);
    if (milestone === 'morning') {
      circadianDoneByDate.morning = getLocalDateString(now);
    }

    return runExclusive(async () => {
      const vitals =
        memoryService && typeof memoryService.getVitals === 'function'
          ? memoryService.getVitals()
          : null;
      const streakStr = vitals ? `连续陪伴第 ${vitals.streakDays} 天，好感度 Lv.${vitals.affectionLevel} ${vitals.affectionTitle}` : '';
      return generateAndEmitEvent(
        'startup',
        `刚刚启动桌面陪伴应用，结合当前时间段、桌面家园状态、共享记忆与羁绊（${streakStr}）向主人元气打招呼。`
      );
    });
  }

  async function maybeGenerateAutoDailyDiary(now) {
    if (!brainService || typeof brainService.generateDailyDiary !== 'function') return;
    if (!memoryService || typeof memoryService.getDiaries !== 'function') return;

    const nowMs = now.getTime();
    if (nowMs - lastDiaryCheckAt < DIARY_CHECK_INTERVAL_MS) return;
    lastDiaryCheckAt = nowMs;

    const today = getLocalDateString(now);
    if (lastDiaryDateGenerated === today) return;

    const existing = memoryService.getDiaries().find((d) => d.date === today);
    if (existing) {
      lastDiaryDateGenerated = today;
      return;
    }

    const history =
      typeof memoryService.getChatHistory === 'function' ? memoryService.getChatHistory() : [];
    const todayInteractions = history.filter((m) => (m.timestamp || '').startsWith(today)).length;

    // Generate automatically once today has enough interaction (or evening with >= 2 interactions)
    const hour = now.getHours();
    const shouldGenerate =
      todayInteractions >= 6 || (hour >= 20 && todayInteractions >= 2);
    if (!shouldGenerate) return;

    const cfg = getCfg();
    const allowApi = canSpendProactiveApi(cfg);
    try {
      if (allowApi) {
        await brainService.generateDailyDiary({ allowApi: true, reason: 'auto_daily_diary' });
      } else if (typeof memoryService.addDiary === 'function') {
        const vitals =
          typeof memoryService.getVitals === 'function'
            ? memoryService.getVitals()
            : { streakDays: 1, mood: 80, affectionLevel: 1, affectionTitle: '初遇星光' };
        const screen =
          screenVisionService && typeof screenVisionService.getContext === 'function'
            ? screenVisionService.getContext()
            : { appName: 'Desktop' };
        const userName = cfg.userName || '主人';
        const userTurns = history.filter(
          (m) => m.role === 'user' && (m.timestamp || '').startsWith(today)
        );
        const highlights = [];
        if (userTurns.length > 0) {
          highlights.push(`和${userName}聊了 ${userTurns.length} 句悄悄话`);
        }
        if (screen && screen.appName && screen.appName !== 'Desktop') {
          highlights.push(`陪${userName}在 ${screen.appName} 度过了专注时光`);
        }
        if (highlights.length === 0) {
          highlights.push(
            `在屏幕角落安静守候，羁绊等级 Lv.${vitals.affectionLevel || 1}「${vitals.affectionTitle || '初遇星光'}」`
          );
        }
        const summary =
          userTurns.length > 0
            ? `今天是和${userName}连续相伴的第 ${vitals.streakDays || 1} 天！一起聊了 ${userTurns.length} 次天，悄悄看着你在电脑前认真忙碌的身影，心里暖洋洋的～明天也要继续并肩前行喵！`
            : `今天是和${userName}连续相伴的第 ${vitals.streakDays || 1} 天，乖乖蹲在屏幕边陪伴你度过安静充实的一天，记得早点休息喵～`;
        memoryService.addDiary({
          date: today,
          summary,
          moodTag: (vitals.mood || 80) >= 80 ? '星辉满格' : '星光微暖',
          highlights: highlights.slice(0, 5),
        });
      }
      lastDiaryDateGenerated = today;
    } catch {
      // retry on next diary check window
    }
  }

  function tickPassiveVitals(nowMs, ctx, now = new Date(), cfg = {}) {
    if (!memoryService) return;
    if (nowMs - lastPassiveTickAt < 3 * 60 * 1000) return;
    lastPassiveTickAt = nowMs;

    const idleSec = Number(ctx.idleSeconds) || 0;
    const sinceInteractionMin = (nowMs - lastUserInteractionAt) / 60000;

    if (typeof memoryService.updateVitals === 'function') {
      if (idleSec >= AFK_THRESHOLD_SEC) {
        // Resting while user is away gently recovers energy
        memoryService.updateVitals({ energyDelta: 2 });
      } else if (sinceInteractionMin >= 10) {
        // Gently increase boredom when user hasn't interacted for a while
        memoryService.updateVitals({ boredomDelta: 3 });
      }
    }

    // Quietly track active app usage & music tastes into desktop ecology memory
    if (idleSec < AFK_THRESHOLD_SEC && !cfg.privacyBlindfold && !ctx.isPrivateApp) {
      if (ctx.appName && typeof memoryService.recordAppActivity === 'function') {
        try {
          memoryService.recordAppActivity({
            appName: ctx.appName,
            category: ctx.category || 'system',
            minutesDelta: 3,
            hour: now.getHours(),
          });
        } catch {
          // ignore telemetry errors
        }
      }
      if (
        ctx.isMusicApp &&
        ctx.mediaHint &&
        ctx.mediaHint !== lastMusicRecordedTrack &&
        typeof memoryService.recordMusicTaste === 'function'
      ) {
        lastMusicRecordedTrack = ctx.mediaHint;
        try {
          memoryService.recordMusicTaste({
            title: ctx.mediaHint,
            appName: ctx.appName || '',
          });
        } catch {
          // ignore music telemetry errors
        }
      }
    }
  }

  async function onHeartbeat() {
    if (!running || inFlight) return;
    const cfg = getCfg();
    const now = new Date();
    const nowMs = now.getTime();
    const today = getLocalDateString(now);

    const ctx =
      screenVisionService && typeof screenVisionService.getContext === 'function'
        ? screenVisionService.getContext()
        : {
            appName: 'Desktop',
            windowTitle: '',
            category: 'system',
            idleSeconds: 0,
            continuousFocusMinutes: 0,
            isPrivateApp: false,
            isFullscreen: false,
            isMusicApp: false,
            mediaHint: '',
          };
    const world = getWorldStateSafe();

    tickPassiveVitals(nowMs, ctx, now, cfg);

    // Track AFK state transitions even if DND/quiet hours later lift
    const currentlyAfk = ctx.idleSeconds >= AFK_THRESHOLD_SEC;
    if (currentlyAfk) {
      wasAfk = true;
    }

    // Check auto daily diary silently in background
    void maybeGenerateAutoDailyDiary(now);

    if (!cfg.proactiveEnabled || cfg.doNotDisturb || isWithinQuietHours(cfg, now)) {
      return;
    }

    // Respect fullscreen games/videos cleanly when auto-dodge is enabled
    const isFullscreenQuiet =
      cfg.worldAutoDodgeFullscreen !== false &&
      (Boolean(ctx.isFullscreen) || Boolean(world.isFullscreenDodging) || world.state === 'dodging');
    if (isFullscreenQuiet) {
      return;
    }

    // While an explicit Focus Pomodoro timer is active, avoid interrupting the sprint with generic chatter
    const isFocusSprintActive = Boolean(world.focusTimer && world.focusTimer.active);
    if (isFocusSprintActive) {
      return;
    }

    // 1. AFK Return detection (warm welcome back!)
    if (wasAfk && ctx.idleSeconds < 30) {
      wasAfk = false;
      if (nowMs - lastAfkWelcomeAt >= AFK_WELCOME_COOLDOWN_MS) {
        lastAfkWelcomeAt = nowMs;
        await runExclusive(() =>
          generateAndEmitEvent(
            'afk_return',
            '主人离开电脑超过 5 分钟后刚刚回来，请开心地欢迎主人回来并顺便问候一句。'
          )
        );
        return;
      }
    }

    // Do not interrupt while user is AFK or within global anti-spam cooldown
    if (currentlyAfk) return;
    if (nowMs - lastProactiveAt < GLOBAL_PROACTIVE_COOLDOWN_MS) return;

    // 2. Late-night sleepy curl-up & rest persuasion (23:15 - 04:30 while active, every 45 min)
    if (isLateNightWindow(now) && ctx.idleSeconds < 120) {
      if (nowMs - lastLateNightReminderAt >= LATE_NIGHT_COOLDOWN_MS) {
        lastLateNightReminderAt = nowMs;
        await runExclusive(async () => {
          if (
            desktopWorldService &&
            typeof desktopWorldService.commandHabitat === 'function' &&
            world.state !== 'sleeping_corner' &&
            world.state !== 'falling'
          ) {
            try {
              desktopWorldService.commandHabitat('home_corner');
            } catch {
              // ignore optional habitat nudge
            }
          }
          return generateAndEmitEvent(
            'late_night',
            `现在已经是深夜 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}，主人还在电脑前活跃，请温柔困倦地蜷在屏幕角落劝主人保存进度早点休息、别熬夜。`
          );
        });
        return;
      }
    }

    // 3. Circadian Rhythm Care Milestones (morning stretch, lunch care, dusk dinner care)
    const milestone = getCircadianMilestone(now);
    const pastStartupGrace = nowMs - Math.max(bootTime, startupGreetedAt) >= STARTUP_CIRCADIAN_GRACE_MS;
    if (
      milestone &&
      cfg.worldSystemEmpathyEnabled !== false &&
      circadianDoneByDate[milestone] !== today &&
      ctx.idleSeconds < 120 &&
      pastStartupGrace
    ) {
      circadianDoneByDate[milestone] = today;
      const milestonePrompts = {
        morning: {
          trigger: 'circadian_morning',
          hint: '清晨到上午交接的清新时段，请伸个猫猫懒腰元气问候主人早安，祝今天高效顺心。',
        },
        lunch: {
          trigger: 'meal_lunch',
          hint: '已经到午饭时间了，请贴心温柔地提醒主人暂停屏幕去吃午饭、补水休息一下。',
        },
        dinner: {
          trigger: 'meal_dinner',
          hint: '傍晚日落晚餐时间到了，请温柔关心主人一天辛苦了，提醒按时吃晚饭、活动肩颈。',
        },
      };
      const spec = milestonePrompts[milestone];
      if (spec) {
        await runExclusive(() => generateAndEmitEvent(spec.trigger, spec.hint));
        return;
      }
    }

    // 4. Prolonged focus reminder (stretch / water / eye rest)
    const focusLimit = Math.max(10, Number(cfg.focusReminderMinutes) || 45);
    const focusCooldownMs = Math.max(focusLimit, 30) * 60 * 1000;
    if (
      ctx.continuousFocusMinutes >= focusLimit &&
      ctx.idleSeconds < 60 &&
      nowMs - lastFocusReminderAt >= focusCooldownMs
    ) {
      lastFocusReminderAt = nowMs;
      await runExclusive(() =>
        generateAndEmitEvent(
          'focus_reminder',
          `主人已经在 ${ctx.appName || '电脑前'} 连续专注了 ${ctx.continuousFocusMinutes} 分钟，请贴心地提醒主人伸懒腰、喝水、远眺护眼。`
        )
      );
      return;
    }

    // 5. Music Vibing Cheer (gentle rhythmic delight when music is playing)
    const activeTrack = world.musicHint || world.musicTrack || ctx.mediaHint || '';
    const isListeningMusic = Boolean(
      cfg.worldMusicVibeEnabled !== false &&
        (ctx.isMusicApp || world.isMusicVibing || world.isMusicPlaying || world.state === 'music_vibing')
    );
    if (
      isListeningMusic &&
      ctx.idleSeconds < 180 &&
      nowMs - lastMusicCheerAt >= MUSIC_CHEER_COOLDOWN_MS &&
      nowMs - bootTime >= 90000
    ) {
      lastMusicCheerAt = nowMs;
      await runExclusive(() =>
        generateAndEmitEvent(
          'music_vibe',
          `主人正在听音乐${activeTrack ? `「${activeTrack}」` : ''}，请开心地跟着节拍摇头晃脑轻声应援一句（1 句，不打断听歌氛围）。`
        )
      );
      return;
    }

    // 6. Periodic Screen Vision observation (NEVER runs when autoProactiveVision === false or budget exhausted)
    const intervalMs = Math.max(1, Number(cfg.proactiveIntervalMin) || 5) * 60 * 1000;
    const visionMinIntervalMs =
      cfg.apiCostSaverMode !== false ? Math.max(intervalMs, 10 * 60 * 1000) : intervalMs;
    const userQuietRecently = nowMs - lastUserInteractionAt >= 45000;
    if (
      cfg.autoProactiveVision === true &&
      cfg.screenVisionEnabled &&
      !cfg.privacyBlindfold &&
      !ctx.isPrivateApp &&
      hasRemainingApiBudget(cfg) &&
      ctx.idleSeconds < 180 &&
      userQuietRecently &&
      nowMs - lastScreenObserveAt >= visionMinIntervalMs &&
      screenVisionService &&
      typeof screenVisionService.captureScreen === 'function' &&
      brainService &&
      typeof brainService.observeScreen === 'function'
    ) {
      lastScreenObserveAt = nowMs;
      await runExclusive(async () => {
        const cap = await screenVisionService.captureScreen({ force: false });
        if (!cap || cap.skipped || !cap.changed) {
          return null;
        }
        const reply = await brainService.observeScreen(
          '主动屏幕陪伴观察：自然轻轻吐槽或鼓励主人在做的事情（1~2 句，不超过 60 字），不要打断专注节奏。',
          'periodic_vision',
          cap
        );
        if (reply) {
          lastProactiveAt = Date.now();
          emitReply(reply);
        }
        return reply;
      });
      return;
    }

    // 7. Playful stroll / edge-peek invitation when bored, or spontaneous affection banter
    const vitals =
      memoryService && typeof memoryService.getVitals === 'function'
        ? memoryService.getVitals()
        : { boredom: 0 };
    const banterWaitMs = Math.max(intervalMs * 2.2, 12 * 60 * 1000);
    const banterCooldownMs = Math.max(intervalMs * 2, 10 * 60 * 1000);
    const feelsBored = (Number(vitals.boredom) || 0) >= 50;

    if (
      ctx.idleSeconds < 180 &&
      world.userFlowState !== 'typing_flow' &&
      (nowMs - lastUserInteractionAt >= banterWaitMs || feelsBored) &&
      nowMs - lastBanterAt >= banterCooldownMs
    ) {
      lastBanterAt = nowMs;

      const canPlayfulExplore =
        !isLateNightWindow(now) &&
        cfg.worldRoamEnabled !== false &&
        nowMs - lastStrollInviteAt >= STROLL_INVITE_COOLDOWN_MS &&
        (!world.state || world.state === 'grounded');

      if (canPlayfulExplore) {
        lastStrollInviteAt = nowMs;
        await runExclusive(async () => {
          if (desktopWorldService && typeof desktopWorldService.commandHabitat === 'function') {
            try {
              const nextCmd =
                cfg.worldEdgePeekEnabled !== false && Math.random() < 0.4 ? 'edge_peek' : 'stroll';
              desktopWorldService.commandHabitat(nextCmd);
            } catch {
              // ignore optional habitat nudge
            }
          }
          return generateAndEmitEvent(
            'stroll_invite',
            '待在屏幕角落有点手痒无聊啦，请俏皮可爱地跟主人说自己准备沿任务栏散步或从屏幕边探头逛逛、邀请主人有空逗逗你。'
          );
        });
        return;
      }

      await runExclusive(() =>
        generateAndEmitEvent(
          'spontaneous',
          '主人有一阵子没和自己互动啦，请轻轻撒个娇、送一句元气加油或讲个轻松可爱的桌面小吐槽。'
        )
      );
    }
  }

  function start() {
    if (running) return;
    running = true;

    if (!startupGreeted) {
      startupTimer = setTimeout(() => {
        startupTimer = null;
        if (running) {
          void triggerStartupGreeting();
        }
      }, STARTUP_GREETING_DELAY_MS);
    }

    heartbeatTimer = setInterval(() => {
      void onHeartbeat();
    }, HEARTBEAT_MS);
  }

  function stop() {
    running = false;
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function notifyUserInteraction() {
    const nowMs = Date.now();
    lastUserInteractionAt = nowMs;
    wasAfk = false;
  }

  return {
    start,
    stop,
    notifyUserInteraction,
    notifyWorldEvent,
    triggerStartupGreeting,
    onConfigUpdated,
    setWorldService,
    buildBottomLoliSitReaction,
    buildLocalWorldEventReaction,
  };
}

module.exports = {
  createProactiveScheduler,
  buildBottomLoliSitReaction,
  buildLocalWorldEventReaction,
};
