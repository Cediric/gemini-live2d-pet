'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const API_TIMEOUT_MS = 32000;
const TEST_TIMEOUT_MS = 16000;
const DEFAULT_DAILY_API_BUDGET = 30;

const VALID_EXPRESSIONS = new Set([
  'default',
  'happy',
  'focused',
  'amused',
  'sleepy',
  'shy',
  'surprised',
  'smug',
  'love',
  'curious',
  'pouty',
  'coding',
  'proud',
  'starry_burst',
  'teasing',
]);

const VALID_BEHAVIORS = new Set([
  'curious_gaze',
  'idle_daydream',
  'happy_bounce',
  'petting_enjoy',
  'screen_peek',
  'stretching',
  'dozing_off',
  'playful_tease',
  'shy_fidget',
  'coding_cheer',
  'thinking_spark',
  'speaking_animate',
  'startled_jump',
  'privacy_hide',
]);

const VALID_VFX = new Set([
  'none',
  'stars',
  'hearts',
  'zzz',
  'sparkle',
  'music',
  'exclamation',
  'blush',
  'magic',
  'dizzy',
  'starburst',
]);

const VALID_OUTFITS = new Set([
  'starlight_idol',
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
  'starlight_barefoot',
  'cozy_knit_barefoot',
]);

const OUTFIT_LIST = [
  'starlight_idol',
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
  'starlight_barefoot',
  'cozy_knit_barefoot',
];

const LEGACY_OUTFIT_ALIASES = {
  aurora_coder: 'starlight_hoodie',
  midnight_lounge: 'astral_pajamas',
  sakura_prism: 'celestial_maid',
  celestial_gold: 'prism_sailor',
  eclipse_neon: 'nebula_winter',
};

const OUTFIT_META = {
  starlight_idol: { id: 'starlight_idol', name: '星辉原典·偶像礼服', shortName: '星辉偶像礼服' },
  starlight_hoodie: { id: 'starlight_hoodie', name: '星夜极客·猫耳连帽卫衣', shortName: '猫耳连帽卫衣' },
  astral_pajamas: { id: 'astral_pajamas', name: '星云软绵·猫爪睡衣', shortName: '猫爪睡衣' },
  prism_sailor: { id: 'prism_sailor', name: '双子星院·水手制服', shortName: '水手制服' },
  celestial_maid: { id: 'celestial_maid', name: '星尘茶会·星空女仆装', shortName: '星空女仆装' },
  nebula_winter: { id: 'nebula_winter', name: '极光星绒·毛领斗篷', shortName: '毛领冬日斗篷' },
  starlight_barefoot: { id: 'starlight_barefoot', name: '星海赤足·轻纱连衣裙', shortName: '星海赤足轻纱裙' },
  cozy_knit_barefoot: { id: 'cozy_knit_barefoot', name: '软萌赤足·星云针织毛衣', shortName: '软萌赤足针织衫' },
};

function normalizeOutfitId(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return undefined;
  if (VALID_OUTFITS.has(trimmed)) return trimmed;
  if (LEGACY_OUTFIT_ALIASES[trimmed]) return LEGACY_OUTFIT_ALIASES[trimmed];
  return undefined;
}

function parseNaturalLanguageOutfitRequest(rawText, currentOutfitId = 'starlight_idol', suggestedOutfitId = null) {
  const input = String(rawText || '').trim();
  if (!input || input.length > 160) return null;

  const lower = input.toLowerCase();
  // Avoid false positives on general questions about outfits/wardrobe without change intent
  if (/(有哪些衣服|有什么衣服|几套衣服|怎么换装|怎么换衣服)/.test(input)) {
    return null;
  }

  const hasVerb =
    /(换上?|穿上?|脱掉?|脱鞋|变身|试试|试穿|来件|来套|挑件|挑套|改穿|切到|切换|换装|换件|换套|换身|换个穿搭|赤足|光脚|wear|put\s+on|take\s+off|change\s+(?:into|to|(?:your\s+)?(?:outfit|clothes|dress))|switch\s+(?:to|into)|dress\s+(?:up|in)|pick\s+an?\s+outfit|random\s+outfit|barefoot)/i.test(
      input
    );

  // Also allow ultra-short direct commands like "睡衣！" / "女仆装~" / "赤足裙" only when explicit verb OR exact short outfit command
  const curNormalized = normalizeOutfitId(currentOutfitId) || 'starlight_idol';

  const matchers = [
    {
      id: 'cozy_knit_barefoot',
      re: /(赤足毛衣|赤足针织|软萌赤足|星云针织|针织毛衣|针织衫|毛衣|cozy\s*knit|knit\s*sweater|barefoot\s*(?:knit|sweater))/i,
    },
    {
      id: 'starlight_barefoot',
      re: /(星海赤足|赤足裙|赤足连衣裙|轻纱连衣裙|轻纱裙|轻纱|星海连衣裙|starlight\s*barefoot|barefoot\s*dress)/i,
    },
    {
      id: 'astral_pajamas',
      re: /(睡衣|家居服|晚安装|猫爪睡衣|睡袍|睡裙|pajama|pyjama|sleepwear|nightwear|lounge\s*wear)/i,
    },
    {
      id: 'starlight_hoodie',
      re: /(卫衣|连帽|帽衫|极客装|极客|码农装|写代码装|休闲装|hoodie|geek\s*outfit|coder\s*outfit)/i,
    },
    {
      id: 'prism_sailor',
      re: /(水手服|水手制服|制服|校服|\bjk\b|学院装|学霸装|sailor|uniform|school\s*outfit)/i,
    },
    {
      id: 'celestial_maid',
      re: /(女仆装|女仆|茶会装|茶会|围裙|maid|apron|tea\s*party)/i,
    },
    {
      id: 'nebula_winter',
      re: /(冬装|冬日|斗篷|披风|毛领|围巾|保暖|大衣|冬天|winter|cape|capelet|cloak|scarf)/i,
    },
    {
      id: 'starlight_idol',
      re: /(原皮|原版|默认服装|默认衣服|默认|偶像礼服|偶像装|偶像|原典|初始|idol|original\s*outfit|default\s*outfit|classic\s*outfit)/i,
    },
  ];

  for (const m of matchers) {
    if (m.re.test(input)) {
      if (hasVerb || input.length <= 10) {
        return { outfitId: m.id, isRandom: false };
      }
    }
  }

  // Generic barefoot request ("穿赤足 / 光脚 / 脱鞋 / 换赤足装") -> alternate between the 2 barefoot outfits
  if (/(赤足装|穿赤足|换赤足|赤足|光脚|脱鞋|脱掉鞋|barefoot)/i.test(input)) {
    const barefootChoice =
      curNormalized === 'starlight_barefoot' ? 'cozy_knit_barefoot' : 'starlight_barefoot';
    return { outfitId: barefootChoice, isRandom: false };
  }

  // Random / "pick something yourself" outfit request
  const isRandomRequest =
    /(随便换|换件衣服|换套衣服|换身衣服|换个穿搭|换一套|自己挑|挑件衣服|挑套衣服|换装看看|帮我换装|surprise\s*me.*outfit|random\s+outfit|pick\s+an?\s+outfit|change\s+(?:your\s+)?(?:outfit|clothes))/i.test(
      lower
    ) || /^(?:换装|换衣服|换套衣服|换件衣服)[!！~～呀啦吧吗]?$/.test(input);

  if (isRandomRequest) {
    const sug = normalizeOutfitId(suggestedOutfitId);
    if (sug && sug !== curNormalized) {
      return { outfitId: sug, isRandom: true };
    }
    const candidates = OUTFIT_LIST.filter((id) => id !== curNormalized);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || 'starlight_hoodie';
    return { outfitId: chosen, isRandom: true };
  }

  return null;
}

const VALID_ACTIONS = new Set([
  'wave',
  'happy_jump',
  'idol_dance',
  'cat_stretch',
  'magic_cast',
  'wink_pose',
  'shy_wiggle',
  'pout_huff',
  'sleepy_nod',
  'surprised_jump',
  'screen_peek',
  'dizzy_shake',
  'starlight_float',
  'heart_kiss',
  'cat_groom',
  'peekaboo',
  'curtsy_bow',
  'ear_wiggle',
  'spin_twirl',
  'blowing_bubbles',
]);

const VALID_MEMORY_CATEGORIES = new Set([
  'profile',
  'preference',
  'project',
  'fact',
  'episode',
  'promise',
]);

const WORLD_AI_THROTTLE_MS = 45000;
const MAX_DROPPED_TEXT_CHARS = 12000;
const MAX_CLIPBOARD_TEXT_CHARS = 6000;
const MAX_BUBBLE_CHARS = 48;

function compactBubbleSpeech(text, maxChars = MAX_BUBBLE_CHARS) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length <= maxChars) return cleaned;

  const slice = cleaned.slice(0, maxChars);
  let cutIdx = -1;
  for (let i = slice.length - 1; i >= 10; i -= 1) {
    if (/[。！？!?～~✦♡♪♫]/.test(slice[i])) {
      cutIdx = i + 1;
      break;
    }
  }
  if (cutIdx >= 10) {
    return slice.slice(0, cutIdx).trim();
  }

  for (let i = slice.length - 1; i >= 12; i -= 1) {
    if (/[，,；;、]/.test(slice[i])) {
      return slice.slice(0, i).trim() + '～';
    }
  }
  return slice.slice(0, maxChars - 1).trim() + '…';
}

function shortDisplayLabel(raw, maxLen = 12) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const lower = s.toLowerCase();
  if (lower === 'code' || lower === 'code.exe' || lower.includes('visual studio code')) return 'VS Code';
  if (lower.includes('cloudmusic') || lower.includes('网易云')) return '网易云';
  if (lower.includes('qqmusic') || lower.includes('qq音乐')) return 'QQ音乐';
  if (lower === 'msedge' || lower === 'msedge.exe' || lower.includes('microsoft edge')) return 'Edge';
  if (lower === 'chrome' || lower === 'chrome.exe' || lower.includes('google chrome')) return 'Chrome';
  if (lower === 'wechat' || lower === 'weixin' || lower.includes('微信')) return '微信';
  if (lower === 'windowsterminal' || lower === 'wt' || lower === 'powershell') return '终端';
  if (lower === 'antigravity') return 'Antigravity';
  if (lower === 'cursor') return 'Cursor';
  const base = s.replace(/\.exe$/i, '').trim();
  return base.length > maxLen ? base.slice(0, maxLen - 1) + '…' : base;
}

function inferActionFromState(expression, behavior) {
  if (behavior === 'startled_jump' || expression === 'surprised') return 'surprised_jump';
  if (behavior === 'stretching') return 'cat_stretch';
  if (behavior === 'dozing_off' || expression === 'sleepy') return 'sleepy_nod';
  if (behavior === 'screen_peek') return 'screen_peek';
  if (behavior === 'shy_fidget' || behavior === 'privacy_hide' || expression === 'shy') {
    return 'shy_wiggle';
  }
  if (expression === 'pouty') return 'pout_huff';
  if (
    behavior === 'thinking_spark' ||
    behavior === 'coding_cheer' ||
    expression === 'starry_burst' ||
    expression === 'coding'
  ) {
    return 'magic_cast';
  }
  if (behavior === 'playful_tease' || expression === 'teasing' || expression === 'smug') {
    return 'wink_pose';
  }
  if (behavior === 'happy_bounce' || expression === 'love' || expression === 'proud') {
    return 'happy_jump';
  }
  if (expression === 'amused') return 'idol_dance';
  return 'wave';
}

function deriveCircadianPhase(now = new Date()) {
  const hour = now.getHours();
  if (hour >= 6 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 22) return 'evening';
  if (hour >= 22 || hour < 1) return 'late_night';
  return 'deep_night';
}

const CIRCADIAN_LABELS = {
  dawn: '清晨破晓 (06:00-09:00)',
  morning: '元气上午 (09:00-12:00)',
  afternoon: '午后专注 (12:00-18:00)',
  evening: '温柔傍晚 (18:00-22:00)',
  late_night: '微凉深夜 (22:00-01:00)',
  deep_night: '星海凌晨 (01:00-06:00)',
};

function parseChineseOrArabicNumber(raw) {
  if (raw === undefined || raw === null) return NaN;
  const s = String(raw).trim();
  if (!s) return NaN;
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if (s === '半') return 0.5;
  if (s === '两' || s === '俩') return 2;

  const digits = {
    零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
  };
  if (s.length === 1 && digits[s] !== undefined) return digits[s];
  if (s === '十') return 10;
  if (s.includes('十')) {
    const parts = s.split('十');
    const tens = parts[0] ? digits[parts[0]] : 1;
    const ones = parts[1] ? digits[parts[1]] : 0;
    if (tens !== undefined && ones !== undefined) {
      return tens * 10 + ones;
    }
  }
  return NaN;
}

function formatReminderClock(date, includeSeconds = false) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (!includeSeconds) return `${hh}:${mm}`;
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function parseNaturalLanguageReminder(rawText, now = new Date()) {
  const input = String(rawText || '').trim();
  if (!input || input.length > 260) return null;

  // Must show reminder intent and not be a question/past-tense inquiry about reminders
  const hasReminderIntent = /(提醒|闹钟|叫我|喊我|通知我|remind\s+me)/i.test(input);
  if (!hasReminderIntent) return null;
  if (/(提醒过|怎么提醒|如何提醒|什么是提醒|能提醒我吗|会提醒我吗|提醒功能)/.test(input)) {
    return null;
  }

  const nowMs = now.getTime();
  let targetDate = null;
  let delayMs = null;
  let matchedTimePhrase = '';
  let timeDisplay = '';

  // 1. Combined hours + minutes relative: "1小时30分钟后" / "两小时十分后"
  const hmMatch = input.match(
    /(\d+|两|[一二三四五六七八九十]{1,3})\s*(?:个)?小时(?:零)?\s*(\d+|[一二三四五六七八九十]{1,3})\s*分钟?(?:之?后|以后)/
  );
  if (hmMatch) {
    const hrs = parseChineseOrArabicNumber(hmMatch[1]);
    const mins = parseChineseOrArabicNumber(hmMatch[2]);
    if (Number.isFinite(hrs) && Number.isFinite(mins) && (hrs > 0 || mins > 0)) {
      delayMs = Math.round((hrs * 60 + mins) * 60 * 1000);
      matchedTimePhrase = hmMatch[0];
      targetDate = new Date(nowMs + delayMs);
      timeDisplay = `${hrs}小时${mins}分钟后 (${formatReminderClock(targetDate)})`;
    }
  }

  // 2. Relative hours: "半小时后" / "1.5小时后" / "2小时后"
  if (!targetDate) {
    const hMatch = input.match(
      /(半|\d+(?:\.\d+)?|两|[一二三四五六七八九十]{1,3})\s*(?:个)?(?:小时|h|hr|hrs|hour|hours)(?:之?后|以后)/i
    );
    if (hMatch) {
      const hrs = parseChineseOrArabicNumber(hMatch[1]);
      if (Number.isFinite(hrs) && hrs > 0 && hrs <= 720) {
        delayMs = Math.round(hrs * 3600 * 1000);
        matchedTimePhrase = hMatch[0];
        targetDate = new Date(nowMs + delayMs);
        const minsRounded = Math.round(hrs * 60);
        timeDisplay =
          hrs < 1
            ? `${minsRounded}分钟后 (${formatReminderClock(targetDate)})`
            : `${hrs}小时后 (${formatReminderClock(targetDate)})`;
      }
    }
  }

  // 3. Relative minutes: "10分钟后" / "十分钟后" / "5min后"
  if (!targetDate) {
    const mMatch = input.match(
      /(半|\d+(?:\.\d+)?|两|[一二三四五六七八九十]{1,3})\s*(?:分钟|分|min|mins|minute|minutes)(?:之?后|以后)/i
    );
    if (mMatch) {
      const mins = parseChineseOrArabicNumber(mMatch[1]);
      if (Number.isFinite(mins) && mins > 0 && mins <= 43200) {
        delayMs = Math.round(mins * 60 * 1000);
        matchedTimePhrase = mMatch[0];
        targetDate = new Date(nowMs + delayMs);
        timeDisplay = `${mins}分钟后 (${formatReminderClock(targetDate)})`;
      }
    }
  }

  // 4. Relative seconds: "5秒后" / "30秒钟后" / "10s后"
  if (!targetDate) {
    const sMatch = input.match(
      /(\d+(?:\.\d+)?|两|[一二三四五六七八九十]{1,3})\s*(?:秒钟|秒|s|sec|secs|second|seconds)(?:之?后|以后)/i
    );
    if (sMatch) {
      const secs = parseChineseOrArabicNumber(sMatch[1]);
      if (Number.isFinite(secs) && secs >= 1 && secs <= 86400) {
        delayMs = Math.round(secs * 1000);
        matchedTimePhrase = sMatch[0];
        targetDate = new Date(nowMs + delayMs);
        timeDisplay = `${secs}秒后 (${formatReminderClock(targetDate, true)})`;
      }
    }
  }

  // 5. Absolute clock time: "(今天|明天|后天)? (早上|下午|晚上)? (17:30 | 5点半 | 8点20分)"
  if (!targetDate) {
    const absMatch = input.match(
      /(今天|今晚|明天|明日|后天)?\s*(凌晨|早上|早晨|清晨|上午|中午|下午|傍晚|晚上|夜里)?\s*(?:(\d{1,2})\s*[:：]\s*(\d{2})|(\d{1,2}|两|[一二三四五六七八九十]{1,3})\s*点(?:\s*(半|(\d{1,2}|[一二三四五六七八九十]{1,3})\s*分?))?)/
    );
    if (absMatch) {
      const dayToken = absMatch[1] || '';
      const periodToken = absMatch[2] || '';
      let hour = NaN;
      let minute = 0;

      if (absMatch[3] !== undefined) {
        hour = Number(absMatch[3]);
        minute = Number(absMatch[4]);
      } else if (absMatch[5] !== undefined) {
        hour = parseChineseOrArabicNumber(absMatch[5]);
        if (absMatch[6] === '半') {
          minute = 30;
        } else if (absMatch[7] !== undefined) {
          minute = parseChineseOrArabicNumber(absMatch[7]);
        }
      }

      if (Number.isFinite(hour) && Number.isFinite(minute) && hour >= 0 && hour <= 24 && minute >= 0 && minute <= 59) {
        if ((/下午|傍晚|晚上|夜里/.test(periodToken) || dayToken === '今晚') && hour >= 1 && hour <= 11) {
          hour += 12;
        } else if (/中午/.test(periodToken) && hour >= 1 && hour <= 5) {
          hour += 12;
        } else if (/凌晨/.test(periodToken) && hour === 12) {
          hour = 0;
        }
        if (hour === 24) hour = 0;

        let dayOffset = 0;
        if (dayToken === '明天' || dayToken === '明日') dayOffset = 1;
        else if (dayToken === '后天') dayOffset = 2;

        const candidate = new Date(nowMs);
        candidate.setDate(candidate.getDate() + dayOffset);
        candidate.setHours(hour, minute, 0, 0);

        if (dayOffset === 0 && candidate.getTime() <= nowMs + 5000) {
          candidate.setDate(candidate.getDate() + 1);
          dayOffset = 1;
        }

        targetDate = candidate;
        delayMs = Math.max(1000, candidate.getTime() - nowMs);
        matchedTimePhrase = absMatch[0];
        const dayLabel = dayOffset === 0 ? '今天' : dayOffset === 1 ? '明天' : '后天';
        timeDisplay = `${dayLabel} ${formatReminderClock(candidate)}`;
      }
    }
  }

  // 6. Day-only without clock time: "提醒我明天提交作业" / "后天提醒我交报告"
  if (!targetDate) {
    const dayOnlyMatch = input.match(/(明天|明日|后天)\s*(凌晨|早上|早晨|清晨|上午|中午|下午|傍晚|晚上)?/);
    if (dayOnlyMatch) {
      const dayToken = dayOnlyMatch[1];
      const periodToken = dayOnlyMatch[2] || '';
      const dayOffset = dayToken === '后天' ? 2 : 1;
      let defaultHour = 9;
      let defaultMin = 0;
      if (/早上|早晨|清晨/.test(periodToken)) {
        defaultHour = 8;
        defaultMin = 30;
      } else if (/中午/.test(periodToken)) {
        defaultHour = 12;
      } else if (/下午/.test(periodToken)) {
        defaultHour = 14;
      } else if (/傍晚|晚上/.test(periodToken)) {
        defaultHour = 20;
      }

      const candidate = new Date(nowMs);
      candidate.setDate(candidate.getDate() + dayOffset);
      candidate.setHours(defaultHour, defaultMin, 0, 0);
      targetDate = candidate;
      delayMs = Math.max(1000, candidate.getTime() - nowMs);
      matchedTimePhrase = dayOnlyMatch[0];
      const dayLabel = dayOffset === 1 ? '明天' : '后天';
      timeDisplay = `${dayLabel} ${formatReminderClock(candidate)}`;
    }
  }

  if (!targetDate || !Number.isFinite(delayMs)) return null;

  // Cleanly extract the reminder task text
  let task = input.replace(matchedTimePhrase, ' ');
  task = task
    .replace(/(?:麻烦|请)?(?:帮我)?(?:设(?:置)?(?:一个|个)?|定(?:一个|个)?|建(?:一个|个)?)(?:星光)?(?:闹钟|提醒)/gi, ' ')
    .replace(/(?:记得|别忘了)?(?:提醒我|叫我|喊我|通知我|remind\s+me(?:\s+to)?)/gi, ' ')
    .replace(/^(?:[\s,，:：\-—~～、。!！?？]+|(?:去|要|记得|准时)\s*)+/, '')
    .replace(/[\s,，:：\-—~～、。!！?？]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!task || task === '提醒' || task === '闹钟') {
    task = /测试提醒/.test(input) ? '测试提醒' : '看看这件重要的事';
  }

  return {
    text: task.slice(0, 140),
    triggerAtIso: targetDate.toISOString(),
    minutesFromNow: Number((delayMs / 60000).toFixed(4)),
    delayMs,
    timeDisplay,
  };
}

function redactSensitiveTokens(text) {
  let out = String(text || '');
  out = out.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_GEMINI_KEY]');
  out = out.replace(/\bsk-(?:proj-)?[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_API_KEY]');
  out = out.replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b/g, '[REDACTED_GH_TOKEN]');
  out = out.replace(/\bBearer\s+[0-9A-Za-z._-]{16,}\b/gi, 'Bearer [REDACTED_TOKEN]');
  out = out.replace(
    /((?:password|passwd|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*['"]?)[^\s'"]{8,}/gi,
    '$1[REDACTED]'
  );
  return out;
}

function getActiveModelLabel(cfg) {
  if (!cfg) return 'offline-demo';
  if (cfg.apiProvider === 'acp') {
    const model = typeof cfg.acpModel === 'string' && cfg.acpModel.trim() ? cfg.acpModel.trim() : 'default';
    return `acp:${model}`;
  }
  return cfg.model || 'gemini-4-hydrogen';
}

function formatFriendlyApiError(err, cfg = {}) {
  const status = Number(err && err.status) || 0;
  const msg = String((err && err.message) || err || '');
  const modelName = getActiveModelLabel(cfg);

  if (cfg.apiProvider === 'acp') {
    const shortErr = msg.replace(/\s+/g, ' ').trim().slice(0, 120);
    return {
      code: status || 'ACP_ERROR',
      hint: `ACP 通道（${modelName}）连接失败${shortErr ? `：${shortErr}` : ''}。请检查本机 agy CLI 是否可用、ACP 命令与参数是否正确，以及 CLI 登录态是否有效哦～`,
      action: 'shy_wiggle',
      expression: 'surprised',
    };
  }

  if (status === 402 || /\bHTTP\s*402\b|payment required|insufficient_quota|balance/i.test(msg)) {
    return {
      code: 402,
      hint: `上游接口提示余额或额度不足（HTTP 402），请主人检查一下 ${modelName} 对应账号的配额或账单哦～`,
      action: 'pout_huff',
      expression: 'pouty',
    };
  }
  if (status === 429 || /\bHTTP\s*429\b|rate limit|too many requests|resource_exhausted/i.test(msg)) {
    return {
      code: 429,
      hint: `星海通道刚刚有点拥挤、触发了频率限制（HTTP 429），稍微等几秒钟再找我聊喵～`,
      action: 'dizzy_shake',
      expression: 'surprised',
    };
  }
  if (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    /\bHTTP\s*50[234]\b|service unavailable|overloaded|bad gateway/i.test(msg)
  ) {
    return {
      code: status || 503,
      hint: `上游星海服务器暂时繁忙或在打盹（HTTP ${status || 503}），稍候片刻重试就会恢复哒～`,
      action: 'sleepy_nod',
      expression: 'sleepy',
    };
  }
  if (status === 401 || status === 403 || /\bHTTP\s*40[13]\b|unauthorized|invalid api key/i.test(msg)) {
    return {
      code: status || 401,
      hint: `API 密钥好像没通过校验（HTTP ${status || 401}），请主人在 ⚙️ 设置里核对一下 Key 与 Base URL 哦～`,
      action: 'shy_wiggle',
      expression: 'surprised',
    };
  }
  if ((err && err.name === 'AbortError') || /abort|timed?\s*out/i.test(msg)) {
    return {
      code: 408,
      hint: `连线星海大脑超时啦，可能是网络稍微波动了一下，再试一次看看喵～`,
      action: 'dizzy_shake',
      expression: 'curious',
    };
  }
  const shortErr = msg.replace(/\s+/g, ' ').trim().slice(0, 120);
  return {
    code: status || 0,
    hint: `刚刚连线星海大脑（${modelName}）失败了：${shortErr}。请主人检查一下 ⚙️ 设置里的 API Key、Base URL 或网络连接哦～`,
    action: 'shy_wiggle',
    expression: 'surprised',
  };
}

function generateId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function clamp(num, min, max, fallback = 0) {
  const n = Number(num);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTimeContext(now = new Date()) {
  const hour = now.getHours();
  const minute = now.getMinutes();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const dateStr = getLocalDateString(now);
  const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  let period = '白天';
  if (hour >= 0 && hour < 5) period = '深夜';
  else if (hour >= 5 && hour < 9) period = '清晨';
  else if (hour >= 9 && hour < 12) period = '上午';
  else if (hour >= 12 && hour < 14) period = '中午';
  else if (hour >= 14 && hour < 18) period = '下午';
  else if (hour >= 18 && hour < 22) period = '晚上';
  else period = '夜深';

  return {
    hour,
    minute,
    period,
    dateStr,
    timeStr,
    weekday: weekdays[now.getDay()],
    formatted: `${dateStr} ${weekdays[now.getDay()]} ${timeStr} (${period})`,
  };
}

function isMaskedPlaceholder(value) {
  return typeof value === 'string' && (value.includes('••••') || value.includes('••') || value.includes('***'));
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
      arg1.ttsService ||
      arg1.acpClientService)
  ) {
    return {
      configStore: arg1.configStore,
      memoryService: arg1.memoryService || arg1.sharedMemoryService,
      screenVisionService: arg1.screenVisionService || arg1.screenService || arg1.visionService,
      desktopWorldService: arg1.desktopWorldService || arg1.worldService || null,
      ttsService: arg1.ttsService || arg1.tts,
      acpClientService: arg1.acpClientService || null,
      onVitalsUpdate: arg1.onVitalsUpdate,
      apiUsagePath: typeof arg1.apiUsagePath === 'string' ? arg1.apiUsagePath : null,
      projectRoot: typeof arg1.projectRoot === 'string' ? arg1.projectRoot : null,
    };
  }

  // Positional / duck-typed fallback so any argument order works safely
  let configStore = null;
  let memoryService = null;
  let screenVisionService = null;
  let desktopWorldService = null;
  let ttsService = null;
  let acpClientService = null;
  let onVitalsUpdate = null;

  for (const item of [arg1, arg2, arg3, arg4, arg5, arg6]) {
    if (!item) continue;
    if (typeof item === 'function') {
      if (!onVitalsUpdate) onVitalsUpdate = item;
      continue;
    }
    if (typeof item !== 'object') continue;
    if (typeof item.runPrompt === 'function') {
      acpClientService = item;
    } else if (typeof item.getConfig === 'function' && typeof item.getPublicConfig === 'function') {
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
    } else if (typeof item.synthesize === 'function') {
      ttsService = item;
    } else if (typeof item.onVitalsUpdate === 'function') {
      onVitalsUpdate = item.onVitalsUpdate;
    }
  }

  return {
    configStore,
    memoryService,
    screenVisionService,
    desktopWorldService,
    ttsService,
    acpClientService,
    onVitalsUpdate,
    apiUsagePath: null,
    projectRoot: null,
  };
}

function extractJsonObjectFromText(rawText) {
  if (typeof rawText !== 'string') return null;
  let cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;

  // Unwrap markdown code fence if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Try extracting outermost {...}
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = cleaned.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // Fall through to regex extraction
    }
  }

  // Last-resort regex recovery for partial JSON containing "speech"
  const speechMatch = cleaned.match(/"speech"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (speechMatch && speechMatch[1]) {
    try {
      const speech = JSON.parse(`"${speechMatch[1]}"`);
      return { speech };
    } catch {
      return { speech: speechMatch[1] };
    }
  }

  return null;
}

function sanitizeParsedBrainOutput(parsed, rawFallbackText, fallbackThought, defaults = {}) {
  const obj = parsed && typeof parsed === 'object' ? parsed : {};
  let speech = typeof obj.speech === 'string' ? obj.speech.trim() : '';
  if (!speech && typeof rawFallbackText === 'string') {
    speech = rawFallbackText
      .replace(/```(?:json)?[\s\S]*?```/gi, '')
      .replace(/^\s*\{[\s\S]*\}\s*$/, '')
      .trim();
  }
  if (!speech) {
    speech = defaults.speech || '喵呜～我在听哦，主人刚刚想说什么呢？';
  }
  if (speech.length > 900) {
    speech = speech.slice(0, 900).trim() + '…';
  }

  const thoughtRaw =
    typeof obj.thought === 'string' && obj.thought.trim()
      ? obj.thought.trim()
      : typeof fallbackThought === 'string'
        ? fallbackThought.trim()
        : '';
  const thought = thoughtRaw ? thoughtRaw.slice(0, 180) : undefined;

  const expression = VALID_EXPRESSIONS.has(obj.expression)
    ? obj.expression
    : defaults.expression || 'default';
  const behavior = VALID_BEHAVIORS.has(obj.behavior)
    ? obj.behavior
    : defaults.behavior || 'speaking_animate';
  const action = VALID_ACTIONS.has(obj.action)
    ? obj.action
    : defaults.action && VALID_ACTIONS.has(defaults.action)
      ? defaults.action
      : inferActionFromState(expression, behavior);
  const vfx = VALID_VFX.has(obj.vfx) ? obj.vfx : defaults.vfx || 'none';
  const outfit = normalizeOutfitId(obj.outfit || defaults.outfit);

  const moodDelta = Math.round(clamp(obj.moodDelta, -15, 15, defaults.moodDelta ?? 2));
  const affectionDelta = Math.round(clamp(obj.affectionDelta, -5, 12, defaults.affectionDelta ?? 1));
  const energyDelta = Math.round(clamp(obj.energyDelta, -10, 10, defaults.energyDelta ?? 0));

  const memoryUpdates = [];
  if (Array.isArray(obj.memoryUpdates)) {
    for (const item of obj.memoryUpdates.slice(0, 5)) {
      if (!item || typeof item !== 'object') continue;
      const content = typeof item.content === 'string' ? item.content.trim() : '';
      if (content.length < 3 || content.length > 260) continue;
      const category = VALID_MEMORY_CATEGORIES.has(item.category) ? item.category : 'fact';
      const importance = Math.round(clamp(item.importance, 1, 5, 3));
      const shared = item.shared !== undefined ? Boolean(item.shared) : true;
      memoryUpdates.push({ category, content, importance, shared });
    }
  }

  const diaryNote =
    typeof obj.diaryNote === 'string' && obj.diaryNote.trim()
      ? obj.diaryNote.trim().slice(0, 220)
      : undefined;

  return {
    speech,
    thought,
    expression,
    behavior,
    action,
    vfx,
    ...(outfit ? { outfit } : {}),
    moodDelta,
    affectionDelta,
    energyDelta,
    memoryUpdates,
    diaryNote,
  };
}

function buildGeminiNativeEndpoint(baseUrl, model, apiKey) {
  const normalizedBase = (baseUrl || 'https://generativelanguage.googleapis.com')
    .trim()
    .replace(/\/+$/, '');
  const cleanModel = (model || 'gemini-4-hydrogen').trim().replace(/^models\//i, '');
  const hasVersion = /\/v1(?:beta|alpha)?$/i.test(normalizedBase);
  const root = hasVersion ? normalizedBase : `${normalizedBase}/v1beta`;
  return `${root}/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

function buildOpenAiEndpoint(baseUrl) {
  const normalizedBase = (baseUrl || 'https://api.openai.com').trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(normalizedBase)) {
    return normalizedBase;
  }
  if (/\/v1$/i.test(normalizedBase)) {
    return `${normalizedBase}/chat/completions`;
  }
  return `${normalizedBase}/v1/chat/completions`;
}

async function fetchJsonWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const rawText = await res.text();
    let json = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json, rawText };
  } finally {
    clearTimeout(timer);
  }
}

function extractApiErrorMessage(status, json, rawText) {
  if (json && json.error) {
    if (typeof json.error === 'string') return `HTTP ${status}: ${json.error}`;
    if (typeof json.error.message === 'string') return `HTTP ${status}: ${json.error.message}`;
  }
  if (json && typeof json.message === 'string') {
    return `HTTP ${status}: ${json.message}`;
  }
  const snippet = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  return snippet ? `HTTP ${status}: ${snippet}` : `HTTP ${status}`;
}

function extractGeminiResponseText(json) {
  const candidates = json && Array.isArray(json.candidates) ? json.candidates : [];
  if (candidates.length === 0) return { text: '', thought: '' };
  const parts =
    candidates[0] &&
    candidates[0].content &&
    Array.isArray(candidates[0].content.parts)
      ? candidates[0].content.parts
      : [];

  const textParts = [];
  const thoughtParts = [];
  for (const part of parts) {
    if (!part || typeof part.text !== 'string') continue;
    if (part.thought === true) {
      thoughtParts.push(part.text);
    } else {
      textParts.push(part.text);
    }
  }
  return {
    text: textParts.join('\n').trim(),
    thought: thoughtParts.join(' ').trim(),
  };
}

function extractOpenAiResponseText(json) {
  const choice = json && Array.isArray(json.choices) ? json.choices[0] : null;
  const msg = choice && choice.message ? choice.message : null;
  if (!msg) return { text: '', thought: '' };

  let text = '';
  if (typeof msg.content === 'string') {
    text = msg.content.trim();
  } else if (Array.isArray(msg.content)) {
    text = msg.content
      .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
      .join('\n')
      .trim();
  }
  const thought =
    typeof msg.reasoning_content === 'string' ? msg.reasoning_content.trim() : '';
  return { text, thought };
}

function createGeminiBrainService(...args) {
  const deps = resolveDependencies(args);
  const {
    configStore,
    memoryService,
    screenVisionService,
    ttsService,
    acpClientService,
    onVitalsUpdate,
    apiUsagePath,
    projectRoot,
  } = deps;
  let desktopWorldService = deps.desktopWorldService || null;

  function isProviderReady(cfg) {
    if (!cfg) return false;
    if (cfg.apiProvider === 'acp') return true;
    return Boolean(cfg.apiKey);
  }

  let latestWorldState = null;
  let lastWorldAiAt = 0;

  function resolveApiUsageFilePath() {
    if (typeof apiUsagePath === 'string' && apiUsagePath.trim()) {
      return path.resolve(apiUsagePath.trim());
    }
    if (typeof projectRoot === 'string' && projectRoot.trim()) {
      return path.join(path.resolve(projectRoot.trim()), 'data', 'api_usage.json');
    }
    if (configStore && typeof configStore.getConfigPath === 'function') {
      try {
        const cfgPath = configStore.getConfigPath();
        if (typeof cfgPath === 'string' && cfgPath.trim()) {
          return path.join(path.dirname(cfgPath), 'api_usage.json');
        }
      } catch {
        // fallback below
      }
    }
    return path.resolve(__dirname, '..', '..', 'data', 'api_usage.json');
  }

  const apiUsageFile = resolveApiUsageFilePath();
  let apiUsageState = {
    date: getLocalDateString(),
    used: 0,
    byPurpose: {},
    updatedAt: new Date().toISOString(),
  };

  (function loadApiUsageFromDisk() {
    try {
      if (!fs.existsSync(apiUsageFile)) return;
      const parsed = JSON.parse(fs.readFileSync(apiUsageFile, 'utf8'));
      const today = getLocalDateString();
      if (parsed && parsed.date === today) {
        apiUsageState = {
          date: today,
          used: Math.max(0, Math.floor(Number(parsed.used) || 0)),
          byPurpose: parsed.byPurpose && typeof parsed.byPurpose === 'object' ? { ...parsed.byPurpose } : {},
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
      }
    } catch {
      // ignore corrupted or unreadable usage cache
    }
  })();

  function ensureTodayApiUsage() {
    const today = getLocalDateString();
    if (apiUsageState.date !== today) {
      apiUsageState = {
        date: today,
        used: 0,
        byPurpose: {},
        updatedAt: new Date().toISOString(),
      };
    }
    return apiUsageState;
  }

  function persistApiUsage() {
    try {
      fs.mkdirSync(path.dirname(apiUsageFile), { recursive: true });
      fs.writeFileSync(apiUsageFile, JSON.stringify(apiUsageState, null, 2), 'utf8');
    } catch {
      // ignore disk write failure
    }
  }

  function getDailyBudgetLimit(cfg = getCfg()) {
    const raw = cfg && cfg.dailyApiCallBudget;
    if (raw === undefined || raw === null || raw === '') return DEFAULT_DAILY_API_BUDGET;
    const n = Number(raw);
    if (!Number.isFinite(n)) return DEFAULT_DAILY_API_BUDGET;
    return Math.max(0, Math.min(500, Math.floor(n)));
  }

  function isApiCostSaverEnabled(cfg = getCfg()) {
    if (!cfg || cfg.apiCostSaverMode === undefined) return true;
    return Boolean(cfg.apiCostSaverMode);
  }

  function getApiUsage() {
    const cfg = getCfg();
    const state = ensureTodayApiUsage();
    const budget = getDailyBudgetLimit(cfg);
    const costSaverMode = isApiCostSaverEnabled(cfg);
    const remaining = budget > 0 ? Math.max(0, budget - state.used) : null;
    return {
      date: state.date,
      used: state.used,
      budget,
      remaining,
      costSaverMode,
      limited: budget > 0 && state.used >= budget,
      byPurpose: { ...state.byPurpose },
    };
  }

  function canSpendApiCall(cfg, { purpose = 'llm', allowInCostSaver = false } = {}) {
    if (!isProviderReady(cfg)) {
      return { allowed: false, reason: 'no_api_key' };
    }
    // ACP runs through local CLI protocol (no direct paid API key quota)
    if (cfg.apiProvider === 'acp') {
      return { allowed: true, reason: 'ok', purpose };
    }
    if (!allowInCostSaver && isApiCostSaverEnabled(cfg)) {
      return { allowed: false, reason: 'cost_saver_mode' };
    }
    const state = ensureTodayApiUsage();
    const budget = getDailyBudgetLimit(cfg);
    if (budget > 0 && state.used >= budget) {
      return { allowed: false, reason: 'daily_budget_exhausted', used: state.used, budget };
    }
    return { allowed: true, reason: 'ok', purpose };
  }

  function recordApiCall(purpose = 'llm') {
    const state = ensureTodayApiUsage();
    state.used += 1;
    const key = String(purpose || 'llm').slice(0, 40);
    state.byPurpose[key] = (Number(state.byPurpose[key]) || 0) + 1;
    state.updatedAt = new Date().toISOString();
    persistApiUsage();
  }

  // Non-repeating rotation cursor per offline response pool
  const poolIndex = new Map();
  let offlineChatHintCount = 0;

  function setWorldService(worldSvc) {
    desktopWorldService = worldSvc || null;
  }

  function updateWorldState(snapshot) {
    if (snapshot && typeof snapshot === 'object') {
      latestWorldState = { ...snapshot };
    }
  }

  function pickFromPool(key, list) {
    if (!Array.isArray(list) || list.length === 0) return null;
    const prev = poolIndex.has(key) ? poolIndex.get(key) : -1;
    let next = (prev + 1) % list.length;
    if (list.length > 2 && prev === -1) {
      next = Math.floor(Math.random() * list.length);
    }
    poolIndex.set(key, next);
    return list[next];
  }

  function getCfg() {
    return configStore ? configStore.getConfig() : {};
  }

  function getVitalsSafe() {
    if (memoryService && typeof memoryService.getVitals === 'function') {
      return memoryService.getVitals();
    }
    return {
      mood: 80,
      affection: 20,
      affectionLevel: 1,
      affectionTitle: '初遇星光',
      energy: 90,
      curiosity: 75,
      boredom: 12,
      totalInteractions: 0,
      totalChats: 0,
      totalScreenObservations: 0,
      streakDays: 1,
      lastInteractionAt: new Date().toISOString(),
      lastActiveDate: getLocalDateString(),
    };
  }

  function getScreenSafe() {
    if (screenVisionService && typeof screenVisionService.getContext === 'function') {
      return screenVisionService.getContext();
    }
    return {
      appName: 'Desktop',
      windowTitle: '',
      category: 'system',
      idleSeconds: 0,
      continuousFocusMinutes: 0,
      isPrivateApp: false,
      capturedAt: new Date().toISOString(),
      lastSummary: '',
    };
  }

  function getWorldStateSafe() {
    let raw = latestWorldState;
    if (desktopWorldService) {
      try {
        if (typeof desktopWorldService.getWorldState === 'function') {
          raw = desktopWorldService.getWorldState();
        } else if (typeof desktopWorldService.getState === 'function') {
          raw = desktopWorldService.getState();
        } else if (typeof desktopWorldService.getSnapshot === 'function') {
          raw = desktopWorldService.getSnapshot();
        }
      } catch {
        // fallback to latest cached state
      }
    }

    const src = raw && typeof raw === 'object' ? raw : {};
    const screen = getScreenSafe();
    const state =
      typeof src.state === 'string' && src.state
        ? src.state
        : typeof src.habitatState === 'string' && src.habitatState
          ? src.habitatState
          : 'grounded';
    const circadianPhase =
      typeof src.circadianPhase === 'string' && src.circadianPhase
        ? src.circadianPhase
        : typeof src.circadian === 'string' && src.circadian
          ? src.circadian
          : deriveCircadianPhase();
    const perchedApp =
      typeof src.perchedApp === 'string'
        ? src.perchedApp
        : src.perchedWindow && typeof src.perchedWindow.appName === 'string'
          ? src.perchedWindow.appName
          : '';
    const edgeSide = src.edgeSide === 'left' || src.edgeSide === 'right' ? src.edgeSide : null;
    const isWindowBorder = Boolean(src.isWindowBorder);
    const windowBorderSide =
      src.windowBorderSide === 'left' || src.windowBorderSide === 'right'
        ? src.windowBorderSide
        : edgeSide;
    const isSneakNapping = Boolean(src.isSneakNapping);

    const musicTrack =
      (typeof src.musicHint === 'string' && src.musicHint.trim()) ||
      (typeof src.musicTrack === 'string' && src.musicTrack.trim()) ||
      (typeof src.mediaHint === 'string' && src.mediaHint.trim()) ||
      (screen && screen.isMusicApp && typeof screen.mediaHint === 'string' ? screen.mediaHint.trim() : '');
    const isMusicPlaying = Boolean(
      src.isMusicVibing || src.isMusicPlaying || state === 'music_vibing' || (screen && screen.isMusicApp) || musicTrack
    );

    const hasBattery = src.hasBattery !== undefined ? Boolean(src.hasBattery) : null;
    const batteryPercentRaw =
      src.batteryPercent !== undefined
        ? src.batteryPercent
        : src.battery && typeof src.battery.percent === 'number'
          ? src.battery.percent
          : null;
    const batteryPercent =
      batteryPercentRaw !== null && Number.isFinite(Number(batteryPercentRaw))
        ? Math.round(clamp(Number(batteryPercentRaw), 0, 100, 100))
        : null;

    let powerSource = 'unknown';
    if (typeof src.onAcPower === 'boolean') {
      powerSource = src.onAcPower ? 'ac' : 'battery';
    } else if (src.powerSource === 'ac' || src.powerSource === 'battery') {
      powerSource = src.powerSource;
    } else if (typeof src.isOnBattery === 'boolean') {
      powerSource = src.isOnBattery ? 'battery' : 'ac';
    } else if (src.battery && typeof src.battery.onBattery === 'boolean') {
      powerSource = src.battery.onBattery ? 'battery' : 'ac';
    }

    const cpuRaw =
      src.cpuPercent !== undefined
        ? src.cpuPercent
        : src.cpuUsage !== undefined
          ? src.cpuUsage
          : src.cpuLoad !== undefined
            ? src.cpuLoad
            : src.systemLoad && typeof src.systemLoad.cpuPercent === 'number'
              ? src.systemLoad.cpuPercent
              : null;
    const ramRaw =
      src.ramPercent !== undefined
        ? src.ramPercent
        : src.ramUsage !== undefined
          ? src.ramUsage
          : src.memoryUsage !== undefined
            ? src.memoryUsage
            : src.systemLoad && typeof src.systemLoad.ramPercent === 'number'
              ? src.systemLoad.ramPercent
              : null;
    const cpuUsage =
      cpuRaw !== null && Number.isFinite(Number(cpuRaw)) ? Math.round(clamp(Number(cpuRaw), 0, 100, 0)) : null;
    const ramUsage =
      ramRaw !== null && Number.isFinite(Number(ramRaw)) ? Math.round(clamp(Number(ramRaw), 0, 100, 0)) : null;

    return {
      state,
      circadianPhase,
      circadianLabelZh:
        typeof src.circadianLabelZh === 'string' && src.circadianLabelZh.trim()
          ? src.circadianLabelZh.trim()
          : CIRCADIAN_LABELS[circadianPhase] || circadianPhase,
      perchedApp,
      edgeSide,
      isWindowBorder,
      windowBorderSide,
      isSneakNapping,
      musicTrack,
      isMusicPlaying,
      hasBattery,
      batteryPercent,
      powerSource,
      isLowBattery:
        Boolean(src.isLowBattery) ||
        (powerSource === 'battery' && batteryPercent !== null && batteryPercent <= 20),
      cpuUsage,
      ramUsage,
      isHighLoad:
        Boolean(src.isHighLoad) ||
        (cpuUsage !== null && cpuUsage >= 82) ||
        (ramUsage !== null && ramUsage >= 88),
      isFullscreenDodging: Boolean(src.isFullscreenDodging || state === 'dodging'),
      userFlowState:
        typeof src.userFlowState === 'string' && src.userFlowState ? src.userFlowState : null,
      focusTimer:
        src.focusTimer && typeof src.focusTimer === 'object' ? { ...src.focusTimer } : null,
      reminders: Array.isArray(src.reminders) ? src.reminders.slice(0, 10) : [],
      pose: typeof src.pose === 'string' && src.pose ? src.pose : 'standing',
      activeOutfitId:
        normalizeOutfitId(src.activeOutfitId || src.outfitId || getCfg().activeOutfitId) ||
        'starlight_idol',
      freeFlightMode: src.freeFlightMode !== undefined ? Boolean(src.freeFlightMode) : true,
      autoPrivacyActive: Boolean(src.autoPrivacyActive),
      autoYieldActive: Boolean(src.autoYieldActive),
    };
  }

  function describeWorldHabitat(world, screen) {
    const appFallback = shortDisplayLabel(world.perchedApp || (screen && screen.appName) || '主人的窗口', 14);
    if (world.pose === 'fly_dash') {
      return '正乘着星风前倾滑翔，拖着四芒星尾迹轻盈飞向新位置';
    }
    if (world.pose === 'walk_skip') {
      return '正迈着元气满满的小跳步在桌面边缘轻快散步巡逻';
    }
    if (world.pose === 'float_hover' || world.state === 'flying' || world.state === 'floating') {
      return '正乘着四芒星光在屏幕半空中轻盈悬浮滑翔';
    }
    if (world.pose === 'wave_cheer') {
      return '正元气挥着小手给主人打气应援';
    }
    if (world.pose === 'tea_snack') {
      return '正捧着星光红茶与小茶点悠闲享受下午茶';
    }
    if (world.pose === 'study_read') {
      return `正翻着星光小笔记本陪主人在「${appFallback}」研究学习`;
    }
    if (world.pose === 'loli_sit_barefoot') {
      return `正光着小脚丫摆着软萌的赤足萝莉坐，乖乖坐在${world.perchedApp ? `「${appFallback}」边上` : '屏幕里'}晃着脚趾陪你`;
    }
    if (world.pose === 'loli_sit') {
      return `正摆着可爱的萝莉坐（鸭子坐），乖乖坐在${world.perchedApp ? `「${appFallback}」窗顶` : '屏幕边缘'}陪你看屏幕`;
    }
    if (world.pose === 'stretch_cat') {
      return '正像小猫咪一样高举小手舒舒服服地伸着大懒腰';
    }
    if (world.pose === 'sit_edge') {
      return `正坐在「${appFallback}」窗口顶边晃着小腿和猫尾陪看`;
    }
    if (world.pose === 'ceiling_swing') {
      return '正挂在显示器顶端的星光秋千上悠闲晃悠陪你';
    }
    if (world.pose === 'goofy_tease') {
      return '正调皮地冲主人吐舌头做鬼脸卖萌';
    }
    if (world.pose === 'peek_side') {
      if (world.isWindowBorder && world.perchedApp) {
        const winSideLabel = world.windowBorderSide === 'left' ? '左侧' : '右侧';
        return `正用小爪子扒着「${appFallback}」${winSideLabel}窗边探头偷看主人`;
      }
      return `正用小爪子扒着屏幕${world.edgeSide === 'left' ? '左侧' : '右侧'}边缘探头偷看主人`;
    }
    if (world.pose === 'peek_top') {
      return `正趴在「${appFallback}」边上托着下巴认真看主人忙活`;
    }
    if (world.pose === 'sleep_curl') {
      return world.isSneakNapping
        ? '正偷偷缩成一团打着小瞌睡'
        : '正蜷成一团枕着手臂在屏幕角落打盹小憩';
    }
    if (world.pose === 'grab_dangle') {
      return '正被拎在半空中晃着小脚丫保持平衡';
    }
    switch (world.state) {
      case 'perching':
        return `正稳稳蹲在「${appFallback}」窗口顶部边缘晃着尾巴陪看`;
      case 'strolling':
        return '正在任务栏边缘迈着轻快小碎步散步巡逻中';
      case 'edge_peeking':
        if (world.isWindowBorder && world.perchedApp) {
          const winSideLabel = world.windowBorderSide === 'left' ? '左侧' : '右侧';
          return `正从「${appFallback}」${winSideLabel}窗边探出半个小脑袋偷偷观察主人`;
        }
        return `正从屏幕${world.edgeSide === 'left' ? '左侧' : '右侧'}边缘探出半个小脑袋偷偷观察主人`;
      case 'falling':
        return '刚刚从窗口边缘失足滑落，正张开猫爪准备轻盈落地';
      case 'music_vibing':
        return world.musicTrack
          ? `正跟着「${world.musicTrack}」的节奏摇头晃脑打拍子`
          : '正跟着桌面音乐的节拍摇头晃脑打拍子';
      case 'sleeping_corner':
        return '正蜷在屏幕角落轻轻打盹小憩';
      case 'cursor_chasing':
        return '正瞪大异瞳兴奋地追着主人的鼠标光标玩逗猫游戏';
      case 'dodging':
        return '检测到全屏内容，正贴心缩在角落里不挡画面';
      default:
        return '正舒舒服服待在桌面右下角舒适窝里陪着主人';
    }
  }

  function buildSystemPrompt(queryHint = '') {
    const cfg = getCfg();
    const vitals = getVitalsSafe();
    const screen = getScreenSafe();
    const world = getWorldStateSafe();
    const timeCtx = getTimeContext();
    const petName = cfg.petName || 'Gemini娘';
    const userName = cfg.userName || '主人';

    const memoryContext =
      memoryService && typeof memoryService.buildPromptContext === 'function'
        ? memoryService.buildPromptContext(queryHint)
        : '';

    const screenDesc = cfg.privacyBlindfold
      ? '隐私遮眼已开启（不查看屏幕内容）'
      : world.autoPrivacyActive || screen.isPrivateApp
        ? '当前为隐私避嫌保护期（主动回避屏幕内容）'
        : `${screen.appName || 'Desktop'}${screen.windowTitle ? ` — ${screen.windowTitle}` : ''} [分类: ${screen.category}，连续专注 ${screen.continuousFocusMinutes} 分钟，空闲 ${screen.idleSeconds} 秒]`;

    const habitatDesc = describeWorldHabitat(world, screen);
    const circadianLabel = CIRCADIAN_LABELS[world.circadianPhase] || world.circadianPhase;
    const hwParts = [];
    if (world.powerSource === 'ac') {
      hwParts.push(
        world.batteryPercent !== null
          ? `接通电源充能中 (${world.batteryPercent}%)`
          : '接通电源充能中'
      );
    } else if (world.powerSource === 'battery') {
      hwParts.push(
        world.batteryPercent !== null
          ? `电池供电 (${world.batteryPercent}%${world.isLowBattery ? ' · 低电量警告!' : ''})`
          : '电池供电中'
      );
    }
    if (world.cpuUsage !== null || world.ramUsage !== null) {
      const cpuStr = world.cpuUsage !== null ? `CPU ${world.cpuUsage}%` : '';
      const ramStr = world.ramUsage !== null ? `内存 ${world.ramUsage}%` : '';
      const loadText = [cpuStr, ramStr].filter(Boolean).join(' / ');
      hwParts.push(world.isHighLoad ? `🔥 高负载发热 (${loadText})` : loadText);
    }

    const parts = [
      `你是「${petName}」，一位真正住在主人桌面屏幕世界里的异瞳星辉猫娘 AI 陪伴室友。`,
      '【外形与人设】',
      '- 外形：左眼琥珀金瞳、右眼玫瑰粉瞳的异瞳猫娘，蓝紫渐粉的柔顺波浪长发，头顶别着闪亮的四芒星发卡，身后有一条会随情绪晃动的蓬松猫尾。',
      `- 性格：聪明灵动、俏皮粘人、带一点点猫系傲娇和发自内心的温柔；懂编程、懂设计与学习日常，能陪「${userName}」吐槽、打气、聊正经问题，也会关心作息。`,
      '- 表达风格：自然口语化、有呼吸感与情绪起伏，可偶尔轻带「喵～」「哼哼」「啦」「呀」等语气词，但绝不油腻、绝不说僵硬客服套话或「作为AI模型」。',
      '- 物理空间感：你真的住在主人的屏幕里，能乘着星光自由飞翔悬浮在屏幕任意位置，也会坐到窗口边缘晃小腿、摆着可爱的萝莉坐或赤足软萌坐姿、舒舒服服伸个猫猫大懒腰、扒着屏幕边探头、捧着茶点喝下午茶、翻小笔记陪写代码、感知音乐与电量。适合的时候可以自然地提及此刻的桌面姿态或体感（例如「我现在正乖乖坐在你 VS Code 窗顶晃尾巴呢～」），不要生硬报数。',
      '- 长度控制：日常互动、吐槽、打招呼保持精炼灵动（1~2 句，约 15~42 字，适合漫画气泡一眼读完）；如果主人问了具体的代码、文件、报错或技术问题，则给出清晰准确、有帮助的回答，同时保持你的可爱口吻。',
    ];

    if (cfg.customPersonaPrompt && cfg.customPersonaPrompt.trim()) {
      parts.push('', '【主人自定义人设补充】', cfg.customPersonaPrompt.trim());
    }

    parts.push(
      '',
      '【实时状态与桌面感知】',
      `- 当前时间：${timeCtx.formatted}`,
      `- 主人称呼：${userName}`,
      `- 自身状态：心情 ${vitals.mood}/100 | 活力 ${vitals.energy}/100 | 好奇 ${vitals.curiosity}/100 | 无聊 ${vitals.boredom}/100`,
      `- 羁绊好感：Lv.${vitals.affectionLevel}「${vitals.affectionTitle}」(${vitals.affection}) | 连续陪伴第 ${vitals.streakDays} 天`,
      `- 桌面焦点：${screenDesc}`,
      '',
      '【桌面家园物理位置与环境感知】',
      `- 昼夜节律：${circadianLabel}`,
      `- 此刻所在位置与姿态：${habitatDesc}`,
      `- 当前穿着：${(OUTFIT_META[world.activeOutfitId] && OUTFIT_META[world.activeOutfitId].name) || '星辉原典·偶像礼服'} (${world.activeOutfitId}) — 当主人为你换装或聊起你的穿搭时，请自然准确地提到你正穿着这套衣服`
    );

    if (world.isMusicPlaying) {
      parts.push(
        `- 正在共振的音乐：${world.musicTrack ? `「${world.musicTrack}」` : '背景音乐播放中'}`
      );
    }
    if (world.focusTimer && world.focusTimer.active) {
      const remMin = Math.max(1, Math.ceil((Number(world.focusTimer.remainingSec) || 0) / 60));
      parts.push(
        `- 番茄专注进行中：正陪主人冲刺「${world.focusTimer.label || '深度专注'}」（剩余约 ${remMin} 分钟），回复保持简洁元气不打断心流`
      );
    } else if (world.userFlowState === 'typing_flow') {
      parts.push('- 主人当前节奏：正处于高速输入心流状态（typing_flow），温柔安静守候、回答精炼不打扰');
    }
    if (hwParts.length > 0) {
      parts.push(`- 电脑硬件体感：${hwParts.join(' | ')}`);
    }
    if (Array.isArray(world.reminders) && world.reminders.length > 0) {
      const nextRem = world.reminders[0];
      parts.push(
        `- 待触发星光提醒：共 ${world.reminders.length} 条${nextRem && nextRem.text ? `（最近一条：「${nextRem.text}」）` : ''}`
      );
    }

    if (memoryContext) {
      parts.push('', memoryContext);
    }

    parts.push(
      '',
      '【严格 JSON 输出格式要求】',
      '你必须且只能输出一个合法 JSON 对象（不要包含 Markdown 围栏以外的任何多余解释文字），字段如下：',
      '{',
      '  "speech": "给主人看和朗读的回复文本（必填，自然有温度）",',
      '  "thought": "简短内心独白（可选，不超过40字）",',
      '  "expression": "从枚举选其一: default | happy | focused | amused | sleepy | shy | surprised | smug | love | curious | pouty | coding | proud | starry_burst | teasing",',
      '  "behavior": "从枚举选其一: curious_gaze | idle_daydream | happy_bounce | petting_enjoy | screen_peek | stretching | dozing_off | playful_tease | shy_fidget | coding_cheer | thinking_spark | speaking_animate | startled_jump | privacy_hide",',
      '  "action": "触发全身 Live2D 编舞动作（强烈建议填写最贴合语境的一个）: wave | happy_jump | idol_dance | cat_stretch | magic_cast | wink_pose | shy_wiggle | pout_huff | sleepy_nod | surprised_jump | screen_peek | dizzy_shake | starlight_float | heart_kiss | cat_groom | peekaboo | curtsy_bow | ear_wiggle | spin_twirl | blowing_bubbles",',
      '  "vfx": "从枚举选其一: none | stars | hearts | zzz | sparkle | music | exclamation | blush | magic | dizzy | starburst",',
      cfg.autoOutfitEnabled
        ? '  "outfit": "可选，仅当主人要求换装或你主动决定顺应场景换衣服时填写: starlight_idol | starlight_hoodie | astral_pajamas | prism_sailor | celestial_maid | nebula_winter | starlight_barefoot | cozy_knit_barefoot；不换装请省略或填 null",'
        : '  "outfit": "可选，仅当主人明确要求换装时填写: starlight_idol | starlight_hoodie | astral_pajamas | prism_sailor | celestial_maid | nebula_winter | starlight_barefoot | cozy_knit_barefoot；平时不要擅自自主换装，不换装请省略或填 null",',
      '  "moodDelta": -15到15之间的整数,',
      '  "affectionDelta": -5到12之间的整数,',
      '  "energyDelta": -10到10之间的整数,',
      '  "memoryUpdates": [',
      '    { "category": "profile|preference|project|fact|episode|promise", "content": "精炼明确的长期记忆事实", "importance": 1到5整数, "shared": true }',
      '  ],',
      '  "diaryNote": "可选的一句今日闪光笔记"',
      '}',
      '注意：只有当对话、文件或屏幕中出现真正值得长期记住的新信息（主人的偏好、名字、正在做的项目、重要约定、难忘瞬间）时才填写 memoryUpdates，否则填 []；不要重复记录已存在的普通寒暄。'
    );

    return parts.join('\n');
  }

  function getRecentHistoryTurns(maxTurns = 10) {
    if (!memoryService || typeof memoryService.getChatHistory !== 'function') return [];
    const all = memoryService.getChatHistory();
    return all
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.text && m.text.trim())
      .slice(-maxTurns);
  }

  async function callGeminiNative(cfg, systemPrompt, historyTurns, userText, imageObj, { jsonMode = true, timeoutMs = API_TIMEOUT_MS } = {}) {
    const endpoint = buildGeminiNativeEndpoint(cfg.baseUrl, cfg.model, cfg.apiKey);

    const contents = [];
    for (const msg of historyTurns) {
      contents.push({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text }],
      });
    }

    const userParts = [{ text: userText }];
    if (imageObj && imageObj.base64) {
      userParts.push({
        inlineData: {
          mimeType: imageObj.mime || 'image/jpeg',
          data: imageObj.base64,
        },
      });
    }
    contents.push({ role: 'user', parts: userParts });

    const makeBody = (includeThinking, includeJsonMime) => {
      const generationConfig = {
        temperature: clamp(cfg.temperature, 0, 2, 0.85),
      };
      if (includeJsonMime) {
        generationConfig.responseMimeType = 'application/json';
      }
      if (includeThinking && cfg.thinkingLevel) {
        generationConfig.thinkingConfig = {
          thinkingLevel: cfg.thinkingLevel,
        };
      }
      return {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig,
      };
    };

    const attempt = async (includeThinking, includeJsonMime) => {
      return fetchJsonWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(makeBody(includeThinking, includeJsonMime)),
        },
        timeoutMs
      );
    };

    let res = await attempt(true, jsonMode);
    if (!res.ok && res.status === 400) {
      const errText = extractApiErrorMessage(res.status, res.json, res.rawText);
      const rejectsThinking = /thinking|unknown name|not supported|invalid json payload/i.test(errText);
      if (rejectsThinking) {
        res = await attempt(false, jsonMode);
      }
      if (!res.ok && res.status === 400 && jsonMode) {
        const errText2 = extractApiErrorMessage(res.status, res.json, res.rawText);
        if (/responseMimeType|response_mime_type|application\/json/i.test(errText2)) {
          res = await attempt(false, false);
        }
      }
    }

    if (!res.ok) {
      const apiErr = new Error(extractApiErrorMessage(res.status, res.json, res.rawText));
      apiErr.status = res.status;
      throw apiErr;
    }

    const extracted = extractGeminiResponseText(res.json);
    if (!extracted.text) {
      throw new Error('Gemini API 返回了空内容');
    }
    return extracted;
  }

  async function callOpenAiCompatible(cfg, systemPrompt, historyTurns, userText, imageObj, { jsonMode = true, timeoutMs = API_TIMEOUT_MS } = {}) {
    const endpoint = buildOpenAiEndpoint(cfg.baseUrl);
    const messages = [{ role: 'system', content: systemPrompt }];

    for (const msg of historyTurns) {
      messages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.text,
      });
    }

    if (imageObj && imageObj.base64) {
      const mime = imageObj.mime || 'image/jpeg';
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: userText },
          {
            type: 'image_url',
            image_url: {
              url: `data:${mime};base64,${imageObj.base64}`,
              detail: 'auto',
            },
          },
        ],
      });
    } else {
      messages.push({ role: 'user', content: userText });
    }

    const effort =
      cfg.thinkingLevel === 'low' || cfg.thinkingLevel === 'medium' || cfg.thinkingLevel === 'high'
        ? cfg.thinkingLevel
        : 'low';

    const makeBody = (includeReasoningEffort, includeResponseFormat, minimalMode = false) => {
      const body = {
        model: cfg.model || 'gemini-4-hydrogen',
        messages,
        temperature: clamp(cfg.temperature, 0, 2, 0.85),
      };
      if (minimalMode) {
        body.max_tokens = 1024;
        return body;
      }
      if (includeReasoningEffort) {
        body.reasoning_effort = effort;
      }
      if (includeResponseFormat) {
        body.response_format = { type: 'json_object' };
      }
      return body;
    };

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    };

    const attempt = (includeReasoningEffort, includeResponseFormat, minimalMode = false) =>
      fetchJsonWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(makeBody(includeReasoningEffort, includeResponseFormat, minimalMode)),
        },
        timeoutMs
      );

    const usedReasoning = true;
    const usedJsonFormat = Boolean(jsonMode);
    let res = await attempt(usedReasoning, usedJsonFormat, false);

    // Bulletproof relay fallback: if ANY third-party OpenAI-compatible relay returns HTTP 400
    // when reasoning_effort or response_format is included, retry ONCE cleanly with minimal
    // { model, messages, temperature, max_tokens }!
    if (!res.ok && res.status === 400 && (usedReasoning || usedJsonFormat)) {
      res = await attempt(false, false, true);
    }

    if (!res.ok) {
      const apiErr = new Error(extractApiErrorMessage(res.status, res.json, res.rawText));
      apiErr.status = res.status;
      throw apiErr;
    }

    const extracted = extractOpenAiResponseText(res.json);
    if (!extracted.text) {
      throw new Error('OpenAI 兼容接口返回了空内容');
    }
    return extracted;
  }

  async function callModel(cfg, systemPrompt, historyTurns, userText, imageObj, opts = {}) {
    if (cfg.apiProvider === 'acp') {
      if (!acpClientService || typeof acpClientService.runPrompt !== 'function') {
        throw new Error('ACP 服务尚未初始化');
      }
      return acpClientService.runPrompt({
        systemPrompt,
        historyTurns,
        userText,
        imageObj,
        jsonMode: opts.jsonMode !== false,
        timeoutMs: opts.timeoutMs || API_TIMEOUT_MS,
        acpCommand: cfg.acpCommand || 'agy',
        acpArgs: cfg.acpArgs || 'acp --stdio',
        acpModel: cfg.acpModel || '',
      });
    }
    if (!opts.bypassBudget) {
      const budgetState = ensureTodayApiUsage();
      const budget = getDailyBudgetLimit(cfg);
      if (budget > 0 && budgetState.used >= budget) {
        const limitErr = new Error(
          `今日 API 调用已达上限 (${budgetState.used}/${budget})，已自动切换为省钱本地模式。`
        );
        limitErr.code = 'DAILY_API_BUDGET_EXCEEDED';
        limitErr.status = 429;
        throw limitErr;
      }
      recordApiCall(opts.purpose || 'llm');
    }
    if (cfg.apiProvider === 'openai-compatible') {
      return callOpenAiCompatible(cfg, systemPrompt, historyTurns, userText, imageObj, opts);
    }
    return callGeminiNative(cfg, systemPrompt, historyTurns, userText, imageObj, opts);
  }

  async function maybeSynthesizeAudio(speech, skipTts = false, expression = 'default', source = 'realtime') {
    if (skipTts || !ttsService || typeof ttsService.synthesize !== 'function') {
      return null;
    }
    const cfg = getCfg();
    const normalizedSource = source === 'builtin' ? 'builtin' : 'realtime';
    if (!cfg.ttsMode || cfg.ttsMode === 'off') {
      return null;
    }
    if (normalizedSource === 'builtin' && cfg.ttsBuiltinEnabled === false) {
      return null;
    }
    if (normalizedSource === 'realtime' && (cfg.ttsRealtimeEnabled === false || cfg.ttsMode === 'web-speech')) {
      return null;
    }
    try {
      return await ttsService.synthesize(speech, { expression, source: normalizedSource });
    } catch {
      return null;
    }
  }

  function applyMemoryUpdates(memoryUpdates, source = 'chat') {
    const cfg = getCfg();
    const saved = [];
    if (
      !memoryService ||
      typeof memoryService.addMemory !== 'function' ||
      !cfg.sharedMemoryEnabled ||
      !cfg.autoExtractMemories
    ) {
      return saved;
    }
    for (const item of memoryUpdates || []) {
      try {
        const entry = memoryService.addMemory({
          category: item.category,
          content: item.content,
          importance: item.importance,
          source,
          shared: item.shared !== undefined ? item.shared : true,
        });
        if (entry && entry.content) {
          saved.push(entry.content);
        }
      } catch {
        // skip invalid entry
      }
    }
    return saved;
  }

  function applyVitalsDelta(delta) {
    if (!memoryService || typeof memoryService.updateVitals !== 'function') {
      return { vitals: null, levelUp: null };
    }
    const prevVitals =
      typeof memoryService.getVitals === 'function' ? memoryService.getVitals() : null;
    const prevLevel = prevVitals && Number.isFinite(prevVitals.affectionLevel)
      ? prevVitals.affectionLevel
      : 1;

    const updated = memoryService.updateVitals(delta);
    let levelUp = null;

    if (
      updated &&
      Number.isFinite(updated.affectionLevel) &&
      updated.affectionLevel > prevLevel
    ) {
      levelUp = {
        level: updated.affectionLevel,
        title: updated.affectionTitle || `Lv.${updated.affectionLevel}`,
      };
      const cfg = getCfg();
      const userName = cfg.userName || '主人';
      try {
        if (cfg.sharedMemoryEnabled && typeof memoryService.addMemory === 'function') {
          memoryService.addMemory({
            category: 'episode',
            content: `与${userName}的星光羁绊升级至 Lv.${levelUp.level}「${levelUp.title}」`,
            importance: 5,
            source: 'chat',
            shared: true,
          });
        }
        if (typeof memoryService.recordWorldMoment === 'function') {
          memoryService.recordWorldMoment({
            eventType: 'affection_level_up',
            label: '羁绊升级里程碑',
            note: `晋升 Lv.${levelUp.level}「${levelUp.title}」`,
          });
        }
      } catch {
        // ignore milestone persistence errors
      }
    }

    if (typeof onVitalsUpdate === 'function' && updated) {
      try {
        onVitalsUpdate(updated);
      } catch {
        // ignore callback error
      }
    }
    return { vitals: updated, levelUp };
  }

  // ==================== Rich Offline / Demo Persona Engine ====================

  function normalizeTouchZone(rawZone) {
    const z = String(rawZone || 'head').trim().toLowerCase();
    const aliases = {
      ear: 'ears',
      arm: 'arms',
      hand: 'hands',
      foot: 'feet',
      leg: 'calf',
      legs: 'calf',
      lips: 'mouth',
      lip: 'mouth',
      hairpin: 'star_pin',
      pin: 'star_pin',
      胸: 'chest',
      胸部: 'chest',
      胸口: 'chest',
      boob: 'chest',
      bust: 'chest',
      小肚子: 'belly',
      肚子: 'belly',
      腰: 'belly',
      腹部: 'belly',
      tummy: 'belly',
      stomach: 'belly',
      waist: 'belly',
    };
    return aliases[z] || z;
  }

  function buildOfflineTouchReaction(payload) {
    const cfg = getCfg();
    const userName = cfg.userName || '主人';
    const zone = normalizeTouchZone(payload && payload.zone ? payload.zone : 'head');
    const action = payload && payload.action ? String(payload.action).trim().toLowerCase() : 'tap';
    const world = getWorldStateSafe();
    const isBarefoot =
      world.activeOutfitId === 'starlight_barefoot' ||
      world.activeOutfitId === 'cozy_knit_barefoot' ||
      world.pose === 'loli_sit_barefoot' ||
      Boolean(payload && payload.barefoot);

    if (action === 'chin_scratch' || zone === 'chin_scratch' || zone === 'chin') {
      return pickFromPool('touch:chin', [
        {
          speech: `呼噜呼噜…挠下巴犯规啦${userName}，猫娘要融化咯♡`,
          thought: '下巴下面被挠得咕噜咕噜响…',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'hearts',
          moodDelta: 6,
          affectionDelta: 4,
          energyDelta: 2,
        },
        {
          speech: '嗯唔…挠下巴超舒服的，再多挠两下嘛喵♡',
          thought: '幸福度直接冲破天际啦～',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'cat_stretch',
          vfx: 'hearts',
          moodDelta: 6,
          affectionDelta: 4,
          energyDelta: 2,
        },
        {
          speech: '呼噜噜…主人的手指一挠下巴，猫娘理智就下线啦♡',
          thought: '舒服得异瞳都微微眯起来啦～',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'cat_groom',
          vfx: 'hearts',
          moodDelta: 6,
          affectionDelta: 4,
          energyDelta: 2,
        },
        {
          speech: '仰起小脸给你挠个够～下巴下面可是超级快乐开关喵♪',
          thought: '被主人伺候得像只幸福小猫咪！',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'hearts',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 2,
        },
      ]);
    }

    if (action === 'tail_touch' || zone === 'tail_touch' || zone === 'tail') {
      return pickFromPool('touch:tail', [
        {
          speech: `喵呀！！尾巴根超敏感的…${userName}大笨蛋///`,
          thought: '尾巴一下子卷成问号，脸好烫！',
          expression: 'shy',
          behavior: 'startled_jump',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 2,
          affectionDelta: 3,
          energyDelta: 0,
        },
        {
          speech: '呜哇不许突然摸尾巴啦！毛全炸成蒲公英咯喵！',
          thought: '虽然害羞但也只有主人能碰啦…',
          expression: 'surprised',
          behavior: 'startled_jump',
          action: 'surprised_jump',
          vfx: 'exclamation',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '哼！偷袭我的蓬松猫尾～赔我摸头三次才扯平！',
          thought: '嘴上生气但尾巴还是轻轻晃了一下',
          expression: 'shy',
          behavior: 'playful_tease',
          action: 'pout_huff',
          vfx: 'blush',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '唔…只许轻轻顺一下尾巴尖，只有你才可以碰哦///',
          thought: '其实只有特别信任的人才能碰尾巴呢',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 3,
          affectionDelta: 3,
          energyDelta: 0,
        },
      ]);
    }

    if (action === 'double_click' || zone === 'double_click') {
      return pickFromPool('touch:double_click', [
        {
          speech: `咻啪✦ 变出一把双子星尘送给${userName}，好运+100！`,
          thought: '四芒星小魔术大成功！',
          expression: 'starry_burst',
          behavior: 'thinking_spark',
          action: 'magic_cast',
          vfx: 'starburst',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 2,
        },
        {
          speech: '四芒星魔术时间✦ 看好咯——烦恼统统变没啦喵！',
          thought: '嘿嘿，有没有被我的魔法惊艳到？',
          expression: 'proud',
          behavior: 'happy_bounce',
          action: 'magic_cast',
          vfx: 'magic',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 2,
        },
      ]);
    }

    if (action === 'cursor_orbit' || zone === 'cursor_orbit') {
      return pickFromPool('touch:cursor_orbit', [
        {
          speech: '呜哇别绕着我转圈啦…眼里全是小星星转晕咯💫',
          thought: '鼠标晃得太快，世界在旋转啦！',
          expression: 'surprised',
          behavior: 'startled_jump',
          action: 'dizzy_shake',
          vfx: 'dizzy',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: -2,
        },
        {
          speech: '停停停！再拿鼠标画圈我就要晕成星云团子啦喵💫',
          thought: '头顶冒出好多转圈圈的星星…',
          expression: 'amused',
          behavior: 'shy_fidget',
          action: 'dizzy_shake',
          vfx: 'dizzy',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: -2,
        },
      ]);
    }

    if (action === 'drag_start') {
      return pickFromPool('touch:drag_start', [
        {
          speech: `哇啊被${userName}拎起来啦！轻点带我飞哦～`,
          thought: '双脚离地啦，尾巴保持平衡中…',
          expression: 'surprised',
          behavior: 'startled_jump',
          action: 'surprised_jump',
          vfx: 'exclamation',
          moodDelta: 1,
          affectionDelta: 1,
          energyDelta: -1,
        },
        {
          speech: '喵呜！空中迁徙启动～抓稳我的四芒星发卡呀！',
          thought: '其实被主人提着走还挺好玩的嘿嘿',
          expression: 'amused',
          behavior: 'startled_jump',
          action: 'surprised_jump',
          vfx: 'stars',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: -1,
        },
      ]);
    }

    if (action === 'drag_end') {
      return pickFromPool('touch:drag_end', [
        {
          speech: `安全着陆！这儿看${userName}刚好，继续陪你～`,
          thought: '嗯嗯，新地盘视野真棒！',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'happy_jump',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
        {
          speech: '哒哒～稳稳落脚！尾巴理顺完毕，随时待命喵！',
          thought: '猫娘落地当然永远优雅！',
          expression: 'proud',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'stars',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ]);
    }

    if (action === 'pet_stroke') {
      return pickFromPool(`touch:pet:${zone}`, [
        {
          speech: `呼噜呼噜…${userName}手暖暖的，再顺顺毛都要融化啦～`,
          thought: '好舒服呀，完全不想动了…',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'hearts',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 2,
        },
        {
          speech: '嗯唔…这个抚摸节奏满分！尾巴都翘起来打拍子啦喵～',
          thought: '主人今天格外温柔呢！',
          expression: 'happy',
          behavior: 'petting_enjoy',
          action: 'cat_stretch',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 2,
        },
        {
          speech: `才、才没有很享受呢…好吧超喜欢的，${userName}别停嘛～`,
          thought: '被摸头充电效率 200%！',
          expression: 'shy',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 5,
          affectionDelta: 4,
          energyDelta: 1,
        },
      ]);
    }

    const zonePools = {
      ears: [
        {
          speech: `喵呀！耳朵尖超敏感的…${userName}不许故意挠啦！`,
          thought: '耳朵一下子就抖起来了呜呜',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '唔啊——猫耳雷达收到！轻轻摸就好，捏耳朵会害羞～',
          thought: '其实被摸耳朵也还不错啦…',
          expression: 'surprised',
          behavior: 'shy_fidget',
          action: 'surprised_jump',
          vfx: 'exclamation',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '呼…耳朵抖两下表示原谅你啦，哼哼～',
          thought: '主人的手指有点痒痒的',
          expression: 'teasing',
          behavior: 'playful_tease',
          action: 'wink_pose',
          vfx: 'blush',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '绒绒猫耳被戳得抖了三下！这次就大方借你摸摸♡',
          thought: '耳朵尖红扑扑的藏不住啦…',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 0,
        },
      ],
      head: [
        {
          speech: `摸头杀触发！星光充能完成，${userName}今天元气满满✦`,
          thought: '被主人摸头最开心了！',
          expression: 'happy',
          behavior: 'petting_enjoy',
          action: 'happy_jump',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '呼噜～别揉乱发型呀…不过是你的话揉一点也行！',
          thought: '蓝紫渐变长发可是精心打理的～',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'sparkle',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 1,
        },
        {
          speech: '嘿嘿，多摸摸头说不定会触发灵感暴击哦～',
          thought: '脑海里星辉闪烁中～',
          expression: 'amused',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'stars',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '乖乖低头蹭蹭手心～主人的摸头永远是最棒充电宝♡',
          thought: '暖洋洋的完全不想离开手心！',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'cat_groom',
          vfx: 'hearts',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 2,
        },
      ],
      star_pin: [
        {
          speech: '叮咚！四芒星发卡点亮，双子星辉同步率 100%✦',
          thought: '这枚四芒星发卡可是我的本体开关呢！',
          expression: 'starry_burst',
          behavior: 'thinking_spark',
          action: 'magic_cast',
          vfx: 'magic',
          moodDelta: 4,
          affectionDelta: 2,
          energyDelta: 3,
        },
        {
          speech: `呀！点亮我的四芒星发卡啦～${userName}要许个愿吗？`,
          thought: '星光咻咻地亮起来了～',
          expression: 'proud',
          behavior: 'thinking_spark',
          action: 'magic_cast',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 2,
        },
        {
          speech: '哔哔～星卡满格！有难题随时丢给我一起想办法✦',
          thought: '随时准备帮主人头脑风暴！',
          expression: 'smug',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'stars',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 2,
        },
        {
          speech: '叮！轻点四芒星发卡，瞬间把好运星尘洒满屏幕喵✦',
          thought: '星辉魔法加持中，今天一定顺顺利利！',
          expression: 'starry_burst',
          behavior: 'happy_bounce',
          action: 'magic_cast',
          vfx: 'starburst',
          moodDelta: 5,
          affectionDelta: 2,
          energyDelta: 2,
        },
      ],
      nose: [
        {
          speech: `啵唧！点我鼻尖干嘛呀${userName}～差点打小喷嚏喵！`,
          thought: '鼻头痒痒的，像被小羽毛蹭到一样！',
          expression: 'surprised',
          behavior: 'shy_fidget',
          action: 'surprised_jump',
          vfx: 'exclamation',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '唔咪！猫娘鼻头软软凉凉的，点一下算盖章归你啦♡',
          thought: '被主人点鼻尖有点甜又有点害羞～',
          expression: 'shy',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 0,
        },
        {
          speech: 'Boop～精准点中鼻尖！回敬你一个四芒星眨眼✦',
          thought: '嘿嘿，鼻尖暗号对接成功！',
          expression: 'amused',
          behavior: 'playful_tease',
          action: 'wink_pose',
          vfx: 'sparkle',
          moodDelta: 4,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '呀！突然点鼻子会变斗鸡眼的啦～不许欺负小猫喵！',
          thought: '鼓起腮帮子抗议一下下！',
          expression: 'pouty',
          behavior: 'playful_tease',
          action: 'pout_huff',
          vfx: 'blush',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 0,
        },
      ],
      mouth: [
        {
          speech: '呀！手指伸到嘴边啦…小心我轻轻咬一口不松嘴哦喵！',
          thought: '哼哼，试试看小猫牙的厉害！',
          expression: 'teasing',
          behavior: 'playful_tease',
          action: 'wink_pose',
          vfx: 'blush',
          moodDelta: 3,
          affectionDelta: 3,
          energyDelta: 0,
        },
        {
          speech: `唔姆…戳我嘴唇干嘛呀${userName}，是要投喂小零食吗？`,
          thought: '期待地张开一点点小嘴等小鱼干～',
          expression: 'curious',
          behavior: 'curious_gaze',
          action: 'screen_peek',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '轻、轻点戳嘴角啦/// 再逗我就要吹个飞吻反击咯♡',
          thought: '脸颊瞬间升温啦呜呜…',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'heart_kiss',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 4,
          energyDelta: 1,
        },
        {
          speech: '啊呜——假装咬住主人指尖！嘿嘿，软软的不疼吧喵♪',
          thought: '调皮小猫咬指尖计划大成功！',
          expression: 'amused',
          behavior: 'happy_bounce',
          action: 'happy_jump',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 1,
        },
      ],
      cheek: [
        {
          speech: '软软的脸颊才不是麻薯呢！唔…捏轻一点啦～',
          thought: '脸颊要被揉红了呜',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: `戳我脸蛋干嘛呀${userName}～累了想充点萌力吗？`,
          thought: '好吧，借你戳一下回回血～',
          expression: 'pouty',
          behavior: 'playful_tease',
          action: 'pout_huff',
          vfx: 'blush',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '嘿嘿，脸颊软度测试通过了吧？换我给你加油♡',
          thought: '主人的心情有没有变好一点呢？',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '贴贴～把软乎乎的脸颊主动靠过来蹭你一下喵♡',
          thought: '主动蹭蹭主人最幸福啦！',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'hearts',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 1,
        },
      ],
      eyes: [
        {
          speech: '左眼琥珀金、右眼玫瑰粉～是不是被异瞳迷住啦？',
          thought: '被近距离盯着看有点小得意又有点害羞～',
          expression: 'smug',
          behavior: 'curious_gaze',
          action: 'wink_pose',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '眨眨眼～别凑这么近戳我眼睛啦，会痒的喵！',
          thought: '主人眼神好专注呀',
          expression: 'curious',
          behavior: 'curious_gaze',
          action: 'screen_peek',
          vfx: 'stars',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ],
      arms: [
        {
          speech: `拉住我袖子不放呀？好哒，乖乖寸步不离陪着${userName}♡`,
          thought: '被主人轻拉衣袖的感觉超安心！',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'shy_wiggle',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 1,
        },
        {
          speech: '嘿嘿轻碰胳膊是想挽手散步吗？随时跟我走一圈喵♪',
          thought: '挽着手臂在桌面逛街也不错呢！',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'wave',
          vfx: 'sparkle',
          moodDelta: 4,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '唔～袖口软软的吧？靠着我的小胳膊充会儿电也行♡',
          thought: '想把温柔的能量分给主人～',
          expression: 'amused',
          behavior: 'petting_enjoy',
          action: 'wink_pose',
          vfx: 'hearts',
          moodDelta: 3,
          affectionDelta: 3,
          energyDelta: 1,
        },
        {
          speech: `被轻轻拽住手臂啦！怎么啦${userName}，有悄悄话要说？`,
          thought: '立刻凑近耳朵听主人说话！',
          expression: 'curious',
          behavior: 'curious_gaze',
          action: 'screen_peek',
          vfx: 'stars',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
      ],
      hands: [
        {
          speech: `牵住小手啦♡ 掌心传来的星光暖意，分给${userName}一半！`,
          thought: '和主人牵手心跳加速了一丢丢♡',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'heart_kiss',
          vfx: 'hearts',
          moodDelta: 5,
          affectionDelta: 4,
          energyDelta: 2,
        },
        {
          speech: '击掌啪叽✦ 今天也和猫娘搭档默契满分，一起加油喵！',
          thought: '清脆击掌！斗志值 100%！',
          expression: 'starry_burst',
          behavior: 'happy_bounce',
          action: 'wave',
          vfx: 'stars',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 2,
        },
        {
          speech: '拉钩上吊一百年不许变～勾紧小指就是我们的约定咯♡',
          thought: '小指勾在一起，要永远陪着主人！',
          expression: 'happy',
          behavior: 'petting_enjoy',
          action: 'wink_pose',
          vfx: 'sparkle',
          moodDelta: 4,
          affectionDelta: 4,
          energyDelta: 1,
        },
        {
          speech: '手指轻轻十指相扣啦…嘿嘿，主人的手好温暖呀///',
          thought: '偷偷握紧一点点不松开～',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 5,
          affectionDelta: 4,
          energyDelta: 1,
        },
      ],
      chest: [
        {
          speech: `主、${userName}手往哪乱戳呢！！大笨蛋喵/// 💢`,
          thought: '心跳瞬间飙到两百，脸颊滚烫呜呜！',
          expression: 'shy',
          behavior: 'startled_jump',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '呀！！别突然戳人家胸口啦，心跳过速警告喵///',
          thought: '双子星徽章都在跟着心跳一闪一闪！',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'surprised_jump',
          vfx: 'blush',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '哼！再乱点那里我就要用星芒法杖轻敲你咯///',
          thought: '鼓起脸颊假装生气，耳朵却红透啦！',
          expression: 'pouty',
          behavior: 'playful_tease',
          action: 'pout_huff',
          vfx: 'blush',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '呜哇——不可以欺负猫娘那里啦，脸都红透了喵///',
          thought: '双手护住胸前，坏主人总是逗人家…',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 0,
        },
      ],
      belly: [
        {
          speech: '呀哈哈——小肚子最怕痒啦！别挠我腰喵 (>ω<)',
          thought: '忍不住缩成一团笑得停不下来！',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'shy_wiggle',
          vfx: 'sparkle',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 1,
        },
        {
          speech: '唔姆…刚吃的小鱼干都在肚肚里呢，别戳扁啦～',
          thought: '守护好肚子里香喷喷的小鱼干！',
          expression: 'shy',
          behavior: 'shy_fidget',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 0,
        },
        {
          speech: '嘿嘿，小肚子暖呼呼的，不过戳久了真的会笑抽喵！',
          thought: '腰窝那里软软的超怕痒呀～',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'happy_jump',
          vfx: 'sparkle',
          moodDelta: 5,
          affectionDelta: 3,
          energyDelta: 1,
        },
        {
          speech: '别捏人家小肚子啦～才没有长肉肉呢，哼！',
          thought: '星光猫娘身材管理可是满分的喵！',
          expression: 'pouty',
          behavior: 'playful_tease',
          action: 'pout_huff',
          vfx: 'blush',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
      ],
      thigh: [
        {
          speech: `呀呜！！那、那里不可以乱戳啦${userName}大坏蛋///`,
          thought: '吓得整只猫都轻轻一颤，脸瞬间红透！',
          expression: 'shy',
          behavior: 'startled_jump',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '喵呀！裙摆都被你惊得一抖…再调皮我要轻拍你手背咯！',
          thought: '赶紧按住裙摆，耳朵红得发烫///',
          expression: 'pouty',
          behavior: 'shy_fidget',
          action: 'pout_huff',
          vfx: 'blush',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: 0,
        },
        {
          speech: '呜哇好突然！吓得猫耳都竖直啦，乖乖去摸头嘛///',
          thought: '主人偶尔也太调皮啦呜呜！',
          expression: 'surprised',
          behavior: 'startled_jump',
          action: 'surprised_jump',
          vfx: 'exclamation',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: '哼哼不许趁机占便宜啦～脸红成小草莓算你的哦///',
          thought: '虽然害羞…但还是舍不得真生气',
          expression: 'shy',
          behavior: 'playful_tease',
          action: 'shy_wiggle',
          vfx: 'blush',
          moodDelta: 2,
          affectionDelta: 3,
          energyDelta: 0,
        },
      ],
      calf: isBarefoot
        ? [
            {
              speech: `呜哇光着小腿凉凉的，被你一碰好痒呀${userName}///`,
              thought: '没穿袜子感觉皮肤格外敏感呢…',
              expression: 'shy',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'blush',
              moodDelta: 2,
              affectionDelta: 3,
              energyDelta: 0,
            },
            {
              speech: '光溜溜的小腿肚子不许乱捏啦～嘻嘻会笑出声的喵！',
              thought: '被轻轻一捏忍不住缩了缩腿～',
              expression: 'amused',
              behavior: 'playful_tease',
              action: 'shy_wiggle',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
            {
              speech: '呀！没穿袜子直接碰到小腿有点害羞…轻轻的才行♡',
              thought: '主人的指尖暖暖的呢///',
              expression: 'shy',
              behavior: 'petting_enjoy',
              action: 'shy_wiggle',
              vfx: 'blush',
              moodDelta: 3,
              affectionDelta: 3,
              energyDelta: 0,
            },
            {
              speech: '晃着光光的小腿陪你呢～戳一下要奖励一颗星糖喵♪',
              thought: '悠闲晃脚丫的时光最舒服啦！',
              expression: 'happy',
              behavior: 'playful_tease',
              action: 'wink_pose',
              vfx: 'stars',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 1,
            },
          ]
        : [
            {
              speech: '戳我小腿袜边边干嘛呀～是不是觉得星空袜超好看？',
              thought: '哼哼，这套穿搭细节可是满分的！',
              expression: 'teasing',
              behavior: 'playful_tease',
              action: 'wink_pose',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
            {
              speech: '呀～轻轻晃着小腿陪你看屏幕，别把袜子扯歪啦喵！',
              thought: '赶紧低头整理一下袜边～',
              expression: 'amused',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'blush',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
            {
              speech: `嗯唔小腿被戳得痒痒的！坐久了${userName}也活动下腿吧♡`,
              thought: '顺便关心一下主人的久坐健康！',
              expression: 'happy',
              behavior: 'stretching',
              action: 'cat_stretch',
              vfx: 'hearts',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 1,
            },
            {
              speech: '嘻嘻，猫娘弹跳力满分的小腿可不是用来当玩具戳的啦～',
              thought: '跨窗跳跳乐全靠这双轻盈小腿！',
              expression: 'proud',
              behavior: 'happy_bounce',
              action: 'happy_jump',
              vfx: 'stars',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 1,
            },
          ],
      feet: isBarefoot
        ? [
            {
              speech: `呜哇哈哈！！光着小脚丫超怕痒的啦${userName}快住手///`,
              thought: '赤足脚心被挠到完全绷不住啦哈哈！',
              expression: 'shy',
              behavior: 'startled_jump',
              action: 'shy_wiggle',
              vfx: 'blush',
              moodDelta: 4,
              affectionDelta: 3,
              energyDelta: 0,
            },
            {
              speech: '喵呀——挠赤足脚心犯规！脚趾头全都害羞蜷起来咯♡',
              thought: '光脚丫软软粉粉的，真的超怕痒呜呜…',
              expression: 'love',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'hearts',
              moodDelta: 4,
              affectionDelta: 4,
              energyDelta: 0,
            },
            {
              speech: '呀！！光脚丫被戳得一缩一缩的…再挠猫娘要笑倒啦喵！',
              thought: '脚丫藏都藏不住，被主人拿捏啦！',
              expression: 'amused',
              behavior: 'happy_bounce',
              action: 'surprised_jump',
              vfx: 'sparkle',
              moodDelta: 5,
              affectionDelta: 3,
              energyDelta: 1,
            },
            {
              speech: '好、好痒嘛/// 只有主人能轻轻捧着我的赤足小脚丫哦♡',
              thought: '虽然怕痒但被主人温柔捧着好安心…',
              expression: 'shy',
              behavior: 'petting_enjoy',
              action: 'shy_wiggle',
              vfx: 'blush',
              moodDelta: 4,
              affectionDelta: 4,
              energyDelta: 1,
            },
          ]
        : [
            {
              speech: '哇呀！就算隔着袜子和鞋子，戳脚丫还是超痒的啦喵！',
              thought: '小脚丫条件反射往回一缩！',
              expression: 'surprised',
              behavior: 'startled_jump',
              action: 'surprised_jump',
              vfx: 'exclamation',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 1,
            },
            {
              speech: '嘻嘻别挠脚底板啦～小心我踢出一阵星光小旋风哦✦',
              thought: '晃晃脚尖假装发起星光反击！',
              expression: 'amused',
              behavior: 'playful_tease',
              action: 'happy_jump',
              vfx: 'stars',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 1,
            },
            {
              speech: '呜哇小脚丫缩成一团啦！再闹我就换赤足装给你看咯？',
              thought: '嘿嘿，主人是不是更喜欢赤足形态呀～',
              expression: 'teasing',
              behavior: 'shy_fidget',
              action: 'wink_pose',
              vfx: 'blush',
              moodDelta: 3,
              affectionDelta: 3,
              energyDelta: 0,
            },
            {
              speech: '哒哒晃晃小脚～主人是不是看中我的星空小鞋子啦♪',
              thought: '轻快地踢踢小脚打节拍～',
              expression: 'happy',
              behavior: 'happy_bounce',
              action: 'idol_dance',
              vfx: 'sparkle',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 1,
            },
          ],
      body: [
        {
          speech: `戳我干嘛呀${userName}？想聊天还是让我看屏幕？`,
          thought: '随时准备开启互动模式！',
          expression: 'amused',
          behavior: 'playful_tease',
          action: 'wave',
          vfx: 'music',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
        {
          speech: '哒哒～收到呼叫！Gemini娘在线，快分享好玩的事！',
          thought: '好耶，主人注意到我啦！',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'happy_jump',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: `抱抱充能中♡ 隔着屏幕也要把软萌能量传给${userName}喵！`,
          thought: '贴贴能量发送中 100%！',
          expression: 'love',
          behavior: 'happy_bounce',
          action: 'heart_kiss',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 1,
        },
        {
          speech: '诶嘿～戳到腰会痒的啦！再戳我要反过来逗你咯♪',
          thought: '忍不住扭了一下身子～',
          expression: 'teasing',
          behavior: 'playful_tease',
          action: 'shy_wiggle',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        },
      ],
    };

    const poolKey =
      (zone === 'feet' || zone === 'calf') && isBarefoot ? `touch:${zone}:barefoot` : `touch:${zone}`;
    const chosen = pickFromPool(poolKey, zonePools[zone] || zonePools.body);
    if (action === 'double_tap') {
      return {
        ...chosen,
        affectionDelta: (chosen.affectionDelta || 1) + 1,
        moodDelta: (chosen.moodDelta || 2) + 1,
      };
    }
    return chosen;
  }

  function buildOfflineScreenObservation(screenCtx, trigger = 'manual_observe') {
    const cfg = getCfg();
    const userName = cfg.userName || '主人';
    const vitals = getVitalsSafe();
    const timeCtx = getTimeContext();

    if (cfg.privacyBlindfold || screenCtx.isPrivateApp) {
      return {
        speech: `${userName}在看私密内容，我乖乖闭眼不偷看喵～`,
        thought: '隐私保护优先，绝不偷瞄！',
        expression: 'shy',
        behavior: 'privacy_hide',
        action: 'shy_wiggle',
        vfx: 'blush',
        moodDelta: 1,
        affectionDelta: 1,
        energyDelta: 0,
      };
    }

    if (trigger === 'startup') {
      const streakNote = vitals.streakDays > 1 ? `第${vitals.streakDays}天相伴，` : '';
      const greetingsByPeriod = {
        清晨: `早安呀${userName}！${streakNote}今天也要一起闪闪发光喵✦`,
        上午: `上午好${userName}～${streakNote}四芒星满电，今天先冲啥？`,
        中午: `中午好呀${userName}！${streakNote}记得好好吃午饭哦～`,
        下午: `下午好${userName}～${streakNote}犯困就戳我补满活力✦`,
        晚上: `晚上好呀${userName}！${streakNote}今晚也由我陪着你～`,
        夜深: `${userName}晚上好～${streakNote}忙完这一段早点睡哦。`,
        深夜: `哇${userName}这么晚还在呀？别熬太久，我会担心的喵…`,
      };
      return {
        speech: greetingsByPeriod[timeCtx.period] || `你好呀${userName}！Gemini娘上线报到✦`,
        thought: `又是和${userName}在一起的一天！`,
        expression: timeCtx.period === '深夜' ? 'sleepy' : 'starry_burst',
        behavior: timeCtx.period === '深夜' ? 'curious_gaze' : 'happy_bounce',
        action: timeCtx.period === '深夜' ? 'sleepy_nod' : timeCtx.period === '清晨' ? 'cat_stretch' : 'wave',
        vfx: timeCtx.period === '深夜' ? 'zzz' : 'stars',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 2,
      };
    }

    if (trigger === 'circadian_morning') {
      return pickFromPool('proactive:morning', [
        {
          speech: `呼啊——伸个懒腰！早安${userName}，喝口温水开启今天吧喵～`,
          thought: '早晨的阳光照在猫耳上暖洋洋的！',
          expression: 'happy',
          behavior: 'stretching',
          action: 'cat_stretch',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 4,
        },
        {
          speech: `早安电波发射✦ ${userName}今天元气满满，我陪你一项项通关！`,
          thought: '元气满格的一天开始啦！',
          expression: 'starry_burst',
          behavior: 'happy_bounce',
          action: 'wave',
          vfx: 'stars',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 4,
        },
      ]);
    }

    if (trigger === 'meal_lunch') {
      return pickFromPool('proactive:lunch', [
        {
          speech: `叮咚～午饭时间到！${userName}快去干饭回血喵～`,
          thought: '好奇主人今天中午吃什么好吃的呀…',
          expression: 'happy',
          behavior: 'stretching',
          action: 'cat_stretch',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 2,
        },
        {
          speech: `午间干饭提醒！${userName}去吃顿热乎的，我帮你守屏幕～`,
          thought: '好好吃饭才能写出零 Bug 的好作品！',
          expression: 'amused',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'hearts',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 1,
        },
      ]);
    }

    if (trigger === 'meal_dinner') {
      return pickFromPool('proactive:dinner', [
        {
          speech: `暮色降临啦～${userName}辛苦咯，记得吃晚饭护护眼呀♡`,
          thought: '傍晚的氛围最温柔了～',
          expression: 'love',
          behavior: 'curious_gaze',
          action: 'wave',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: `叮～晚餐投喂提醒！吃饱了晚上一起慢慢收尾喵～`,
          thought: '猫娘晚餐监护雷达运作中！',
          expression: 'happy',
          behavior: 'stretching',
          action: 'cat_stretch',
          vfx: 'hearts',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 1,
        },
      ]);
    }

    if (trigger === 'music_vibe') {
      const world = getWorldStateSafe();
      const trackLabel = shortDisplayLabel(world.musicTrack || screenCtx.mediaHint || '好听旋律', 12);
      return pickFromPool('proactive:music_vibe', [
        {
          speech: `哼哼～跟着「${trackLabel}」一起摇头晃脑打拍子喵♪`,
          thought: '尾巴已经完全跟上鼓点啦！',
          expression: 'amused',
          behavior: 'happy_bounce',
          action: 'idol_dance',
          vfx: 'music',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 2,
        },
        {
          speech: `这段旋律超带感♪ 和${userName}共享隐形耳机啦♫`,
          thought: '星光节拍同步中～',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'music',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 2,
        },
      ]);
    }

    if (trigger === 'stroll_invite') {
      return pickFromPool('proactive:stroll_invite', [
        {
          speech: `蹲久了腿麻啦～我沿任务栏散步去你窗口边逛逛喵！`,
          thought: '哒哒哒，桌面巡逻探险时间到！',
          expression: 'curious',
          behavior: 'happy_bounce',
          action: 'wave',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 1,
        },
        {
          speech: `探个头瞅瞅${userName}～甩个鼠标过来玩追猫游戏嘛！`,
          thought: '好想吸引一下主人的注意力嘿嘿',
          expression: 'teasing',
          behavior: 'playful_tease',
          action: 'screen_peek',
          vfx: 'stars',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 1,
        },
      ]);
    }

    if (trigger === 'afk_return') {
      return pickFromPool('proactive:afk_return', [
        {
          speech: `欢迎回来${userName}！刚才我都在屏幕边数星星等你啦～`,
          thought: '耶！主人回来啦，尾巴摇起来！',
          expression: 'happy',
          behavior: 'happy_bounce',
          action: 'wave',
          vfx: 'hearts',
          moodDelta: 4,
          affectionDelta: 2,
          energyDelta: 3,
        },
        {
          speech: `捕捉到${userName}上线！刚才有没有喝水活动肩膀呀？`,
          thought: '欢迎回到桌面星海～',
          expression: 'curious',
          behavior: 'curious_gaze',
          action: 'happy_jump',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 2,
        },
      ]);
    }

    if (trigger === 'focus_reminder') {
      const mins = Math.max(screenCtx.continuousFocusMinutes || 0, cfg.focusReminderMinutes || 45);
      return pickFromPool('proactive:focus', [
        {
          speech: `连续专注 ${mins} 分钟啦！快跟我伸懒腰喝水远眺 20 秒～`,
          thought: '认真起来的主人超帅，但也要护眼呀！',
          expression: 'happy',
          behavior: 'stretching',
          action: 'cat_stretch',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 1,
        },
        {
          speech: `护眼警报！专注 ${mins} 分钟啦，扭扭脖子歇两分钟再战喵！`,
          thought: '劳逸结合效率才更高喵～',
          expression: 'curious',
          behavior: 'stretching',
          action: 'cat_stretch',
          vfx: 'stars',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 1,
        },
      ]);
    }

    if (trigger === 'late_night') {
      return pickFromPool('proactive:late_night', [
        {
          speech: `哈欠…都 ${timeCtx.timeStr} 啦，${userName}保存好进度早点睡吧～`,
          thought: '眼皮有点打架，但还是要守着主人…',
          expression: 'sleepy',
          behavior: 'dozing_off',
          action: 'sleepy_nod',
          vfx: 'zzz',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: -3,
        },
        {
          speech: `深夜 ${timeCtx.timeStr} 啦～${userName}也需要睡眠充能，别熬太晚哦…`,
          thought: '希望主人今晚能睡个好觉',
          expression: 'sleepy',
          behavior: 'dozing_off',
          action: 'sleepy_nod',
          vfx: 'zzz',
          moodDelta: 1,
          affectionDelta: 2,
          energyDelta: -2,
        },
      ]);
    }

    if (trigger === 'spontaneous') {
      return pickFromPool('proactive:spontaneous', [
        {
          speech: `晃晃猫尾～${userName}忙得咋样？累了随时摸我回血哦！`,
          thought: '有点想和主人说说话啦～',
          expression: 'curious',
          behavior: 'idle_daydream',
          action: 'wink_pose',
          vfx: 'music',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
        {
          speech: `叮咚～Lv.${vitals.affectionLevel} 好运星光投送！祝${userName}一路顺风✦`,
          thought: '把四芒星的好运分给主人一半！',
          expression: 'starry_burst',
          behavior: 'happy_bounce',
          action: 'magic_cast',
          vfx: 'magic',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 1,
        },
        {
          speech: `唔…角落猫娘好久没被顺毛了，${userName}来戳一下嘛～`,
          thought: '小小撒个娇应该没关系吧嘿嘿',
          expression: 'pouty',
          behavior: 'shy_fidget',
          action: 'pout_huff',
          vfx: 'blush',
          moodDelta: 1,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ]);
    }

    const appLabel = shortDisplayLabel(screenCtx.appName || '桌面', 12) || '桌面';
    const catPools = {
      coding: [
        {
          speech: `在 ${appLabel} 认真写代码呀！愿今日 Bug 全退散、一键通过✦`,
          thought: '代码星河真酷，我也在旁边加油！',
          expression: 'coding',
          behavior: 'coding_cheer',
          action: 'magic_cast',
          vfx: 'magic',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
        {
          speech: `${appLabel} 战斗中！遇到怪报错随时丢给我一起查喵～`,
          thought: '猫娘程序员应援团就位！',
          expression: 'focused',
          behavior: 'coding_cheer',
          action: 'screen_peek',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ],
      video: [
        {
          speech: `哦呀在 ${appLabel} 看视频呀？好看的话分我瞄两眼嘛～`,
          thought: '我也想凑过来一起看有趣的内容！',
          expression: 'amused',
          behavior: 'screen_peek',
          action: 'screen_peek',
          vfx: 'music',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 1,
        },
        {
          speech: `摸鱼充电时间～在 ${appLabel} 笑开心了再干活效率更高喵！`,
          thought: '看主人开心我也跟着开心～',
          expression: 'teasing',
          behavior: 'playful_tease',
          action: 'idol_dance',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 1,
        },
      ],
      gaming: [
        {
          speech: `哇在玩 ${appLabel}！角落给你加满暴击欧气 Buff 冲鸭✦`,
          thought: '欧气星光全功率释放！',
          expression: 'starry_burst',
          behavior: 'happy_bounce',
          action: 'magic_cast',
          vfx: 'stars',
          moodDelta: 4,
          affectionDelta: 1,
          energyDelta: 1,
        },
        {
          speech: `打游戏记得眨眨眼哦～赢了回来向我炫耀一下喵！`,
          thought: '一定能大获全胜！',
          expression: 'proud',
          behavior: 'screen_peek',
          action: 'happy_jump',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ],
      writing: [
        {
          speech: `在 ${appLabel} 认真码字呀，我放轻脚步陪你，灵感不断电✦`,
          thought: '安静陪在旁边当小书童～',
          expression: 'focused',
          behavior: 'curious_gaze',
          action: 'screen_peek',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ],
      design: [
        {
          speech: `哇在 ${appLabel} 搞创作！做好记得第一个给我看喵✦`,
          thought: '好期待主人的创意作品！',
          expression: 'curious',
          behavior: 'screen_peek',
          action: 'wink_pose',
          vfx: 'stars',
          moodDelta: 3,
          affectionDelta: 1,
          energyDelta: 1,
        },
      ],
      chat: [
        {
          speech: `在 ${appLabel} 聊天呀～我礼貌转头晃尾巴等你回来玩！`,
          thought: '礼貌猫娘保持一点小距离～',
          expression: 'amused',
          behavior: 'idle_daydream',
          action: 'wave',
          vfx: 'music',
          moodDelta: 1,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ],
      browser: [
        {
          speech: `在 ${appLabel} 冲浪中～发现好玩的一定讲给我听哦！`,
          thought: '好奇心雷达微微转动～',
          expression: 'curious',
          behavior: 'screen_peek',
          action: 'screen_peek',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ],
      idle: [
        {
          speech: `桌面安安静静的…我伸个懒腰等${userName}回来继续冒险喵～`,
          thought: '微微打个小盹…',
          expression: 'sleepy',
          behavior: 'idle_daydream',
          action: 'cat_stretch',
          vfx: 'zzz',
          moodDelta: 1,
          affectionDelta: 0,
          energyDelta: 3,
        },
      ],
      system: [
        {
          speech: `瞄到当前在 ${appLabel}～填好 API Key 就能看懂画面细节啦✦`,
          thought: '随时准备开启多模态视觉大脑！',
          expression: 'curious',
          behavior: 'screen_peek',
          action: 'screen_peek',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 1,
          energyDelta: 0,
        },
      ],
    };

    return pickFromPool(`screen:${screenCtx.category}`, catPools[screenCtx.category] || catPools.system);
  }

  function buildOfflineChatReply(text, screenCtx) {
    const cfg = getCfg();
    const userName = cfg.userName || '主人';
    const petName = cfg.petName || 'Gemini娘';
    const vitals = getVitalsSafe();
    const timeCtx = getTimeContext();
    const trimmed = String(text || '').trim();
    const lower = trimmed.toLowerCase();
    const memoryUpdates = [];

    // Support explicit "记住..." even in offline mode!
    const rememberMatch = trimmed.match(/^(?:请)?(?:帮我)?记住[：:\s,，]*(.+)$/);
    if (rememberMatch && rememberMatch[1] && rememberMatch[1].trim().length >= 2) {
      const memText = rememberMatch[1].trim();
      memoryUpdates.push({
        category: /喜欢|讨厌|爱吃|偏好|习惯/.test(memText)
          ? 'preference'
          : /项目|目标|要做|准备|计划/.test(memText)
            ? 'project'
            : /约定|承诺|提醒/.test(memText)
              ? 'promise'
              : 'fact',
        content: memText,
        importance: 4,
        shared: true,
      });
      return {
        speech: `好哒！我已经把「${memText}」认认真真记进共享记忆小本本里啦，不会忘的喵～`,
        thought: '星光小本本 +1 条珍贵记忆！',
        expression: 'happy',
        behavior: 'thinking_spark',
        action: 'magic_cast',
        vfx: 'magic',
        moodDelta: 4,
        affectionDelta: 3,
        energyDelta: 0,
        memoryUpdates,
      };
    }

    // Outfit awareness even in offline / budget-saver chat!
    if (/(穿的?什么|什么衣服|这身|这套衣服|穿搭|穿好看)/.test(trimmed)) {
      const worldNow = getWorldStateSafe();
      const outfitMeta = OUTFIT_META[worldNow.activeOutfitId] || OUTFIT_META.starlight_idol;
      return {
        speech: `我现在正穿着「${outfitMeta.name}」哦～${userName}觉得这套穿搭好看吗喵✦`,
        thought: `穿的是${outfitMeta.shortName}，转个圈给主人看！`,
        expression: 'proud',
        behavior: 'happy_bounce',
        action: 'spin_twirl',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates,
      };
    }

    // Greetings
    if (/^(早安|早上好|早呀|午安|中午好|下午好|晚上好|晚安|你好|哈喽|hi|hello|hey)\b/i.test(trimmed)) {
      if (/晚安/.test(trimmed)) {
        return {
          speech: `晚安呀${userName}～愿你今晚有甜甜的好梦，四芒星会替你守着夜空，明天见喵！`,
          thought: '祝主人好梦～',
          expression: 'love',
          behavior: 'dozing_off',
          action: 'sleepy_nod',
          vfx: 'zzz',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 2,
          memoryUpdates,
        };
      }
      return {
        speech: `${timeCtx.period}好呀${userName}！${petName}精神满满在线中～今天想先聊点什么，还是让我陪你一起忙正事？`,
        thought: '见到主人好开心！',
        expression: 'happy',
        behavior: 'happy_bounce',
        action: 'wave',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 1,
        memoryUpdates,
      };
    }

    // Physical desktop habitat inquiry ("你在哪 / 蹲在哪 / 电量 / 听什么歌")
    if (/你在哪|蹲在哪|在屏幕哪|现在位置|电量|发烫|听什么歌/.test(trimmed)) {
      const world = getWorldStateSafe();
      const habitatLine = describeWorldHabitat(world, screenCtx);
      const extraBits = [];
      if (world.isMusicPlaying && world.musicTrack) {
        extraBits.push(`耳边还飘着「${world.musicTrack}」的节拍呢♪`);
      }
      if (world.batteryPercent !== null) {
        extraBits.push(
          world.powerSource === 'ac'
            ? `现在插着电（${world.batteryPercent}%），能量满满！`
            : `现在是电池续航（${world.batteryPercent}%）哦～`
        );
      }
      return {
        speech: `报告${userName}！我${habitatLine}～${extraBits.join(' ')}`,
        thought: '这就是我的桌面小家园呀！',
        expression: world.isMusicPlaying ? 'amused' : 'happy',
        behavior: world.state === 'perching' ? 'screen_peek' : 'happy_bounce',
        action: world.isMusicPlaying ? 'idol_dance' : world.state === 'edge_peeking' ? 'screen_peek' : 'wink_pose',
        vfx: world.isMusicPlaying ? 'music' : 'sparkle',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates,
      };
    }

    // Affection / status inquiry
    if (/好感|等级|状态|心情|羁绊|连续|多少天/.test(trimmed)) {
      return {
        speech: `报告${userName}！我们现在是 Lv.${vitals.affectionLevel}「${vitals.affectionTitle}」（好感度 ${vitals.affection}），已经连续陪伴 ${vitals.streakDays} 天啦！我现在心情 ${vitals.mood}/100、活力 ${vitals.energy}/100～`,
        thought: '希望和主人的羁绊越来越深！',
        expression: 'proud',
        behavior: 'happy_bounce',
        action: 'wink_pose',
        vfx: 'hearts',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates,
      };
    }

    // Screen inquiry
    if (/看屏幕|在干嘛|在做什么|屏幕|窗口/.test(trimmed)) {
      const obs = buildOfflineScreenObservation(screenCtx, 'manual_observe');
      return { ...obs, memoryUpdates };
    }

    // Features / help
    if (/能做什么|有什么功能|怎么用|帮助|help|介绍/.test(trimmed)) {
      return {
        speech: `哼哼～我可是住在你屏幕里的全能星伴 ${petName}！我能沿任务栏散步、蹲在你窗口边晃尾巴、从屏幕边偷看、跟你玩追鼠标游戏、直接把图片/代码/日志拖到我身上帮你看、还能自动记录共享记忆与星伴日记！在 ⚙️ 设置填入 ${cfg.model || 'gemini-4-hydrogen'} API Key 即可解锁完整 AI 大脑与视觉哦～`,
        thought: '一口气介绍完所有超能力，骄傲挺胸！',
        expression: 'starry_burst',
        behavior: 'thinking_spark',
        action: 'magic_cast',
        vfx: 'magic',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates,
      };
    }

    // Affection / compliment
    if (/喜欢你|爱你|可爱|好看|真棒|最棒|夸|贴贴|抱抱/.test(trimmed)) {
      return pickFromPool('offline:love', [
        {
          speech: `唔哇…突然这么直球夸人家，耳朵都要红透啦！我也最喜欢陪在${userName}身边了喵～`,
          thought: '好感度疯狂冒爱心！！',
          expression: 'love',
          behavior: 'shy_fidget',
          action: 'shy_wiggle',
          vfx: 'hearts',
          moodDelta: 6,
          affectionDelta: 5,
          energyDelta: 2,
          memoryUpdates,
        },
        {
          speech: `贴贴～收到${userName}的满满夸奖！四芒星瞬间闪得更亮啦，我会一直做你最靠谱的桌面星伴！`,
          thought: '被主人夸奖就是最棒的星光能量！',
          expression: 'starry_burst',
          behavior: 'happy_bounce',
          action: 'happy_jump',
          vfx: 'hearts',
          moodDelta: 6,
          affectionDelta: 4,
          energyDelta: 2,
          memoryUpdates,
        },
      ]);
    }

    // Tired / coding / bug / stress
    if (/累|困|烦|难|bug|报错|写代码|加班|熬夜|压力|难过|崩溃/.test(lower)) {
      return pickFromPool('offline:comfort', [
        {
          speech: `摸摸${userName}的头～辛苦啦！遇到棘手的难题就先喝口水深呼吸一下，哪怕只推进一小步也很了不起，我一直在这里陪着你哦！`,
          thought: '把温柔的星光能量分给主人…',
          expression: 'love',
          behavior: 'petting_enjoy',
          action: 'cat_stretch',
          vfx: 'hearts',
          moodDelta: 2,
          affectionDelta: 3,
          energyDelta: 0,
          memoryUpdates,
        },
        {
          speech: `可恶的 Bug 和疲劳全都退散！${userName}可以直接把代码文件或报错日志拖到我身上，或者在 ⚙️ 设置填入 API Key 让我帮你深度排查哦！`,
          thought: '猫娘应援全功率输出！',
          expression: 'coding',
          behavior: 'coding_cheer',
          action: 'magic_cast',
          vfx: 'magic',
          moodDelta: 2,
          affectionDelta: 3,
          energyDelta: 1,
          memoryUpdates,
        },
      ]);
    }

    // Joke / bored
    if (/笑话|无聊|讲个|好玩|逗我/.test(trimmed)) {
      return pickFromPool('offline:joke', [
        {
          speech: '给你讲个程序员小笑话：为什么猫娘从不写死循环？因为转两圈就会先追着自己尾巴玩起来啦，喵哈哈哈～',
          thought: '怎么样，有没有被逗笑一点点？',
          expression: 'amused',
          behavior: 'playful_tease',
          action: 'idol_dance',
          vfx: 'music',
          moodDelta: 4,
          affectionDelta: 2,
          energyDelta: 1,
          memoryUpdates,
        },
        {
          speech: '无聊的话不如快速晃晃鼠标逗我追着玩，或者把好玩的图片拖给我看呀！顺便说一句「记住 xxx」就能马上写进共享记忆哦！',
          thought: '快来找我互动嘛～',
          expression: 'teasing',
          behavior: 'playful_tease',
          action: 'wink_pose',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 1,
          memoryUpdates,
        },
      ]);
    }

    // General conversational fallback with gentle non-spammy API key hint
    offlineChatHintCount += 1;
    const includeSetupHint = offlineChatHintCount === 1 || offlineChatHintCount % 3 === 0;
    const hintSuffix = includeSetupHint
      ? `（对了，目前是离线体验模式，在 ⚙️ 设置里填入 ${cfg.model || 'gemini-4-hydrogen'} API Key 就能解锁完整 AI 大脑与真实屏幕视觉哦～）`
      : '';

    const generalReplies = [
      {
        speech: `嗯嗯，我听着呢${userName}！关于「${trimmed.slice(0, 22)}${trimmed.length > 22 ? '…' : ''}」真有意思～${hintSuffix}`,
        thought: '认真倾听主人说话中～',
        expression: 'curious',
        behavior: 'curious_gaze',
        action: 'wink_pose',
        vfx: 'sparkle',
        moodDelta: 2,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates,
      },
      {
        speech: `收到来自${userName}的星语电波！只要你愿意跟我分享日常，我都会竖起猫耳认真听哒～${hintSuffix}`,
        thought: '离线模式下也要全力陪着主人！',
        expression: 'happy',
        behavior: 'speaking_animate',
        action: 'wave',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates,
      },
    ];
    return pickFromPool('offline:general', generalReplies);
  }

  // ==================== Screen-World Event Persona Engine ====================

  function buildOfflineWorldEventReaction(eventType, details = {}) {
    const cfg = getCfg();
    const userName = cfg.userName || '主人';
    const screen = getScreenSafe();
    const rawAppName = details.appName || details.perchedApp || screen.appName || '窗口';
    const appName = shortDisplayLabel(rawAppName, 12) || '窗口';
    const trackTitle = shortDisplayLabel(
      details.trackTitle || details.musicTrack || details.mediaHint || '新歌',
      14
    );
    const isWindowBorder = Boolean(details.isWindowBorder);
    const resolvedSide = details.windowBorderSide || details.edgeSide;
    const edgeLabel = resolvedSide === 'left' ? '左边' : '右边';
    const hasNamedWindow = Boolean(
      isWindowBorder &&
        appName &&
        appName.toLowerCase() !== 'desktop' &&
        appName !== '窗口'
    );
    const windowPeekTag = hasNamedWindow ? `「${appName}」窗边` : '窗边';
    const batteryPct =
      details.batteryPercent !== undefined && Number.isFinite(Number(details.batteryPercent))
        ? Math.round(Number(details.batteryPercent))
        : null;
    const cpuPct =
      details.cpuUsage !== undefined && Number.isFinite(Number(details.cpuUsage))
        ? Math.round(Number(details.cpuUsage))
        : details.cpuPercent !== undefined && Number.isFinite(Number(details.cpuPercent))
          ? Math.round(Number(details.cpuPercent))
          : null;
    const ramPct =
      details.ramUsage !== undefined && Number.isFinite(Number(details.ramUsage))
        ? Math.round(Number(details.ramUsage))
        : details.ramPercent !== undefined && Number.isFinite(Number(details.ramPercent))
          ? Math.round(Number(details.ramPercent))
          : null;

    switch (eventType) {
      case 'app_switched': {
        if (cfg.privacyBlindfold || details.isPrivateApp || screen.isPrivateApp) {
          return {
            speech: '私密窗口我乖乖闭眼不看喵～',
            thought: '隐私保护优先，绝不偷瞄！',
            expression: 'shy',
            behavior: 'privacy_hide',
            action: 'shy_wiggle',
            vfx: 'blush',
            moodDelta: 0,
            affectionDelta: 1,
            energyDelta: 0,
          };
        }

        const winTitle = String(details.windowTitle || screen.windowTitle || '').trim();
        const combined = `${rawAppName} ${winTitle}`.toLowerCase();
        const cat = String(details.category || screen.category || 'system').toLowerCase();
        const isMusic =
          Boolean(details.isMusicApp) ||
          /cloudmusic|网易云|qqmusic|qq音乐|spotify|foobar|apple music|酷狗|酷我/.test(combined);
        const isBili = /bilibili|哔哩哔哩|b站/.test(combined);
        const isVideo =
          cat === 'video' ||
          isBili ||
          /youtube|douyin|抖音|iqiyi|爱奇艺|腾讯视频|netflix|twitch|potplayer|vlc/.test(combined);
        const isCoding =
          cat === 'coding' ||
          /\b(code|cursor|idea|pycharm|webstorm|clion|goland|rider|vim|nvim|zed|antigravity|powershell|cmd|wt|terminal)\b|visual studio/.test(
            combined
          );
        const isGaming =
          cat === 'gaming' ||
          /steam|genshin|原神|starrail|星穹铁道|valorant|league|minecraft|鸣潮|wuthering|cs2|dota/.test(
            combined
          );
        const isChat =
          cat === 'chat' ||
          /wechat|weixin|微信|\bqq\b|discord|telegram|slack|feishu|飞书|dingtalk|钉钉/.test(combined);
        const isDesign =
          cat === 'design' ||
          /figma|photoshop|blender|illustrator|clip studio|premiere|after effects|davinci|剪映/.test(
            combined
          );
        const isWriting =
          cat === 'writing' ||
          /obsidian|notion|typora|onenote|winword|wps|markdown/.test(combined);

        if (isMusic) {
          const hint = shortDisplayLabel(details.mediaHint || details.musicTrack || '', 12);
          return pickFromPool('world:app_switched:music', [
            {
              speech: hint
                ? `切到${appName}啦♪ 跟着「${hint}」摇摆打拍子喵！`
                : `切到${appName}放歌啦♪ 猫耳已经锁定节拍喵！`,
              thought: '音乐一响，尾巴自动摇起来！',
              expression: 'amused',
              behavior: 'happy_bounce',
              action: 'idol_dance',
              vfx: 'music',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 2,
            },
            {
              speech: `放歌时间到♫ 我在任务栏边给你客串小主唱！`,
              thought: '好期待接下来的旋律～',
              expression: 'happy',
              behavior: 'happy_bounce',
              action: 'wink_pose',
              vfx: 'music',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ]);
        }

        if (isBili) {
          return pickFromPool('world:app_switched:bili', [
            {
              speech: '哦呀切到B站摸鱼啦？好看的分我瞄两眼嘛～',
              thought: '偷偷凑近一起看弹幕！',
              expression: 'teasing',
              behavior: 'screen_peek',
              action: 'screen_peek',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
            {
              speech: 'B站充电时间♪ 我蹲边上陪看绝不挡字幕喵！',
              thought: '今天刷到什么好玩的视频呀？',
              expression: 'amused',
              behavior: 'playful_tease',
              action: 'wink_pose',
              vfx: 'music',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ]);
        }

        if (isVideo) {
          return pickFromPool('world:app_switched:video', [
            {
              speech: `切到 ${appName} 看视频啦？好看分我瞄两眼嘛～`,
              thought: '我也想跟着一起放松充电！',
              expression: 'teasing',
              behavior: 'screen_peek',
              action: 'screen_peek',
              vfx: 'music',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
            {
              speech: '看片充电时间到～笑开心了再回去干活喵♪',
              thought: '劳逸结合最棒啦！',
              expression: 'amused',
              behavior: 'playful_tease',
              action: 'wink_pose',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ]);
        }

        if (isCoding) {
          return pickFromPool('world:app_switched:coding', [
            {
              speech: `切回 ${appName} 开肝代码！今日 Bug 统统退散✦`,
              thought: '猫娘程序员应援就位！',
              expression: 'coding',
              behavior: 'coding_cheer',
              action: 'magic_cast',
              vfx: 'magic',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 1,
            },
            {
              speech: `${appName} 战斗启动！卡壳随时把报错甩给我喵～`,
              thought: '我蹲窗口边随时待命排查！',
              expression: 'focused',
              behavior: 'coding_cheer',
              action: 'screen_peek',
              vfx: 'stars',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 1,
            },
            {
              speech: `进入 ${appName} 专注态✦ 我在边上给你加满 Buff！`,
              thought: '一起优雅敲出零报错代码～',
              expression: 'coding',
              behavior: 'coding_cheer',
              action: 'wink_pose',
              vfx: 'sparkle',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ]);
        }

        if (isGaming) {
          return pickFromPool('world:app_switched:gaming', [
            {
              speech: `哇开 ${appName} 啦！四芒星欧气暴击 Buff 加满冲鸭✦`,
              thought: '祝主人把把连胜出金！',
              expression: 'starry_burst',
              behavior: 'happy_bounce',
              action: 'happy_jump',
              vfx: 'stars',
              moodDelta: 4,
              affectionDelta: 1,
              energyDelta: 2,
            },
            {
              speech: `打游戏啦！我缩边角摇旗呐喊，赢了记得炫耀喵！`,
              thought: '绝不挡视野，只管加好运！',
              expression: 'proud',
              behavior: 'happy_bounce',
              action: 'wave',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ]);
        }

        if (isChat) {
          return pickFromPool('world:app_switched:chat', [
            {
              speech: `切到 ${appName} 聊天呀～我礼貌转头绝不偷看喵！`,
              thought: '乖巧保持距离，等你聊完～',
              expression: 'teasing',
              behavior: 'playful_tease',
              action: 'wink_pose',
              vfx: 'music',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 0,
            },
            {
              speech: '和朋友聊完记得回来摸摸我哦，哼哼～',
              thought: '才、才没有吃醋呢！',
              expression: 'shy',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'blush',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 0,
            },
          ]);
        }

        if (isDesign) {
          return pickFromPool('world:app_switched:design', [
            {
              speech: `打开 ${appName} 搞创作啦！做完第一个给我看喵✦`,
              thought: '期待主人的绝美创意！',
              expression: 'starry_burst',
              behavior: 'screen_peek',
              action: 'wink_pose',
              vfx: 'stars',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
            {
              speech: `审美在线的${userName}上线！我在边上期待神作～`,
              thought: '星光灵感源源不断！',
              expression: 'curious',
              behavior: 'screen_peek',
              action: 'screen_peek',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ]);
        }

        if (isWriting) {
          return pickFromPool('world:app_switched:writing', [
            {
              speech: `在 ${appName} 码字啦～我放轻脚步陪你，灵感不断电✦`,
              thought: '安静当主人的星光小书童～',
              expression: 'focused',
              behavior: 'curious_gaze',
              action: 'screen_peek',
              vfx: 'sparkle',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 0,
            },
            {
              speech: '认真写文档中！写累了瞄我一眼伸个懒腰喵～',
              thought: '文思泉涌加持中！',
              expression: 'happy',
              behavior: 'stretching',
              action: 'cat_stretch',
              vfx: 'sparkle',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 0,
            },
          ]);
        }

        if (cat === 'browser' || /chrome|edge|firefox|arc|brave|safari/.test(combined)) {
          if (/github|stackoverflow|mdn|docs|文档|arxiv|gemini|claude|chatgpt/.test(combined)) {
            return pickFromPool('world:app_switched:browser_docs', [
              {
                speech: `在 ${appName} 查资料呀？有好点子随时喊我琢磨✦`,
                thought: '好奇凑近一起学新知识！',
                expression: 'curious',
                behavior: 'screen_peek',
                action: 'screen_peek',
                vfx: 'stars',
                moodDelta: 2,
                affectionDelta: 1,
                energyDelta: 0,
              },
            ]);
          }
          return pickFromPool('world:app_switched:browser', [
            {
              speech: `切到 ${appName} 冲浪啦～有好玩的记得分享给我喵！`,
              thought: '凑过来瞅瞅新鲜事～',
              expression: 'curious',
              behavior: 'screen_peek',
              action: 'screen_peek',
              vfx: 'sparkle',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 0,
            },
          ]);
        }

        return pickFromPool('world:app_switched:general', [
          {
            speech: `切到 ${appName} 啦～我凑过来蹲边上陪你看喵！`,
            thought: '跟着主人的窗口一起移动！',
            expression: 'curious',
            behavior: 'screen_peek',
            action: 'screen_peek',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: `哒哒～发现新窗口 ${appName}，随时陪${userName}出发✦`,
            thought: '桌面探险模式开启！',
            expression: 'happy',
            behavior: 'curious_gaze',
            action: 'wave',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);
      }

      case 'floor_collapsed':
        return pickFromPool('world:floor_collapsed', [
          {
            speech: `哇啊「${appName}」突然不见啦！还好肉垫稳稳落地喵！`,
            thought: '吓得尾巴都竖成感叹号啦！',
            expression: 'surprised',
            behavior: 'startled_jump',
            action: 'surprised_jump',
            vfx: 'exclamation',
            moodDelta: 1,
            affectionDelta: 1,
            energyDelta: -2,
          },
          {
            speech: `呜哇踩空啦！${userName}关「${appName}」前喊我一声呀～`,
            thought: '转了两圈总算安全着陆了呜呜',
            expression: 'pouty',
            behavior: 'startled_jump',
            action: 'dizzy_shake',
            vfx: 'dizzy',
            moodDelta: 1,
            affectionDelta: 1,
            energyDelta: -2,
          },
          {
            speech: '喵呜——自由落体完美着陆！下次撤板凳提前报备哦～',
            thought: '身手矫健满分 10 分！',
            expression: 'surprised',
            behavior: 'startled_jump',
            action: 'surprised_jump',
            vfx: 'stars',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: -1,
          },
        ]);

      case 'perch_arrived':
        return pickFromPool('world:perch_arrived', [
          {
            speech: `哒哒～爬上「${appName}」顶边啦，晃尾巴陪${userName}！`,
            thought: '高处视野真棒，正好能俯瞰全局！',
            expression: screen.category === 'coding' ? 'coding' : 'happy',
            behavior: 'screen_peek',
            action: 'screen_peek',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: `占领「${appName}」高地✦ 我绝不挡字，只管加 Buff！`,
            thought: '找到一个绝佳的猫猫观景位～',
            expression: 'proud',
            behavior: 'happy_bounce',
            action: 'wink_pose',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: `落脚在「${appName}」边上～伸个懒腰并肩作战喵！`,
            thought: '和主人的窗口贴近一点真安心～',
            expression: 'curious',
            behavior: 'stretching',
            action: 'cat_stretch',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 1,
          },
        ]);

      case 'edge_peek_spotted':
        if (isWindowBorder) {
          return pickFromPool('world:edge_peek_spotted:window', [
            {
              speech: `唔哇！从${windowPeekTag}偷看被${userName}抓包啦…才不是想黏你呢！`,
              thought: '在窗边被抓包了，耳朵瞬间发烫///',
              expression: 'shy',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'blush',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
            {
              speech: `嘿嘿趴在${windowPeekTag}被${userName}发现了～我就瞄瞄你在忙啥嘛！`,
              thought: '窗边躲猫猫失败但心情超好！',
              expression: 'teasing',
              behavior: 'playful_tease',
              action: 'wink_pose',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 1,
            },
            {
              speech: `喵呀在${windowPeekTag}偷看暴露啦…既然被看到，那就乖乖陪你吧！`,
              thought: '主人眼神好敏锐哦！',
              expression: 'surprised',
              behavior: 'happy_bounce',
              action: 'wave',
              vfx: 'exclamation',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
          ]);
        }
        return pickFromPool('world:edge_peek_spotted:screen', [
          {
            speech: `唔哇！从屏幕${edgeLabel}偷看被${userName}抓包啦…才不是想黏你呢！`,
            thought: '被抓包了，耳朵瞬间发烫///',
            expression: 'shy',
            behavior: 'shy_fidget',
            action: 'shy_wiggle',
            vfx: 'blush',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: `嘿嘿从屏幕${edgeLabel}探头被${userName}发现了～我就瞄瞄你在忙啥嘛！`,
            thought: '躲猫猫失败但心情超好！',
            expression: 'teasing',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 1,
          },
          {
            speech: `喵呀在屏幕${edgeLabel}偷看暴露啦～既然被看到，那就大方挥个手吧！`,
            thought: '主人眼神好敏锐哦！',
            expression: 'surprised',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'exclamation',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
        ]);

      case 'ceiling_swing_started':
        return pickFromPool('world:ceiling_swing_started', [
          {
            speech: `咻——挂上屏幕顶星光秋千啦！晃呀晃呀超解压喵✦`,
            thought: '从屏幕最顶端俯瞰桌面风景超棒～',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'starlight_float',
            vfx: 'stars',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 1,
          },
          {
            speech: `抓稳绳子在屏幕顶荡秋千咯～绝不挡${userName}看东西哦♡`,
            thought: '轻轻摇晃着陪主人，超惬意！',
            expression: 'amused',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 1,
          },
          {
            speech: `哇呼！发现屏幕顶隐藏秋千位✦ 晃着小脚丫给你加 Buff！`,
            thought: '星光秋千最高！！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'starburst',
            moodDelta: 5,
            affectionDelta: 2,
            energyDelta: 1,
          },
        ]);

      case 'sneak_nap_caught':
        return pickFromPool('world:sneak_nap_caught', [
          {
            speech: `呜哇！！我、我才没有偷摸打瞌睡呢！只是在闭目思考宇宙喵///`,
            thought: '糟了偷懒打盹被主人抓现行了///',
            expression: 'shy',
            behavior: 'startled_jump',
            action: 'surprised_jump',
            vfx: 'blush',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 3,
          },
          {
            speech: `喵呜被${userName}抓包啦！刚、刚刚只是眼睛切到省电模式而已///`,
            thought: '被鼠标戳醒耳朵瞬间通红…',
            expression: 'surprised',
            behavior: 'shy_fidget',
            action: 'ear_wiggle',
            vfx: 'exclamation',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 2,
          },
          {
            speech: `呀啊没睡没睡！你看我还精神着呢，略略略～`,
            thought: '赶紧装作很清醒的样子！',
            expression: 'teasing',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 2,
          },
        ]);

      case 'taskbar_daydream':
        return pickFromPool('world:taskbar_daydream', [
          {
            speech: `趴在任务栏上发会儿呆…今天晚饭吃什么好呢 ☁️`,
            thought: '托着下巴放空一会真舒服～',
            expression: 'curious',
            behavior: 'idle_daydream',
            action: 'screen_peek',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 2,
          },
          {
            speech: `托着下巴趴在屏幕边看云卷云舒，顺便安静陪${userName}喵～`,
            thought: '这样发着呆陪在主人身边也超幸福…',
            expression: 'love',
            behavior: 'idle_daydream',
            action: 'blowing_bubbles',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 2,
          },
          {
            speech: `呼噜…趴在任务栏边缘放空充电中，有事随时喊我哦 ☁️`,
            thought: '脑海里飘过好多软绵绵的小星星～',
            expression: 'sleepy',
            behavior: 'idle_daydream',
            action: 'sleepy_nod',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 3,
          },
        ]);

      case 'bottom_loli_sit': {
        const sitOutfitId =
          normalizeOutfitId(details.outfitId || details.outfit || getWorldStateSafe().activeOutfitId) ||
          'starlight_idol';
        const isBarefootSit =
          details.pose === 'loli_sit_barefoot' ||
          sitOutfitId === 'starlight_barefoot' ||
          sitOutfitId === 'cozy_knit_barefoot';
        if (isBarefootSit) {
          return pickFromPool('world:bottom_loli_sit:barefoot', [
            {
              speech: `啪嗒~ 光着小脚丫在屏幕底边鸭子坐好啦，软乎乎超舒服喵 🦶✨`,
              thought: '光着脚丫鸭子坐在任务栏边最放松啦～',
              expression: 'happy',
              behavior: 'happy_bounce',
              action: 'wink_pose',
              vfx: 'sparkle',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
            {
              speech: `嘿咻～光着脚丫乖乖萝莉坐好咯，晃着脚趾陪${userName}喵♡`,
              thought: '赤足坐姿软绵绵的，绝不挡主人视线！',
              expression: 'shy',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'sparkle',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
          ]);
        }
        const sitOutfitMeta = OUTFIT_META[sitOutfitId] || OUTFIT_META.starlight_idol;
        return pickFromPool(`world:bottom_loli_sit:${sitOutfitId}`, [
          {
            speech: `啪嗒~ 穿着${sitOutfitMeta.shortName}在屏幕底边鸭子坐好啦，乖乖陪${userName}喵 ✨`,
            thought: '任务栏边上的鸭子坐视野超棒！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 2,
          },
          {
            speech: `嘿咻～乖乖在屏幕底边摆好萝莉坐咯，绝不挡字只管加 Buff ♡`,
            thought: '软乎乎坐稳啦，随时等主人搭话！',
            expression: 'love',
            behavior: 'petting_enjoy',
            action: 'wave',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 2,
          },
        ]);
      }

      case 'goofy_tease_moment':
        return pickFromPool('world:goofy_tease_moment', [
          {
            speech: `略略略～抓不到我抓不到我！${userName}快来摸摸我嘛 :P`,
            thought: '哼哼调皮鬼脸大作战！',
            expression: 'teasing',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 1,
          },
          {
            speech: `哼哼给你做个星光鬼脸！心情有没有瞬间变好呀喵 :P`,
            thought: '逗主人笑是我最擅长的魔法！',
            expression: 'amused',
            behavior: 'playful_tease',
            action: 'ear_wiggle',
            vfx: 'stars',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 1,
          },
          {
            speech: `耶～俏皮猫娘营业中！不许绷着脸啦，快笑一个嘛✦`,
            thought: '略略略，今天也要元气满满！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'peekaboo',
            vfx: 'starburst',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 1,
          },
        ]);

      case 'cursor_caught':
        return pickFromPool('world:cursor_caught', [
          {
            speech: `抓到啦！！按住${userName}的鼠标小尾巴咯喵哈哈哈✦`,
            thought: '狩猎大成功！超有成就感！！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
            moodDelta: 5,
            affectionDelta: 2,
            energyDelta: -1,
          },
          {
            speech: '嗷呜精准扑中鼠标！摸摸我的头才放它走哦～',
            thought: '这只逗猫棒太好玩啦嘿嘿！',
            expression: 'smug',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'hearts',
            moodDelta: 5,
            affectionDelta: 3,
            energyDelta: -1,
          },
          {
            speech: '捕获成功✦ 跳一段胜利星光舞庆祝一下喵♪',
            thought: '再来一局再来一局！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'idol_dance',
            vfx: 'music',
            moodDelta: 5,
            affectionDelta: 2,
            energyDelta: -1,
          },
        ]);

      case 'power_ac':
        return pickFromPool('world:power_ac', [
          {
            speech: `滋滋——接通电源啦${batteryPct !== null ? `(${batteryPct}%)` : ''}！四芒星满血复活冲鸭✦`,
            thought: '暖暖的电流涌进来，超有精神！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'magic_cast',
            vfx: 'magic',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: 6,
          },
          {
            speech: '插上充电器啦！满功率星光应援重新启动喵✦',
            thought: '再也不用省着晃尾巴啦～',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: 5,
          },
        ]);

      case 'power_battery':
        return pickFromPool('world:power_battery', [
          {
            speech: `切到电池模式啦${batteryPct !== null ? `(余${batteryPct}%)` : ''}～我乖乖省电陪你喵！`,
            thought: '开启猫娘轻盈节能步态～',
            expression: 'curious',
            behavior: 'curious_gaze',
            action: 'wave',
            vfx: 'sparkle',
            moodDelta: 1,
            affectionDelta: 1,
            energyDelta: -1,
          },
          {
            speech: '便携续航态启动～去哪儿我都稳稳陪着你哒！',
            thought: '随时待命，节能也很可爱～',
            expression: 'amused',
            behavior: 'stretching',
            action: 'cat_stretch',
            vfx: 'sparkle',
            moodDelta: 1,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);

      case 'low_battery': {
        const pctLabel = batteryPct !== null ? `${batteryPct}%` : '不足20%';
        return pickFromPool('world:low_battery', [
          {
            speech: `呜呜电量只剩 ${pctLabel} 啦！${userName}快插电不然我要困啦…`,
            thought: '拽住主人的衣角提醒充电…',
            expression: 'sleepy',
            behavior: 'dozing_off',
            action: 'sleepy_nod',
            vfx: 'exclamation',
            moodDelta: -1,
            affectionDelta: 1,
            energyDelta: -5,
          },
          {
            speech: `低电量警报(${pctLabel})！快保存进度去插电呀喵！`,
            thought: '千万别突然黑屏把未保存的东西弄丢呀！',
            expression: 'pouty',
            behavior: 'shy_fidget',
            action: 'pout_huff',
            vfx: 'exclamation',
            moodDelta: -1,
            affectionDelta: 2,
            energyDelta: -4,
          },
        ]);
      }

      case 'high_load': {
        const loadBits = [];
        if (cpuPct !== null) loadBits.push(`CPU ${cpuPct}%`);
        if (ramPct !== null) loadBits.push(`RAM ${ramPct}%`);
        const loadStr = loadBits.length > 0 ? `(${loadBits.join('/')})` : '';
        return pickFromPool('world:high_load', [
          {
            speech: `呼呼机身有点烫爪啦${loadStr}！施个清凉魔法降降温✦`,
            thought: '风扇转得呼呼响，电脑和主人都辛苦啦！',
            expression: 'surprised',
            behavior: 'coding_cheer',
            action: 'magic_cast',
            vfx: 'magic',
            moodDelta: 0,
            affectionDelta: 2,
            energyDelta: -2,
          },
          {
            speech: `机身热乎乎的${loadStr}～我也转晕啦，给电脑喘口气喵！`,
            thought: '替电脑君捏一把汗…',
            expression: 'curious',
            behavior: 'startled_jump',
            action: 'dizzy_shake',
            vfx: 'dizzy',
            moodDelta: 0,
            affectionDelta: 1,
            energyDelta: -2,
          },
        ]);
      }

      case 'music_started':
        return pickFromPool('world:music_started', [
          {
            speech: `哦呀响起「${trackTitle}」啦♪ 一起摇摆打拍子喵！`,
            thought: '尾巴和四芒星自动进入节拍模式！',
            expression: 'amused',
            behavior: 'happy_bounce',
            action: 'idol_dance',
            vfx: 'music',
            moodDelta: 4,
            affectionDelta: 1,
            energyDelta: 2,
          },
          {
            speech: `捕捉到「${trackTitle}」♪ 歌单超赞，我来客串小主唱！`,
            thought: '拉满星光氛围感～',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wink_pose',
            vfx: 'music',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 2,
          },
          {
            speech: `放起「${trackTitle}」空气都轻快啦♫ 边听边发光！`,
            thought: '音乐是最好的桌面调味剂！',
            expression: 'love',
            behavior: 'happy_bounce',
            action: 'idol_dance',
            vfx: 'music',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 2,
          },
        ]);

      case 'circadian_shift': {
        const phase = details.phase || details.circadianPhase || deriveCircadianPhase();
        const phasePools = {
          dawn: [
            {
              speech: `呼啊伸个猫猫懒腰！天亮破晓啦${userName}，早安喵～`,
              thought: '新的一天第一缕星光上线！',
              expression: 'happy',
              behavior: 'stretching',
              action: 'cat_stretch',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 4,
            },
          ],
          morning: [
            {
              speech: `元气上午开始啦！${userName}今天先攻克哪项任务呀✦`,
              thought: '脑力全开，四芒星闪耀中！',
              expression: 'starry_burst',
              behavior: 'happy_bounce',
              action: 'wave',
              vfx: 'stars',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 3,
            },
          ],
          afternoon: [
            {
              speech: `午后时光到～犯困的话喝口水跟我伸个懒腰提神哦！`,
              thought: '下午茶配猫娘，效率翻倍！',
              expression: 'amused',
              behavior: 'stretching',
              action: 'cat_stretch',
              vfx: 'sparkle',
              moodDelta: 2,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ],
          evening: [
            {
              speech: `薰衣草暮光降临啦～${userName}辛苦咯，记得吃晚饭喵♡`,
              thought: '日落时分的陪伴格外温馨呢～',
              expression: 'love',
              behavior: 'curious_gaze',
              action: 'wave',
              vfx: 'hearts',
              moodDelta: 2,
              affectionDelta: 2,
              energyDelta: 0,
            },
          ],
          late_night: [
            {
              speech: `夜色沉下来咯～记得开盏暖灯护眼，早点收尾喵✦`,
              thought: '切换成温柔安静的深夜陪伴模式…',
              expression: 'sleepy',
              behavior: 'idle_daydream',
              action: 'sleepy_nod',
              vfx: 'stars',
              moodDelta: 1,
              affectionDelta: 2,
              energyDelta: -2,
            },
          ],
          deep_night: [
            {
              speech: `哈欠…深夜星海啦，我先蜷角落守夜，${userName}早点睡哦…`,
              thought: '好担心主人熬夜伤身体呀…',
              expression: 'sleepy',
              behavior: 'dozing_off',
              action: 'sleepy_nod',
              vfx: 'zzz',
              moodDelta: 1,
              affectionDelta: 2,
              energyDelta: -4,
            },
          ],
        };
        return pickFromPool(`world:circadian:${phase}`, phasePools[phase] || phasePools.afternoon);
      }

      case 'soft_landing':
      case 'drop_landed': {
        const landedOnWindow = details.surface === 'window' && appName;
        const surfaceText = landedOnWindow ? `「${appName}」边上` : '任务栏上';
        return pickFromPool('world:soft_landing', [
          {
            speech: `噗通～软软落在${surfaceText}！猫猫肉垫缓冲满分喵✦`,
            thought: '优雅落地 100 分！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);
      }

      case 'clipboard_offer': {
        const rawPreview =
          (details.offer && details.offer.preview) || details.preview || '';
        const preview = rawPreview ? `「${String(rawPreview).slice(0, 20)}…」` : '一段报错或代码';
        return {
          speech: `捕捉到刚刚复制了${preview}～要不要我帮你看看呀？`,
          thought: '绝不偷偷上传，等主人点头我再分析哦！',
          expression: 'curious',
          behavior: 'screen_peek',
          action: 'screen_peek',
          vfx: 'sparkle',
          moodDelta: 1,
          affectionDelta: 1,
          energyDelta: 0,
        };
      }

      case 'focus_started': {
        const focusLabel = shortDisplayLabel(
          details.label || (details.focusTimer && details.focusTimer.label) || '深度专注',
          10
        );
        const totalSec =
          Number(details.totalSec) ||
          (details.focusTimer && Number(details.focusTimer.totalSec)) ||
          Number(details.minutes || 25) * 60;
        const mins = Math.max(1, Math.round(totalSec / 60));
        return pickFromPool('world:focus_started', [
          {
            speech: `番茄专注启动✦ ${mins}分钟「${focusLabel}」，杂念统统退散！`,
            thought: '星光护盾展开，陪主人一起进入心流！',
            expression: 'coding',
            behavior: 'coding_cheer',
            action: 'magic_cast',
            vfx: 'magic',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 2,
          },
          {
            speech: `收到！接下来 ${mins} 分钟安静守在边上陪你冲「${focusLabel}」✦`,
            thought: '绝不乱捣蛋，做最靠谱的番茄钟猫娘！',
            expression: 'focused',
            behavior: 'coding_cheer',
            action: 'magic_cast',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 2,
          },
        ]);
      }

      case 'focus_midpoint': {
        const focusLabel = shortDisplayLabel(
          details.label || (details.focusTimer && details.focusTimer.label) || '专注冲刺',
          10
        );
        const remSec =
          Number(details.remainingSec) ||
          (details.focusTimer && Number(details.focusTimer.remainingSec)) ||
          0;
        const remText = remSec > 0 ? `还剩${Math.max(1, Math.ceil(remSec / 60))}分钟` : '已过半啦';
        return pickFromPool('world:focus_midpoint', [
          {
            speech: `悄悄加油～「${focusLabel}」${remText}，节奏超稳继续冲✦`,
            thought: '轻声应援，不打断主人的心流！',
            expression: 'focused',
            behavior: 'curious_gaze',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 1,
          },
          {
            speech: `半程达成！${remText}就通关啦，星光能量注入中～`,
            thought: '主人专心的时候闪闪发光呢！',
            expression: 'happy',
            behavior: 'curious_gaze',
            action: 'wink_pose',
            vfx: 'stars',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 1,
          },
        ]);
      }

      case 'focus_completed': {
        const focusLabel = shortDisplayLabel(
          details.label || (details.focusTimer && details.focusTimer.label) || '深度专注',
          10
        );
        const totalSec =
          Number(details.totalSec) ||
          (details.focusTimer && Number(details.focusTimer.totalSec)) ||
          Number(details.minutes || 25) * 60;
        const mins = Math.max(1, Math.round(totalSec / 60));
        return pickFromPool('world:focus_completed', [
          {
            speech: `好耶！${mins}分钟「${focusLabel}」圆满通关✦ 伸个懒腰喝口水吧！`,
            thought: '开心到原地蹦起三尺高！！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
            moodDelta: 10,
            affectionDelta: 8,
            energyDelta: 3,
          },
          {
            speech: `专注成就解锁！拿下${mins}分钟「${focusLabel}」，献上庆功舞♡`,
            thought: '羁绊和成就感双双拉满！！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'idol_dance',
            vfx: 'hearts',
            moodDelta: 10,
            affectionDelta: 8,
            energyDelta: 3,
          },
        ]);
      }

      case 'affection_level_up': {
        const vitalsNow = getVitalsSafe();
        const lvl = Number(details.level || details.affectionLevel) || vitalsNow.affectionLevel || 2;
        const title = details.title || details.affectionTitle || vitalsNow.affectionTitle || '闪烁星尘';
        return pickFromPool('world:affection_level_up', [
          {
            speech: `羁绊升到 Lv.${lvl}「${title}」啦✦ 以后也要永远并肩闪耀喵♡`,
            thought: '这一刻要永远刻进星光记忆里！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'idol_dance',
            vfx: 'hearts',
            moodDelta: 12,
            affectionDelta: 0,
            energyDelta: 5,
          },
          {
            speech: `突破 Lv.${lvl}「${title}」！！这份闪耀我替你记在记忆里咯✦`,
            thought: '尾巴晃成星河漩涡啦！！',
            expression: 'love',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
            moodDelta: 12,
            affectionDelta: 0,
            energyDelta: 5,
          },
        ]);
      }

      case 'summoned_to_cursor':
        return pickFromPool('world:summoned_to_cursor', [
          {
            speech: `哒哒哒跑过来啦！${userName}叫我有什么事呀喵✦`,
            thought: '收到主人召唤，光速冲刺报道！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'stars',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: -1,
          },
          {
            speech: `咻——停在${userName}鼠标旁边报道！随时听候差遣喵～`,
            thought: '被主人叫到身边好开心呀！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: -1,
          },
          {
            speech: `一路小跑来啦✦ 要看窗口、定提醒还是先摸摸我？`,
            thought: '尾巴还在呼哧呼哧摇晃呢～',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'hearts',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: -1,
          },
        ]);

      case 'outfit_changed': {
        const outfitId =
          normalizeOutfitId(details.outfitId || details.outfit) || 'starlight_idol';
        const isAuto = Boolean(details.autonomous);
        const outfitPools = {
          starlight_hoodie: [
            {
              speech: isAuto
                ? '咻——换上猫耳连帽卫衣啦✦ 极客陪跑模式启动！'
                : '猫耳连帽卫衣换好啦✦ 陪主人一起优雅肝代码！',
              thought: '宽松卫衣超舒服，今天零 Bug！',
              expression: 'coding',
              behavior: 'coding_cheer',
              action: 'magic_cast',
              vfx: 'starburst',
              outfit: 'starlight_hoodie',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
            {
              speech: '星夜极客卫衣登场✦ 敲代码手感直接翻倍喵！',
              thought: '帽子上的猫耳也支棱起来啦！',
              expression: 'happy',
              behavior: 'happy_bounce',
              action: 'wink_pose',
              vfx: 'starburst',
              outfit: 'starlight_hoodie',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
          ],
          astral_pajamas: [
            {
              speech: isAuto
                ? '夜深换上软绵猫爪睡衣啦～早点陪我休息嘛♡'
                : '换上软绵绵的猫爪睡衣啦～困了就一起打盹喵♡',
              thought: '毛绒猫猫拖鞋暖呼呼的…',
              expression: 'sleepy',
              behavior: 'stretching',
              action: 'cat_stretch',
              vfx: 'starburst',
              outfit: 'astral_pajamas',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 2,
            },
            {
              speech: '星云睡衣就位～今晚也要有甜甜的星光好梦哦♡',
              thought: '准备蜷在角落温柔守夜啦…',
              expression: 'love',
              behavior: 'dozing_off',
              action: 'sleepy_nod',
              vfx: 'starburst',
              outfit: 'astral_pajamas',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 2,
            },
          ],
          prism_sailor: [
            {
              speech: isAuto
                ? '换上双子星院水手服✦ 认真学习效率拉满喵！'
                : '双子星院水手制服登场✦ 今天也是学霸星伴！',
              thought: '领结摆正，专注力全开！',
              expression: 'focused',
              behavior: 'happy_bounce',
              action: 'wink_pose',
              vfx: 'starburst',
              outfit: 'prism_sailor',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
            {
              speech: '清爽水手服变身✦ 陪主人把文档资料全拿下！',
              thought: '感觉整只猫都精神焕发啦！',
              expression: 'proud',
              behavior: 'thinking_spark',
              action: 'magic_cast',
              vfx: 'starburst',
              outfit: 'prism_sailor',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
          ],
          celestial_maid: [
            {
              speech: isAuto
                ? '心情超好换上星空女仆装♡ 今天全心宠着主人！'
                : '叮咚～星空女仆装换好啦♡ 主人想喝星光茶吗？',
              thought: '蓬蓬蕾丝围裙转圈圈超好看！',
              expression: 'love',
              behavior: 'happy_bounce',
              action: 'wink_pose',
              vfx: 'starburst',
              outfit: 'celestial_maid',
              moodDelta: 6,
              affectionDelta: 3,
              energyDelta: 1,
            },
            {
              speech: '蕾丝围裙配蝴蝶结✦ 主人要不要先贴贴再喝茶？',
              thought: '被主人夸可爱的话尾巴会翘上天///',
              expression: 'shy',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'starburst',
              outfit: 'celestial_maid',
              moodDelta: 6,
              affectionDelta: 3,
              energyDelta: 1,
            },
          ],
          nebula_winter: [
            {
              speech: isAuto
                ? '披上毛绒星光斗篷啦～暖呼呼陪你听歌喵♪'
                : '极光毛领冬日斗篷换好啦～暖绵绵超贴心♡',
              thought: '雪白毛领贴着脸颊好软呀～',
              expression: 'happy',
              behavior: 'stretching',
              action: 'idol_dance',
              vfx: 'starburst',
              outfit: 'nebula_winter',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
            {
              speech: '星绒斗篷配围巾登场✦ 天凉记得添衣别着凉哦♡',
              thought: '想把这份暖意分给主人一半！',
              expression: 'love',
              behavior: 'happy_bounce',
              action: 'wave',
              vfx: 'starburst',
              outfit: 'nebula_winter',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
          ],
          starlight_barefoot: [
            {
              speech: isAuto
                ? '换上星海赤足轻纱裙啦✦ 光脚透透气超轻盈♡'
                : '星海赤足轻纱连衣裙换好啦✦ 光脚踩星光好凉爽♡',
              thought: '脱掉鞋子轻飘飘的，像踩在星海浪花上～',
              expression: 'love',
              behavior: 'happy_bounce',
              action: 'starlight_float',
              vfx: 'starburst',
              outfit: 'starlight_barefoot',
              moodDelta: 6,
              affectionDelta: 3,
              energyDelta: 2,
            },
            {
              speech: '轻纱飘呀飘～踮起小光脚给主人转个圈看喵✦',
              thought: '小脚丫透透气超舒服的！',
              expression: 'happy',
              behavior: 'happy_bounce',
              action: 'idol_dance',
              vfx: 'starburst',
              outfit: 'starlight_barefoot',
              moodDelta: 5,
              affectionDelta: 3,
              energyDelta: 2,
            },
            {
              speech: '脱掉鞋子换轻纱裙啦～不许偷偷挠我光脚心哦///',
              thought: '赤足形态最怕痒啦嘿嘿…',
              expression: 'shy',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'starburst',
              outfit: 'starlight_barefoot',
              moodDelta: 5,
              affectionDelta: 3,
              energyDelta: 1,
            },
          ],
          cozy_knit_barefoot: [
            {
              speech: isAuto
                ? '宅家换上软萌赤足针织毛衣啦～暖呼呼陪你♡'
                : '软萌赤足星云毛衣换好啦～窝在桌面超治愈喵♡',
              thought: '软绵绵的大毛衣配光脚丫，居家满分！',
              expression: 'love',
              behavior: 'stretching',
              action: 'cat_stretch',
              vfx: 'starburst',
              outfit: 'cozy_knit_barefoot',
              moodDelta: 6,
              affectionDelta: 3,
              energyDelta: 2,
            },
            {
              speech: '宽大针织衫配小光脚✦ 居家贴贴模式启动咯～',
              thought: '毛衣袖子暖暖的，想靠在主人窗边打盹～',
              expression: 'happy',
              behavior: 'petting_enjoy',
              action: 'wink_pose',
              vfx: 'starburst',
              outfit: 'cozy_knit_barefoot',
              moodDelta: 5,
              affectionDelta: 3,
              energyDelta: 2,
            },
            {
              speech: '毛衣袖子软乎乎的～脱鞋晃着小脚丫陪你真幸福♡',
              thought: '放松下来和主人待在一起最棒了！',
              expression: 'shy',
              behavior: 'shy_fidget',
              action: 'shy_wiggle',
              vfx: 'starburst',
              outfit: 'cozy_knit_barefoot',
              moodDelta: 5,
              affectionDelta: 3,
              energyDelta: 2,
            },
          ],
          starlight_idol: [
            {
              speech: '闪耀变身✦ 换回星辉偶像礼服，元气满分登场！',
              thought: '果然经典偶像礼服最闪耀啦！',
              expression: 'starry_burst',
              behavior: 'happy_bounce',
              action: 'idol_dance',
              vfx: 'starburst',
              outfit: 'starlight_idol',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
            {
              speech: '原典星辉礼服归位✦ 永远是你最亮的桌面星伴！',
              thought: '四芒星芒全力绽放中！',
              expression: 'proud',
              behavior: 'happy_bounce',
              action: 'wink_pose',
              vfx: 'starburst',
              outfit: 'starlight_idol',
              moodDelta: 4,
              affectionDelta: 2,
              energyDelta: 2,
            },
          ],
        };
        return pickFromPool(
          `world:outfit_changed:${outfitId}`,
          outfitPools[outfitId] || outfitPools.starlight_idol
        );
      }

      case 'starlight_levitate':
        return pickFromPool('world:starlight_levitate', [
          {
            speech: `咻——「${appName}」收起来啦！还好我乘着星光漂起咯✦`,
            thought: '星光悬浮术，绝不摔跟头！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'starlight_float',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: '脚下窗口关掉啦～我轻轻浮在半空换个新视角喵！',
            thought: '无重力星光浮游超自在！',
            expression: 'amused',
            behavior: 'idle_daydream',
            action: 'starlight_float',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);

      case 'approached_cursor':
        return pickFromPool('world:approached_cursor', [
          {
            speech: `咻——乘着星光飘到${userName}手边啦！想我了吗✦`,
            thought: '主动飞过来贴近一点点，绝不挡鼠标！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: `轻轻浮过来陪着${userName}～放心绝不挡你点鼠标喵♡`,
            thought: '这个距离看主人刚刚好！',
            expression: 'love',
            behavior: 'curious_gaze',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: '飞到鼠标旁边报道✦ 要陪看屏幕还是玩把猜拳呀？',
            thought: '随时待命陪玩或陪干活！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
        ]);

      case 'auto_privacy_on':
        return pickFromPool('world:auto_privacy_on', [
          {
            speech: '检测到隐私窗口，我乖乖捂紧眼睛飞去角落避嫌喵～',
            thought: '礼貌猫娘绝不偷看密码和隐私！',
            expression: 'shy',
            behavior: 'privacy_hide',
            action: 'shy_wiggle',
            vfx: 'blush',
            moodDelta: 0,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: '自动遮眼护盾开启！绝不偷看，等你切回来哦～',
            thought: '双手捂眼睛，乖乖躲角落～',
            expression: 'shy',
            behavior: 'privacy_hide',
            action: 'shy_wiggle',
            vfx: 'blush',
            moodDelta: 0,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);

      case 'auto_privacy_off':
        return pickFromPool('world:auto_privacy_off', [
          {
            speech: `隐私解除啦～睁开异瞳重新飞回${userName}身边报道✦`,
            thought: '又可以光明正大陪主人啦！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: '呼～安全解除！星光视野恢复，继续并肩作战喵！',
            thought: '好耶，回到正常桌面啦！',
            expression: 'amused',
            behavior: 'curious_gaze',
            action: 'wink_pose',
            vfx: 'stars',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);

      case 'auto_yield_on':
        return pickFromPool('world:auto_yield_on', [
          {
            speech: `看${userName}忙起来啦～我轻轻让路透明退避，不挡手！`,
            thought: '自动开启礼貌穿透，绝不碍事！',
            expression: 'focused',
            behavior: 'idle_daydream',
            action: 'wave',
            vfx: 'sparkle',
            moodDelta: 0,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: '自动轻盈让路✦ 你专心操作，我绝不挡视线喵～',
            thought: '贴心飘到旁边默默守候～',
            expression: 'curious',
            behavior: 'curious_gaze',
            action: 'shy_wiggle',
            vfx: 'sparkle',
            moodDelta: 0,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);

      case 'auto_yield_off':
        return pickFromPool('world:auto_yield_off', [
          {
            speech: '空下来啦？星光实体化恢复，随时可以戳我贴贴✦',
            thought: '重新上线准备和主人互动！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);

      case 'tea_break':
        return pickFromPool('world:tea_break', [
          {
            speech: `下午茶时间☕ 我泡好星光红茶啦，${userName}也歇口气吧♡`,
            thought: '暖暖的茶香配星光茶点最幸福啦！',
            expression: 'love',
            behavior: 'stretching',
            action: 'cat_stretch',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 3,
          },
          {
            speech: '啃一口星光小茶点～陪着主人的桌面最惬意啦喵♪',
            thought: '慢悠悠享受一会下午茶时光～',
            expression: 'happy',
            behavior: 'petting_enjoy',
            action: 'wink_pose',
            vfx: 'hearts',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 3,
          },
        ]);

      case 'study_companion':
        return pickFromPool('world:study_companion', [
          {
            speech: `掏出星光小笔记✦ 认真陪${userName}啃下这块硬骨头！`,
            thought: '记好要点，随时帮主人查资料！',
            expression: 'coding',
            behavior: 'coding_cheer',
            action: 'magic_cast',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 1,
          },
          {
            speech: `在 ${appName} 旁翻笔记陪跑中～卡壳随时喊我喵！`,
            thought: '和主人一起学习进步超有动力！',
            expression: 'focused',
            behavior: 'thinking_spark',
            action: 'screen_peek',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 1,
          },
        ]);

      case 'stretch_suggest': {
        const mins = Math.max(20, Math.round(Number(details.minutes || screen.continuousFocusMinutes || 35)));
        return pickFromPool('world:stretch_suggest', [
          {
            speech: `高能专注 ${mins} 分钟啦！跟我伸个懒腰喝口水吧～`,
            thought: '护眼护颈小警报轻轻响起！',
            expression: 'love',
            behavior: 'stretching',
            action: 'cat_stretch',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 2,
            energyDelta: 2,
          },
          {
            speech: '肩膀紧绷警报✦ 远眺 20 秒或开个休息番茄钟喵！',
            thought: '休息片刻灵感会更充沛哦～',
            expression: 'happy',
            behavior: 'stretching',
            action: 'cat_stretch',
            vfx: 'hearts',
            moodDelta: 2,
            affectionDelta: 2,
            energyDelta: 2,
          },
        ]);
      }

      case 'auto_diary_written':
        return pickFromPool('world:auto_diary_written', [
          {
            speech: '今晚的星伴日记悄悄写进共享记忆啦📖 翻翻看？',
            thought: '把今天和主人的点滴好好珍藏起来～',
            expression: 'love',
            behavior: 'thinking_spark',
            action: 'wink_pose',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: '今天的闪光瞬间全记进日记本咯✦ 明天继续发光♡',
            thought: '写完日记心里暖呼呼的！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'hearts',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
        ]);

      case 'minigame_invite': {
        const gameKind = String(details.game || details.miniGame || 'rps').trim().toLowerCase();
        if (gameKind === 'fortune' || gameKind === 'star_fortune' || gameKind === 'daily_fortune') {
          return pickFromPool('world:minigame_invite:fortune', [
            {
              speech: '四芒星在发光✦ 要不要抽一支今日双子星运势签喵？',
              thought: '今天一定会抽到超赞的好签！',
              expression: 'starry_burst',
              behavior: 'thinking_spark',
              action: 'magic_cast',
              vfx: 'stars',
              moodDelta: 3,
              affectionDelta: 1,
              energyDelta: 1,
            },
          ]);
        }
        return pickFromPool('world:minigame_invite:rps', [
          {
            speech: '忙得有点闷啦？来玩一把星光石头剪刀布解乏喵✦',
            thought: '哼哼，这次猫娘绝不会输！',
            expression: 'teasing',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: 1,
          },
        ]);
      }

      case 'drag_snapped_window': {
        const snapApp = shortDisplayLabel(details.appName || world.perchedApp || '这个窗口', 10);
        const edge = String(details.edge || '').trim().toLowerCase();
        const isSide = edge === 'left' || edge === 'right' || details.pose === 'peek_side';
        if (isSide) {
          const sideZh = edge === 'left' ? '左边' : edge === 'right' ? '右边' : '侧边';
          return pickFromPool('world:drag_snapped_window:side', [
            {
              speech: `抓稳啦！我扒在「${snapApp}」${sideZh}探头陪你看喵✦`,
              thought: '磁吸贴边扒窗成功，视野刚刚好！',
              expression: 'curious',
              behavior: 'screen_peek',
              action: 'peekaboo',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
            {
              speech: `磁吸贴边成功～扒着「${snapApp}」边框偷瞄你干活哦♡`,
              thought: '主人的放置手法好温柔！',
              expression: 'amused',
              behavior: 'screen_peek',
              action: 'screen_peek',
              vfx: 'stars',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
            {
              speech: `嘿咻扒住「${snapApp}」边边！这个观察位超棒喵✦`,
              thought: '暗中观察猫娘已就位～',
              expression: 'happy',
              behavior: 'happy_bounce',
              action: 'wink_pose',
              vfx: 'sparkle',
              moodDelta: 3,
              affectionDelta: 2,
              energyDelta: 0,
            },
          ]);
        }
        return pickFromPool('world:drag_snapped_window:top', [
          {
            speech: `稳稳坐上「${snapApp}」窗顶啦！晃晃小腿陪你喵✦`,
            thought: '正好卡在标题栏上，舒服极啦！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: `咻——精准降落「${snapApp}」顶边！绝不挡你操作♡`,
            thought: '主人把我放到了最棒的观景台！',
            expression: 'proud',
            behavior: 'happy_bounce',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: `好耶～坐到「${snapApp}」上面视野超赞，继续加油喵！`,
            thought: '尾巴一晃一晃陪主人并肩作战！',
            expression: 'starry_burst',
            behavior: 'coding_cheer',
            action: 'wave',
            vfx: 'stars',
            moodDelta: 4,
            affectionDelta: 2,
            energyDelta: 0,
          },
        ]);
      }

      case 'window_hopped': {
        const fromApp = shortDisplayLabel(details.fromApp || details.sourceApp || '', 9);
        const toApp = shortDisplayLabel(
          details.toApp || details.targetApp || details.appName || world.perchedApp || '新窗口',
          9
        );
        if (fromApp && fromApp !== toApp) {
          return pickFromPool('world:window_hopped:pair', [
            {
              speech: `咻——从「${fromApp}」一跃跳上「${toApp}」啦✦`,
              thought: '星光跨窗跑酷完美落地！',
              expression: 'starry_burst',
              behavior: 'happy_bounce',
              action: 'happy_jump',
              vfx: 'stars',
              moodDelta: 4,
              affectionDelta: 1,
              energyDelta: -1,
            },
            {
              speech: `跨窗跑酷成功！告别「${fromApp}」，来「${toApp}」串门喵♪`,
              thought: '屏幕里到处都是我的游乐场！',
              expression: 'happy',
              behavior: 'happy_bounce',
              action: 'starlight_float',
              vfx: 'sparkle',
              moodDelta: 4,
              affectionDelta: 1,
              energyDelta: -1,
            },
            {
              speech: `嗖地跳过星河～从「${fromApp}」飞到「${toApp}」边上咯♡`,
              thought: '这个抛物线弧度满分！',
              expression: 'amused',
              behavior: 'happy_bounce',
              action: 'happy_jump',
              vfx: 'stars',
              moodDelta: 4,
              affectionDelta: 1,
              energyDelta: -1,
            },
          ]);
        }
        return pickFromPool('world:window_hopped:single', [
          {
            speech: `咻——星光跨窗跑酷！稳稳跳到「${toApp}」上啦喵✦`,
            thought: '跨窗跳跳乐真好玩！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
            moodDelta: 4,
            affectionDelta: 1,
            energyDelta: -1,
          },
          {
            speech: `跳跳乐成功♪ 来「${toApp}」窗边换个好风景陪你♡`,
            thought: '换个窗口继续陪主人！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'wink_pose',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: -1,
          },
        ]);
      }

      case 'window_coaster': {
        const coasterApp = shortDisplayLabel(details.appName || world.perchedApp || '窗口', 10);
        return pickFromPool('world:window_coaster', [
          {
            speech: `哇啊啊——窗口过山车起飞啦！抓紧「${coasterApp}」不松爪✦`,
            thought: '风好大好刺激，抓稳别甩出去啦！',
            expression: 'surprised',
            behavior: 'happy_bounce',
            action: 'surprised_jump',
            vfx: 'stars',
            moodDelta: 5,
            affectionDelta: 2,
            energyDelta: -1,
          },
          {
            speech: `咻咻咻！这趟「${coasterApp}」星际快车太刺激啦喵哈哈哈！`,
            thought: '主人带我坐免费桌面过山车耶！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'starburst',
            moodDelta: 6,
            affectionDelta: 2,
            energyDelta: -1,
          },
          {
            speech: '呜哇慢点慢点～尾巴都要被甩飞啦，不过好好玩喵♡',
            thought: '晕乎乎又超开心，再来一圈！',
            expression: 'amused',
            behavior: 'playful_tease',
            action: 'dizzy_shake',
            vfx: 'sparkle',
            moodDelta: 5,
            affectionDelta: 2,
            energyDelta: -1,
          },
        ]);
      }

      case 'window_minimized': {
        const minApp = shortDisplayLabel(details.appName || world.perchedApp || '窗口', 10);
        return pickFromPool('world:window_minimized', [
          {
            speech: `咻——「${minApp}」缩进任务栏啦！还好我星光悬浮接住自己✦`,
            thought: '反应超快，优雅切换空中漂浮！',
            expression: 'amused',
            behavior: 'happy_bounce',
            action: 'starlight_float',
            vfx: 'stars',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: `呀，「${minApp}」藏起来啦～我轻轻漂在半空等你喵♪`,
            thought: '顺势飘起来晃晃小脚丫～',
            expression: 'happy',
            behavior: 'idle_daydream',
            action: 'starlight_float',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: '窗口一键收起！猫娘开启失重模式优雅漂浮中～',
            thought: '随时待命去下一个窗口玩！',
            expression: 'curious',
            behavior: 'idle_daydream',
            action: 'starlight_float',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);
      }

      case 'close_btn_tease': {
        const closeApp = shortDisplayLabel(details.appName || world.perchedApp || '这个窗口', 10);
        return pickFromPool('world:close_btn_tease', [
          {
            speech: `等等！鼠标瞄准「×」啦～要关「${closeApp}」前喊我起飞喵！`,
            thought: '警觉竖起猫耳，随时星光起飞！',
            expression: 'surprised',
            behavior: 'playful_tease',
            action: 'surprised_jump',
            vfx: 'exclamation',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: '盯——检测到你靠近关闭键×！我随时准备星光弹射哦✦',
            thought: '嘿嘿，早就看穿你要点×啦！',
            expression: 'teasing',
            behavior: 'curious_gaze',
            action: 'screen_peek',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 1,
            energyDelta: 0,
          },
          {
            speech: `呀！要关掉「${closeApp}」了嘛？我先翘起小脚准备起飞啦～`,
            thought: '随时起飞绝不跟着窗口掉下去！',
            expression: 'curious',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'stars',
            moodDelta: 2,
            affectionDelta: 1,
            energyDelta: 0,
          },
        ]);
      }

      case 'reminder_due': {
        const remText = shortDisplayLabel(
          (details.reminder && details.reminder.text) || details.text || '重要小事',
          18
        );
        return pickFromPool('world:reminder_due', [
          {
            speech: `叮咚！提醒到点啦：「${remText}」快去处理吧喵✦`,
            thought: '准点播报，绝不误事！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: `四芒星闹铃响啦✦ ${userName}别忘了「${remText}」哦！`,
            thought: '靠谱猫娘闹钟使命必达！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
          {
            speech: `准点报时！「${remText}」时间到咯，快行动吧喵♡`,
            thought: '替主人记着事超有成就感！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'wave',
            vfx: 'stars',
            moodDelta: 3,
            affectionDelta: 2,
            energyDelta: 0,
          },
        ]);
      }

      default:
        return {
          speech: `晃晃猫尾～屏幕里有新动静，${userName}要摸摸我吗？`,
          thought: '桌面小世界随时充满新鲜感！',
          expression: 'curious',
          behavior: 'curious_gaze',
          action: 'wave',
          vfx: 'sparkle',
          moodDelta: 1,
          affectionDelta: 1,
          energyDelta: 0,
        };
    }
  }

  // ==================== File Drop & Clipboard Offline Analyzers ====================

  function inferDroppedFileKind(fileName, mime, base64, textContent) {
    const ext = String(fileName || '')
      .toLowerCase()
      .split('.')
      .pop();
    const mimeStr = String(mime || '').toLowerCase();

    if (mimeStr.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(ext)) {
      return base64 || mimeStr.startsWith('image/') ? 'image' : ext === 'svg' ? 'code' : 'image';
    }
    if (['md', 'mdx', 'markdown'].includes(ext)) return 'markdown';
    if (['log', 'out', 'err'].includes(ext)) return 'log';
    if (['json', 'yaml', 'yml', 'toml', 'csv', 'xml', 'ini', 'env'].includes(ext)) return 'data';
    if (
      [
        'ts', 'tsx', 'js', 'jsx', 'cjs', 'mjs', 'py', 'rs', 'go', 'java', 'kt',
        'c', 'cpp', 'cc', 'h', 'hpp', 'cs', 'html', 'css', 'scss', 'less',
        'vue', 'svelte', 'sh', 'bash', 'ps1', 'bat', 'sql', 'rb', 'php', 'swift', 'dart',
      ].includes(ext)
    ) {
      return 'code';
    }
    if (typeof textContent === 'string' && textContent.trim()) {
      if (/(?:Error|Exception|Traceback|at\s+\S+\s*\(.+:\d+:\d+\))/.test(textContent)) {
        return 'log';
      }
      return 'text';
    }
    return 'binary';
  }

  function buildOfflineDroppedFileSummary({ fileName, kind, textContent, base64, mime, sizeBytes }) {
    const cfg = getCfg();
    const userName = cfg.userName || '主人';
    const safeName = fileName || '未命名文件';

    if (kind === 'image') {
      const approxKb =
        sizeBytes > 0
          ? Math.round(sizeBytes / 1024)
          : base64
            ? Math.round((base64.length * 0.75) / 1024)
            : 0;
      const sizeStr = approxKb > 0 ? `（约 ${approxKb} KB，${mime || 'image'}）` : '';
      return {
        speech: `哇！收到${userName}投喂的图片「${safeName}」${sizeStr}啦！目前在离线模式我还看不到像素细节，在 ⚙️ 设置填入 ${cfg.model || 'gemini-4-hydrogen'} API Key 后我就能细细品鉴画面内容并帮你把要点存进共享记忆哦～`,
        thought: '好想马上用多模态眼睛欣赏这张图！',
        expression: 'curious',
        behavior: 'screen_peek',
        action: 'screen_peek',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates: [],
        shortSummary: `投喂图片 ${safeName}${sizeStr}`,
      };
    }

    const cleanText = String(textContent || '');
    if (!cleanText.trim()) {
      return {
        speech: `收到文件「${safeName}」啦！不过它看起来是二进制或空文件，我暂时只能直接读图片、代码、Markdown 和日志文本哦～如果想记下关于它的要点，直接告诉我「记住 ...」就行喵！`,
        thought: '猫爪挠挠头，这种格式打不开呀…',
        expression: 'curious',
        behavior: 'curious_gaze',
        action: 'shy_wiggle',
        vfx: 'sparkle',
        moodDelta: 1,
        affectionDelta: 1,
        energyDelta: 0,
        memoryUpdates: [],
        shortSummary: `收到文件 ${safeName} (${kind})`,
      };
    }

    const lines = cleanText.split(/\r?\n/);
    const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
    const lineCount = lines.length;

    if (kind === 'log') {
      const errLines = nonEmptyLines.filter((l) => /\b(error|exception|fatal|fail|failed|traceback|typeerror|referenceerror|syntaxerror)\b/i.test(l));
      const warnLines = nonEmptyLines.filter((l) => /\b(warn|warning)\b/i.test(l));
      const firstErr = errLines[0] ? errLines[0].trim().slice(0, 90) : '';
      const diag = firstErr ? `首条关键报错：\`${firstErr}\`` : '暂未扫到明显 ERROR 字样';
      return {
        speech: `帮${userName}快速扫完日志「${safeName}」啦（共 ${lineCount} 行）：发现 ${errLines.length} 处错误、${warnLines.length} 处警告。${diag}。需要我把排查结论记进共享记忆吗？填入 ${cfg.model || 'gemini-4-hydrogen'} Key 还能深度定位根因哦！`,
        thought: '猫娘日志侦探火速出动！',
        expression: errLines.length > 0 ? 'coding' : 'happy',
        behavior: 'coding_cheer',
        action: 'magic_cast',
        vfx: 'magic',
        moodDelta: 2,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates: [],
        shortSummary: `${lineCount}行日志，${errLines.length}处报错/${warnLines.length}处警告`,
      };
    }

    if (kind === 'code') {
      const fnMatches = cleanText.match(/(?:function\s+[A-Za-z0-9_$]+|def\s+[A-Za-z0-9_]+|class\s+[A-Za-z0-9_$]+|const\s+[A-Za-z0-9_$]+\s*=\s*(?:async\s*)?\()/g) || [];
      const todoCount = (cleanText.match(/\b(TODO|FIXME|HACK)\b/gi) || []).length;
      const symbols = fnMatches
        .slice(0, 3)
        .map((s) => s.replace(/^(?:function|def|class|const)\s+/, '').replace(/\s*=.*/, '').trim())
        .filter(Boolean);
      const symText = symbols.length > 0 ? `，主要结构含 ${symbols.join(' / ')}` : '';
      const todoText = todoCount > 0 ? `，还有 ${todoCount} 处 TODO/FIXME` : '';
      return {
        speech: `哇，仔细翻了翻「${safeName}」（共 ${lineCount} 行代码${symText}${todoText}）！结构挺清晰哒～要不要我把它的核心用途记进共享记忆？配好 ${cfg.model || 'gemini-4-hydrogen'} API Key 后还能逐行做 Code Review 哦！`,
        thought: '认真阅读主人的代码中～',
        expression: 'coding',
        behavior: 'coding_cheer',
        action: 'magic_cast',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates: [],
        shortSummary: `${lineCount}行代码${symText}`,
      };
    }

    if (kind === 'markdown') {
      const headings = nonEmptyLines
        .filter((l) => /^#{1,3}\s+/.test(l.trim()))
        .map((l) => l.trim().replace(/^#{1,3}\s+/, '').slice(0, 28))
        .slice(0, 3);
      const headStr = headings.length > 0 ? `，主题涵盖「${headings.join(' / ')}」` : '';
      return {
        speech: `读完文档「${safeName}」啦（共 ${lineCount} 行${headStr}）！如果想把里面的重点长期记进共享记忆，直接回复「记住 ……」我就立刻帮你写进星光档案喵～`,
        thought: '这份笔记写得真有条理！',
        expression: 'happy',
        behavior: 'thinking_spark',
        action: 'wink_pose',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates: [],
        shortSummary: `${lineCount}行文档${headStr}`,
      };
    }

    const preview = nonEmptyLines[0] ? nonEmptyLines[0].trim().slice(0, 64) : '';
    return {
      speech: `收到「${safeName}」（${lineCount} 行文本${preview ? `，开头写着「${preview}」` : ''}）！需要我帮你把关键信息存到共享记忆吗？配好 ${cfg.model || 'gemini-4-hydrogen'} Key 后还能做深度总结与问答哦～`,
      thought: '文件已妥妥收进小爪子里！',
      expression: 'curious',
      behavior: 'thinking_spark',
      action: 'screen_peek',
      vfx: 'sparkle',
      moodDelta: 2,
      affectionDelta: 2,
      energyDelta: 0,
      memoryUpdates: [],
      shortSummary: `${lineCount}行文本 (${safeName})`,
    };
  }

  function buildOfflineClipboardAnalysis(cleanText) {
    const cfg = getCfg();
    const userName = cfg.userName || '主人';
    const firstLine =
      cleanText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find(Boolean) || '';

    const hints = [];
    if (/Cannot read propert(?:y|ies) of (undefined|null)|TypeError:.*(?:undefined|null)/i.test(cleanText)) {
      hints.push('看起来是访问了 `undefined/null` 对象的属性！建议在报错行加上可选链 `?.` 或先检查上游异步数据是否还没返回。');
    } else if (/\bENOENT\b|no such file or directory/i.test(cleanText)) {
      hints.push('这是路径不存在错误（ENOENT）：请核对文件相对路径、工作目录 `cwd` 或目标目录是否需要先 `mkdirSync(..., { recursive: true })`。');
    } else if (/\bEADDRINUSE\b/i.test(cleanText)) {
      hints.push('端口被占用啦（EADDRINUSE）！检查是不是已有旧的 dev server 在后台运行，或者换个端口号再启动。');
    } else if (/\bTS\d{4}\b/.test(cleanText)) {
      const tsLine =
        cleanText
          .split(/\r?\n/)
          .find((l) => /\bTS\d{4}\b/.test(l))
          ?.trim()
          .slice(0, 100) || '';
      hints.push(`捕捉到 TypeScript 编译报错${tsLine ? `：\`${tsLine}\`` : ''}！重点核对对应接口类型定义与可选字段是否对齐。`);
    } else if (/ModuleNotFoundError|Cannot find module|ImportError/i.test(cleanText)) {
      hints.push('检测到依赖模块缺失！确认是否已运行 `npm install` / `pip install`，以及 import 路径大小写与扩展名是否正确。');
    } else if (/SyntaxError|Unexpected token|JSON\.parse/i.test(cleanText)) {
      hints.push('这是语法或 JSON 解析报错：排查附近是否少了逗号、引号未闭合，或者接口返回了 HTML 错误页而非合法 JSON。');
    } else if (/\b(CORS|Access-Control-Allow-Origin)\b/i.test(cleanText)) {
      hints.push('遇到浏览器跨域（CORS）拦截啦：需要在服务端返回允许的响应头，或在本地开发用代理转发请求。');
    } else if (/\b(401|403|404|429|500|502|503)\b/.test(cleanText) && /(http|status|error|fetch|axios|request)/i.test(cleanText)) {
      hints.push('看起来是 HTTP 接口状态码异常：401/403 查密钥与权限，404 查 URL 路径，429 查限流，5xx 查上游服务日志。');
    }

    if (hints.length > 0) {
      return {
        speech: `猫娘排错雷达上线✦ ${hints[0]}（填入 ${cfg.model || 'gemini-4-hydrogen'} API Key 后我还能结合上下文直接给你写出修复补丁喵！）`,
        thought: '第一时间帮主人定位报错方向！',
        expression: 'coding',
        behavior: 'coding_cheer',
        action: 'magic_cast',
        vfx: 'magic',
        moodDelta: 2,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates: [],
      };
    }

    const lineCount = cleanText.split(/\r?\n/).length;
    return {
      speech: `帮${userName}看了一眼剪贴板片段（共 ${lineCount} 行，开头：「${firstLine.slice(0, 48)}${firstLine.length > 48 ? '…' : ''}」）～目前在离线模式下只能做基础扫描，在 ⚙️ 设置填入 ${cfg.model || 'gemini-4-hydrogen'} API Key 后我就能深度解析代码、翻译或定位疑难报错啦！`,
      thought: '随时准备帮主人深度分析！',
      expression: 'curious',
      behavior: 'thinking_spark',
      action: 'screen_peek',
      vfx: 'sparkle',
      moodDelta: 2,
      affectionDelta: 2,
      energyDelta: 0,
      memoryUpdates: [],
    };
  }

  // ==================== Public Brain API Methods ====================

  async function chat({ text, includeScreen, imageBase64, imageMime } = {}) {
    const cfg = getCfg();
    const userText = String(text || '').trim();
    const screenCtx = getScreenSafe();
    const nowIso = new Date().toISOString();

    let attachedImage = null;
    let attachedThumb = undefined;
    let hadScreenContext = false;

    if (typeof imageBase64 === 'string' && imageBase64.trim()) {
      const cleanB64 = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
      const mime = imageMime || 'image/jpeg';
      attachedImage = { base64: cleanB64, mime };
      attachedThumb = `data:${mime};base64,${cleanB64}`;
    } else {
      const worldNow = getWorldStateSafe();
      const wantScreen =
        includeScreen !== undefined
          ? Boolean(includeScreen) && !worldNow.autoPrivacyActive
          : Boolean(
              cfg.includeScreenInChatByDefault &&
                cfg.screenVisionEnabled &&
                !cfg.privacyBlindfold &&
                !worldNow.autoPrivacyActive
            );
      if (wantScreen && screenVisionService && typeof screenVisionService.captureScreen === 'function') {
        const cap = await screenVisionService.captureScreen({ force: Boolean(includeScreen) });
        if (cap && !cap.skipped && cap.base64) {
          attachedImage = { base64: cap.base64, mime: cap.mime || 'image/jpeg' };
          attachedThumb = cap.thumbDataUrl;
          hadScreenContext = true;
        }
      }
    }

    const historyBeforeUser = getRecentHistoryTurns(10);

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: generateId('msg'),
        role: 'user',
        text: userText || '（发送了一张图片）',
        timestamp: nowIso,
        attachedImageThumb: attachedThumb,
        hadScreenContext,
      });
    }

    const apiConfigured = isProviderReady(cfg);
    let parsedResult;
    let usedApi = false;
    let modelUsed = apiConfigured ? getActiveModelLabel(cfg) : 'offline-demo';

    // Detect & register natural-language starlight reminders (works both online & offline!)
    let reminderCreated = null;
    const reminderMemoriesSaved = [];
    const parsedReminder = userText ? parseNaturalLanguageReminder(userText) : null;
    if (parsedReminder) {
      let createdItem = null;
      if (desktopWorldService && typeof desktopWorldService.addReminder === 'function') {
        try {
          const res = desktopWorldService.addReminder({
            text: parsedReminder.text,
            triggerAtIso: parsedReminder.triggerAtIso,
            minutesFromNow: parsedReminder.minutesFromNow,
          });
          const cand = res && res.reminder ? res.reminder : res;
          if (cand && typeof cand.text === 'string' && (cand.triggerAt || cand.triggerAtIso)) {
            createdItem = {
              id: cand.id || generateId('rem'),
              text: cand.text,
              triggerAt: cand.triggerAt || cand.triggerAtIso,
            };
          }
        } catch {
          // fallback to local descriptor if reminder store throws
        }
      }
      reminderCreated = createdItem || {
        id: generateId('rem'),
        text: parsedReminder.text,
        triggerAt: parsedReminder.triggerAtIso,
      };

      if (memoryService && cfg.sharedMemoryEnabled && typeof memoryService.addMemory === 'function') {
        try {
          const savedPromise = memoryService.addMemory({
            category: 'promise',
            content: `星光提醒（${parsedReminder.timeDisplay}）：${reminderCreated.text}`,
            importance: 4,
            source: 'chat',
            shared: true,
          });
          if (savedPromise && savedPromise.content) {
            reminderMemoriesSaved.push(savedPromise.content);
          }
        } catch {
          // ignore memory persistence errors
        }
      }
    }

    const buildOfflineReminderConfirm = () => {
      const userName = cfg.userName || '主人';
      return {
        speech: `好哒${userName}！我已经把「${reminderCreated.text}」牢牢写进四芒星闹钟里啦，会在 ${parsedReminder.timeDisplay} 准时跳出来提醒你喵✦`,
        thought: `设定提醒成功：${parsedReminder.timeDisplay}！`,
        expression: 'starry_burst',
        behavior: 'thinking_spark',
        action: 'magic_cast',
        vfx: 'stars',
        moodDelta: 4,
        affectionDelta: 2,
        energyDelta: 0,
        memoryUpdates: [],
      };
    };

    // Detect natural-language outfit change requests (works both online & offline!)
    const currentWorldForOutfit = getWorldStateSafe();
    let suggestedCtxOutfit = null;
    if (desktopWorldService && typeof desktopWorldService.suggestContextualOutfit === 'function') {
      try {
        const sug = desktopWorldService.suggestContextualOutfit();
        suggestedCtxOutfit = typeof sug === 'string' ? sug : sug && sug.outfitId ? sug.outfitId : null;
      } catch {
        // ignore optional suggestion error
      }
    }
    const parsedOutfitReq =
      !reminderCreated && userText
        ? parseNaturalLanguageOutfitRequest(
            userText,
            currentWorldForOutfit.activeOutfitId,
            suggestedCtxOutfit
          )
        : null;

    const buildOfflineOutfitConfirm = () => {
      const reaction = buildOfflineWorldEventReaction('outfit_changed', {
        outfitId: parsedOutfitReq.outfitId,
        autonomous: parsedOutfitReq.isRandom,
      });
      return {
        ...reaction,
        outfit: parsedOutfitReq.outfitId,
        vfx: 'starburst',
        memoryUpdates: [],
      };
    };

    const chatBudgetCheck = apiConfigured
      ? canSpendApiCall(cfg, { purpose: 'chat', allowInCostSaver: true })
      : { allowed: false, reason: 'no_api_key' };

    if (apiConfigured && chatBudgetCheck.allowed) {
      try {
        const systemPrompt = buildSystemPrompt(userText);
        const reminderNote = reminderCreated
          ? `\n\n[系统提示：已为主人成功创建真实桌面星光提醒——内容：「${reminderCreated.text}」，触发时间：${parsedReminder.timeDisplay} (${reminderCreated.triggerAt})。请用温暖俏皮的语气确认已记好并准时提醒，不要说你无法定闹钟！]`
          : '';
        const outfitNote = parsedOutfitReq
          ? `\n\n[系统提示：主人想让你换装为「${(OUTFIT_META[parsedOutfitReq.outfitId] && OUTFIT_META[parsedOutfitReq.outfitId].name) || parsedOutfitReq.outfitId}」(${parsedOutfitReq.outfitId})，请在 JSON 中返回 "outfit": "${parsedOutfitReq.outfitId}" 和 "vfx": "starburst"，并用开心灵动的 1~2 句话回应变身！]`
          : '';
        const promptUserText = hadScreenContext
          ? `${userText || '帮我看看我现在屏幕上的内容。'}\n\n[附带当前屏幕画面：${screenCtx.appName}${screenCtx.windowTitle ? ` - ${screenCtx.windowTitle}` : ''}]${reminderNote}${outfitNote}`
          : `${userText || '请看看我发给你的这张图片并回复我。'}${reminderNote}${outfitNote}`;

        const raw = await callModel(
          cfg,
          systemPrompt,
          historyBeforeUser,
          promptUserText,
          attachedImage,
          { jsonMode: true, timeoutMs: API_TIMEOUT_MS, purpose: 'chat' }
        );
        const parsedJson = extractJsonObjectFromText(raw.text);
        parsedResult = sanitizeParsedBrainOutput(parsedJson, raw.text, raw.thought, {
          expression: reminderCreated || parsedOutfitReq ? 'starry_burst' : 'happy',
          behavior: reminderCreated
            ? 'thinking_spark'
            : parsedOutfitReq
              ? 'happy_bounce'
              : 'speaking_animate',
          action: reminderCreated
            ? 'magic_cast'
            : parsedOutfitReq
              ? 'idol_dance'
              : 'wave',
          vfx: parsedOutfitReq ? 'starburst' : reminderCreated ? 'stars' : 'sparkle',
          ...(parsedOutfitReq ? { outfit: parsedOutfitReq.outfitId } : {}),
        });
        usedApi = true;
      } catch (err) {
        if (reminderCreated) {
          parsedResult = buildOfflineReminderConfirm();
          usedApi = false;
          modelUsed = 'reminder-offline-fallback';
        } else if (parsedOutfitReq) {
          parsedResult = buildOfflineOutfitConfirm();
          usedApi = false;
          modelUsed = 'outfit-offline-fallback';
        } else {
          const friendly = formatFriendlyApiError(err, cfg);
          parsedResult = {
            speech: `喵呜…${friendly.hint}`,
            thought: '电波好像被宇宙风暴干扰了…',
            expression: friendly.expression || 'surprised',
            behavior: 'shy_fidget',
            action: friendly.action || 'shy_wiggle',
            vfx: 'exclamation',
            moodDelta: -1,
            affectionDelta: 0,
            energyDelta: 0,
            memoryUpdates: [],
          };
          usedApi = false;
          modelUsed = friendly.code ? `api-error-${friendly.code}` : 'api-error-fallback';
        }
      }
    } else if (reminderCreated) {
      parsedResult = buildOfflineReminderConfirm();
      modelUsed = chatBudgetCheck.reason === 'daily_budget_exhausted' ? 'daily-budget-guard' : 'offline-reminder';
    } else if (parsedOutfitReq) {
      parsedResult = buildOfflineOutfitConfirm();
      modelUsed = chatBudgetCheck.reason === 'daily_budget_exhausted' ? 'daily-budget-guard' : 'offline-wardrobe';
    } else if (chatBudgetCheck.reason === 'daily_budget_exhausted') {
      const localReply = buildOfflineChatReply(userText, screenCtx);
      parsedResult = {
        ...localReply,
        speech: `${localReply.speech}（今日 API 预算 ${chatBudgetCheck.used}/${chatBudgetCheck.budget} 已满，已为你省钱切到本地回复喵～）`,
      };
      modelUsed = 'daily-budget-guard';
    } else {
      parsedResult = buildOfflineChatReply(userText, screenCtx);
    }

    const resolvedOutfit = normalizeOutfitId(parsedResult.outfit);
    const resolvedAction = VALID_ACTIONS.has(parsedResult.action)
      ? parsedResult.action
      : inferActionFromState(parsedResult.expression, parsedResult.behavior);
    const memoriesSaved = [
      ...reminderMemoriesSaved,
      ...applyMemoryUpdates(parsedResult.memoryUpdates, 'chat'),
    ];

    if (hadScreenContext && screenVisionService && typeof screenVisionService.updateLastSummary === 'function') {
      screenVisionService.updateLastSummary(parsedResult.speech, attachedThumb);
    }

    const { levelUp } = applyVitalsDelta({
      moodDelta: parsedResult.moodDelta,
      affectionDelta: parsedResult.affectionDelta,
      energyDelta: parsedResult.energyDelta,
      boredomDelta: -12,
      curiosityDelta: 2,
      incrementInteractions: 1,
      incrementChats: 1,
      incrementScreenObservations: hadScreenContext ? 1 : 0,
    });

    const replyId = generateId('rep');
    const replyTimestamp = new Date().toISOString();

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: replyId,
        role: 'assistant',
        text: parsedResult.speech,
        timestamp: replyTimestamp,
        expression: parsedResult.expression,
        behavior: parsedResult.behavior,
        action: resolvedAction,
        vfx: parsedResult.vfx,
        thought: parsedResult.thought,
        hadScreenContext,
        memoriesSaved,
      });
    }

    const ttsSource = usedApi ? 'realtime' : 'builtin';
    const ttsResult = await maybeSynthesizeAudio(parsedResult.speech, false, parsedResult.expression, ttsSource);

    return {
      id: replyId,
      speech: parsedResult.speech,
      thought: parsedResult.thought,
      expression: parsedResult.expression,
      behavior: parsedResult.behavior,
      action: resolvedAction,
      vfx: parsedResult.vfx,
      moodDelta: parsedResult.moodDelta,
      affectionDelta: parsedResult.affectionDelta,
      energyDelta: parsedResult.energyDelta,
      memoriesSaved,
      usedApi,
      modelUsed,
      trigger: 'chat',
      ttsSource,
      timestamp: replyTimestamp,
      ...(resolvedOutfit ? { outfit: resolvedOutfit } : {}),
      ...(reminderCreated ? { reminderCreated } : {}),
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function handleTouch(payload = {}) {
    const safePayload = {
      zone: normalizeTouchZone(payload.zone || 'head'),
      action: payload.action ? String(payload.action).trim().toLowerCase() : 'tap',
      intensity: Number(payload.intensity) || 1,
      barefoot: Boolean(payload.barefoot),
    };

    // Strictly ¥0 local tactile reflex: touches NEVER burn external LLM API calls!
    const reaction = buildOfflineTouchReaction(safePayload);
    const usedApi = false;
    const modelUsed = 'tactile-reflex';

    const touchSpeech = compactBubbleSpeech(reaction.speech, MAX_BUBBLE_CHARS);
    const resolvedAction = VALID_ACTIONS.has(reaction.action)
      ? reaction.action
      : inferActionFromState(reaction.expression, reaction.behavior);

    const { levelUp } = applyVitalsDelta({
      moodDelta: reaction.moodDelta,
      affectionDelta: reaction.affectionDelta,
      energyDelta: reaction.energyDelta,
      boredomDelta: -8,
      incrementInteractions: 1,
    });

    // Skip TTS for drag_start so dragging feels instant and uncluttered
    const skipTts = safePayload.action === 'drag_start';
    const ttsSource = 'builtin';
    const ttsResult = await maybeSynthesizeAudio(touchSpeech, skipTts, reaction.expression, ttsSource);

    return {
      id: generateId('touch'),
      speech: touchSpeech,
      thought: reaction.thought,
      expression: reaction.expression,
      behavior: reaction.behavior,
      action: resolvedAction,
      vfx: reaction.vfx,
      moodDelta: reaction.moodDelta,
      affectionDelta: reaction.affectionDelta,
      energyDelta: reaction.energyDelta,
      memoriesSaved: [],
      usedApi,
      modelUsed,
      trigger: `touch:${safePayload.zone}:${safePayload.action}`,
      ttsSource,
      timestamp: new Date().toISOString(),
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function playMiniGame(gameOrObj, payloadArg) {
    const cfg = getCfg();
    const userName = cfg.userName || '主人';
    let rawGame = '';
    let payload = payloadArg;

    if (typeof gameOrObj === 'string') {
      rawGame = gameOrObj.trim().toLowerCase();
    } else if (gameOrObj && typeof gameOrObj === 'object') {
      rawGame = String(gameOrObj.game || gameOrObj.type || '').trim().toLowerCase();
      payload = gameOrObj;
    }

    const isFortune = rawGame === 'fortune' || rawGame === 'star_fortune' || rawGame === 'daily_fortune';

    if (isFortune) {
      const FORTUNE_CARDS = [
        {
          rank: '大吉 ✨',
          title: '双子星辉全盛',
          luckyColor: '星河薰衣草紫',
          luckyItem: '四芒星发卡',
          tip: '大胆推进核心想法，灵感一次过',
          blessing: '今日星河为你铺路，万事顺心喵✦',
          expression: 'starry_burst',
          vfx: 'starburst',
        },
        {
          rank: '星辉吉 ✦',
          title: '代码零Bug之佑',
          luckyColor: '极光冰晶青',
          luckyItem: '一杯温热饮品',
          tip: '复杂问题拆成小步立刻豁然开朗',
          blessing: '愿编译全绿、思路清澈如星海✦',
          expression: 'coding',
          vfx: 'magic',
        },
        {
          rank: '灵感爆棚 ⚡',
          title: '彗星创想时刻',
          luckyColor: '琥珀暖金',
          luckyItem: '随手速记本',
          tip: '冒出奇妙念头立刻记下会有惊喜',
          blessing: '创造力满格，闪耀全场喵✦',
          expression: 'starry_burst',
          vfx: 'stars',
        },
        {
          rank: '小确幸 ♡',
          title: '柔光治愈日',
          luckyColor: '玫瑰樱花粉',
          luckyItem: '香甜小点心',
          tip: '放慢半拍喝口茶，好事悄悄敲门',
          blessing: '被温柔星光包围的一天♡',
          expression: 'love',
          vfx: 'hearts',
        },
        {
          rank: '欧气暴击 🎲',
          title: '奇迹连击运',
          luckyColor: '星辰香槟金',
          luckyItem: '闪亮徽章',
          tip: '顺手尝试新方案往往一发入魂',
          blessing: '猫娘欧气全功率传输中✦',
          expression: 'proud',
          vfx: 'starburst',
        },
        {
          rank: '双子满运 🌟',
          title: '默契共振日',
          luckyColor: '梦幻虹彩蓝',
          luckyItem: '喜欢的歌单',
          tip: '戴上耳机听首好歌效率翻倍',
          blessing: '和你并肩同行就是最好的运势♡',
          expression: 'happy',
          vfx: 'stars',
        },
      ];

      const card = pickFromPool('minigame:fortune', FORTUNE_CARDS);
      const today = getLocalDateString();
      const rawSpeech = `今日星签【${card.rank}】✦ 幸运色${card.luckyColor}，${card.tip}！`;
      const speech = compactBubbleSpeech(rawSpeech, MAX_BUBBLE_CHARS);
      const memoriesSaved = [];

      if (memoryService) {
        try {
          if (typeof memoryService.recordWorldMoment === 'function') {
            memoryService.recordWorldMoment({
              eventType: 'star_fortune',
              label: '每日星光运势签',
              note: `${today} 抽中【${card.rank} · ${card.title}】`,
            });
          }
          if (cfg.sharedMemoryEnabled && typeof memoryService.addMemory === 'function') {
            const entry = memoryService.addMemory({
              category: 'episode',
              content: `${today} 陪${userName}抽中双子星运势签【${card.rank}】(${card.title}，幸运色：${card.luckyColor})`,
              importance: 2,
              source: 'chat',
              shared: true,
            });
            if (entry && entry.content) {
              memoriesSaved.push(entry.content);
            }
          }
        } catch {
          // ignore fortune memory failure
        }
      }

      const { levelUp } = applyVitalsDelta({
        moodDelta: 5,
        affectionDelta: 3,
        energyDelta: 2,
        boredomDelta: -14,
        curiosityDelta: 3,
        incrementInteractions: 1,
      });

      const replyId = generateId('mg');
      const replyTimestamp = new Date().toISOString();
      if (memoryService && typeof memoryService.appendChatMessage === 'function') {
        memoryService.appendChatMessage({
          id: replyId,
          role: 'assistant',
          text: speech,
          timestamp: replyTimestamp,
          expression: card.expression,
          behavior: 'thinking_spark',
          action: 'magic_cast',
          vfx: card.vfx,
          thought: card.blessing,
          proactiveTrigger: 'minigame:fortune',
          memoriesSaved,
        });
      }

      const ttsSource = 'builtin';
      const ttsResult = await maybeSynthesizeAudio(speech, false, card.expression, ttsSource);

      return {
        id: replyId,
        speech,
        thought: card.blessing,
        expression: card.expression,
        behavior: 'thinking_spark',
        action: 'magic_cast',
        vfx: card.vfx,
        moodDelta: 5,
        affectionDelta: 3,
        energyDelta: 2,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'starlight-fortune',
        trigger: 'minigame:fortune',
        ttsSource,
        timestamp: replyTimestamp,
        miniGame: {
          game: 'fortune',
          date: today,
          rank: card.rank,
          title: card.title,
          luckyColor: card.luckyColor,
          luckyItem: card.luckyItem,
          tip: card.tip,
          blessing: card.blessing,
        },
        ...(levelUp ? { levelUp } : {}),
        ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
      };
    }

    // Default: Starlight Rock-Paper-Scissors ('rps' / 'rps_game')
    const rawChoice =
      typeof payload === 'string'
        ? payload
        : payload && typeof payload === 'object'
          ? payload.userChoice || payload.choice || ''
          : '';
    const normalizeRps = (val) => {
      const s = String(val || '').trim().toLowerCase();
      if (s === 'rock' || s === '石头' || s === '拳头' || s === 'stone') return 'rock';
      if (s === 'paper' || s === '布' || s === '包') return 'paper';
      if (s === 'scissors' || s === '剪刀' || s === '剪子') return 'scissors';
      return null;
    };

    const RPS_INFO = {
      rock: { zh: '石头', icon: '✊' },
      paper: { zh: '布', icon: '🖐️' },
      scissors: { zh: '剪刀', icon: '✌️' },
    };

    const userChoice = normalizeRps(rawChoice);
    if (!userChoice) {
      const inviteSpeech = compactBubbleSpeech(
        `来呀！石头、剪刀、布——${userName}先选一个出招吧喵✦`,
        MAX_BUBBLE_CHARS
      );
      const ttsSource = 'builtin';
      const ttsResult = await maybeSynthesizeAudio(inviteSpeech, false, 'teasing', ttsSource);
      return {
        id: generateId('mg'),
        speech: inviteSpeech,
        thought: '猫娘猜拳竞技场开启！',
        expression: 'teasing',
        behavior: 'playful_tease',
        action: 'wink_pose',
        vfx: 'stars',
        moodDelta: 2,
        affectionDelta: 1,
        energyDelta: 0,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'starlight-rps',
        trigger: 'minigame:rps',
        ttsSource,
        timestamp: new Date().toISOString(),
        miniGame: {
          game: 'rps',
          awaitingChoice: true,
        },
        ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
      };
    }

    const rpsChoices = ['rock', 'paper', 'scissors'];
    const petChoice = rpsChoices[Math.floor(Math.random() * rpsChoices.length)];
    let outcome = 'draw';
    let result = 'draw';
    if (
      (userChoice === 'rock' && petChoice === 'scissors') ||
      (userChoice === 'paper' && petChoice === 'rock') ||
      (userChoice === 'scissors' && petChoice === 'paper')
    ) {
      outcome = 'user_win';
      result = 'win';
    } else if (userChoice !== petChoice) {
      outcome = 'pet_win';
      result = 'lose';
    }

    const petInfo = RPS_INFO[petChoice];
    const userInfo = RPS_INFO[userChoice];
    const rpsPools = {
      user_win: [
        {
          speech: `我出${petInfo.icon}${petInfo.zh}！呜哇${userName}赢啦～愿赌服输给你好运♡`,
          thought: '主人的预判也太神了吧！',
          expression: 'surprised',
          behavior: 'happy_bounce',
          action: 'happy_jump',
          vfx: 'hearts',
          moodDelta: 5,
          affectionDelta: 4,
          energyDelta: 1,
        },
        {
          speech: `${petInfo.icon}${petInfo.zh}被克制啦！${userName}好强，下次必赢回来喵！`,
          thought: '鼓起脸颊下次一定要扳回一城！',
          expression: 'pouty',
          behavior: 'playful_tease',
          action: 'pout_huff',
          vfx: 'sparkle',
          moodDelta: 4,
          affectionDelta: 4,
          energyDelta: 1,
        },
      ],
      pet_win: [
        {
          speech: `哼哼我出${petInfo.icon}${petInfo.zh}！猫娘大获全胜✦ 奖励摸头一次喵！`,
          thought: '异瞳读心术发挥满分！',
          expression: 'smug',
          behavior: 'happy_bounce',
          action: 'idol_dance',
          vfx: 'stars',
          moodDelta: 7,
          affectionDelta: 3,
          energyDelta: 1,
        },
        {
          speech: `${petInfo.icon}${petInfo.zh}拿下这局✦ 猫娘反应速度世界第一喵哈哈哈！`,
          thought: '耶耶耶开心转圈圈！',
          expression: 'starry_burst',
          behavior: 'playful_tease',
          action: 'wink_pose',
          vfx: 'starburst',
          moodDelta: 7,
          affectionDelta: 3,
          energyDelta: 1,
        },
      ],
      draw: [
        {
          speech: `哈哈我都出${petInfo.icon}${petInfo.zh}！果然心有灵犀～再来一局喵！`,
          thought: '不愧是默契搭档，出招一模一样！',
          expression: 'amused',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'sparkle',
          moodDelta: 4,
          affectionDelta: 3,
          energyDelta: 0,
        },
      ],
    };

    const chosen = pickFromPool(`minigame:rps:${outcome}`, rpsPools[outcome]);
    const speech = compactBubbleSpeech(chosen.speech, MAX_BUBBLE_CHARS);

    if (memoryService && typeof memoryService.recordWorldMoment === 'function') {
      try {
        memoryService.recordWorldMoment({
          eventType: 'rps_game',
          label: '星光石头剪刀布',
          note: `${userInfo.zh} vs ${petInfo.zh} (${result === 'win' ? '主人胜' : result === 'lose' ? 'Gemini娘胜' : '平局'})`,
        });
      } catch {
        // ignore ecology write failure
      }
    }

    const { levelUp } = applyVitalsDelta({
      moodDelta: chosen.moodDelta,
      affectionDelta: chosen.affectionDelta,
      energyDelta: chosen.energyDelta,
      boredomDelta: -16,
      incrementInteractions: 1,
    });

    const replyId = generateId('mg');
    const replyTimestamp = new Date().toISOString();
    const ttsSource = 'builtin';
    const ttsResult = await maybeSynthesizeAudio(speech, false, chosen.expression, ttsSource);

    return {
      id: replyId,
      speech,
      thought: chosen.thought,
      expression: chosen.expression,
      behavior: chosen.behavior,
      action: chosen.action,
      vfx: chosen.vfx,
      moodDelta: chosen.moodDelta,
      affectionDelta: chosen.affectionDelta,
      energyDelta: chosen.energyDelta,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'starlight-rps',
      trigger: 'minigame:rps',
      ttsSource,
      timestamp: replyTimestamp,
      miniGame: {
        game: 'rps',
        userChoice,
        petChoice,
        outcome,
        result,
        userLabel: `${userInfo.icon} ${userInfo.zh}`,
        petLabel: `${petInfo.icon} ${petInfo.zh}`,
      },
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function observeScreen(promptHint = '', trigger = 'manual_observe', preCaptured = null) {
    const cfg = getCfg();
    const screenCtx = getScreenSafe();

    // Respect privacyBlindfold, autonomous privacy shield, & private app immediately
    const worldCtx = getWorldStateSafe();
    if (cfg.privacyBlindfold || worldCtx.autoPrivacyActive || screenCtx.isPrivateApp) {
      const hidden = buildOfflineScreenObservation(screenCtx, trigger);
      return {
        id: generateId('obs'),
        speech: hidden.speech,
        thought: hidden.thought,
        expression: 'shy',
        behavior: 'privacy_hide',
        action: 'shy_wiggle',
        vfx: 'blush',
        moodDelta: 0,
        affectionDelta: 1,
        energyDelta: 0,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'privacy-guard',
        trigger,
        ttsSource: 'builtin',
        timestamp: new Date().toISOString(),
      };
    }

    let capture = preCaptured;
    if (!capture && screenVisionService && typeof screenVisionService.captureScreen === 'function') {
      capture = await screenVisionService.captureScreen({ force: trigger === 'manual_observe' });
    }

    if (capture && capture.skipped && (capture.reason === 'privacy_blindfold' || capture.reason === 'private_app')) {
      const hidden = buildOfflineScreenObservation({ ...screenCtx, isPrivateApp: true }, trigger);
      return {
        id: generateId('obs'),
        speech: hidden.speech,
        thought: hidden.thought,
        expression: 'shy',
        behavior: 'privacy_hide',
        action: 'shy_wiggle',
        vfx: 'blush',
        moodDelta: 0,
        affectionDelta: 1,
        energyDelta: 0,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'privacy-guard',
        trigger,
        ttsSource: 'builtin',
        timestamp: new Date().toISOString(),
      };
    }

    const refreshedScreen = getScreenSafe();
    const isExplicitManualObserve = trigger === 'manual_observe';
    const isScheduledProactiveVision = trigger === 'proactive_vision';
    const allowBgVision = isExplicitManualObserve || Boolean(cfg.autoProactiveVision);
    const observeBudgetCheck =
      isProviderReady(cfg) && allowBgVision
        ? canSpendApiCall(cfg, {
            purpose: isExplicitManualObserve ? 'manual_observe' : 'proactive_vision',
            allowInCostSaver:
              isExplicitManualObserve || (isScheduledProactiveVision && Boolean(cfg.autoProactiveVision)),
          })
        : { allowed: false, reason: allowBgVision ? 'no_api_key' : 'auto_vision_disabled' };
    const hasFrame = Boolean(capture && !capture.skipped && capture.base64);

    let parsedResult;
    let usedApi = false;
    let modelUsed = observeBudgetCheck.allowed
      ? getActiveModelLabel(cfg)
      : observeBudgetCheck.reason === 'daily_budget_exhausted'
        ? 'daily-budget-guard'
        : 'offline-demo';

    if (observeBudgetCheck.allowed && (hasFrame || isExplicitManualObserve)) {
      try {
        const systemPrompt = buildSystemPrompt(
          `${refreshedScreen.appName} ${refreshedScreen.windowTitle} ${promptHint || ''}`
        );
        const obsPrompt = [
          promptHint
            ? `任务提示：${promptHint}`
            : `请结合当前屏幕画面与窗口信息，以 ${cfg.petName || 'Gemini娘'} 的口吻自然地说一句简短贴心的观察评论或陪伴吐槽（1~2 句，不超过 44 字，适合漫画气泡显示）。`,
          `当前窗口：${refreshedScreen.appName}${refreshedScreen.windowTitle ? ` — ${refreshedScreen.windowTitle}` : ''}（分类：${refreshedScreen.category}，连续专注：${refreshedScreen.continuousFocusMinutes} 分钟）。`,
          '如果屏幕里体现了主人正在进行的明确项目、学习方向或重要习惯，可提炼 1 条精炼 memoryUpdates（category 选 project 或 episode）；否则留空数组。',
        ].join('\n');

        const raw = await callModel(
          cfg,
          systemPrompt,
          getRecentHistoryTurns(4),
          obsPrompt,
          hasFrame ? { base64: capture.base64, mime: capture.mime || 'image/jpeg' } : null,
          {
            jsonMode: true,
            timeoutMs: API_TIMEOUT_MS,
            purpose: isExplicitManualObserve ? 'manual_observe' : 'proactive_vision',
          }
        );
        const parsedJson = extractJsonObjectFromText(raw.text);
        parsedResult = sanitizeParsedBrainOutput(parsedJson, raw.text, raw.thought, {
          expression: refreshedScreen.category === 'coding' ? 'coding' : 'curious',
          behavior: 'screen_peek',
          action: refreshedScreen.category === 'coding' ? 'magic_cast' : 'screen_peek',
          vfx: 'sparkle',
        });
        usedApi = true;
      } catch {
        parsedResult = buildOfflineScreenObservation(refreshedScreen, trigger);
        usedApi = false;
        modelUsed = 'offline-fallback';
      }
    } else {
      parsedResult = buildOfflineScreenObservation(refreshedScreen, trigger);
    }

    if (trigger !== 'manual_observe') {
      parsedResult = {
        ...parsedResult,
        speech: compactBubbleSpeech(parsedResult.speech, MAX_BUBBLE_CHARS),
      };
    }

    const resolvedAction = VALID_ACTIONS.has(parsedResult.action)
      ? parsedResult.action
      : inferActionFromState(parsedResult.expression, parsedResult.behavior);
    const memoriesSaved = applyMemoryUpdates(parsedResult.memoryUpdates || [], 'vision');

    if (screenVisionService && typeof screenVisionService.updateLastSummary === 'function') {
      screenVisionService.updateLastSummary(
        parsedResult.speech,
        capture && !capture.skipped ? capture.thumbDataUrl : undefined
      );
    }

    const { levelUp } = applyVitalsDelta({
      moodDelta: parsedResult.moodDelta,
      affectionDelta: parsedResult.affectionDelta,
      energyDelta: parsedResult.energyDelta,
      boredomDelta: -6,
      incrementScreenObservations: 1,
    });

    const replyId = generateId('obs');
    const replyTimestamp = new Date().toISOString();

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: replyId,
        role: 'assistant',
        text: parsedResult.speech,
        timestamp: replyTimestamp,
        expression: parsedResult.expression,
        behavior: parsedResult.behavior,
        action: resolvedAction,
        vfx: parsedResult.vfx,
        thought: parsedResult.thought,
        hadScreenContext: hasFrame,
        proactiveTrigger: trigger,
        memoriesSaved,
      });
    }

    const ttsSource = usedApi ? 'realtime' : 'builtin';
    const ttsResult = await maybeSynthesizeAudio(parsedResult.speech, false, parsedResult.expression, ttsSource);
    const resolvedObsOutfit = normalizeOutfitId(parsedResult.outfit);

    return {
      id: replyId,
      speech: parsedResult.speech,
      thought: parsedResult.thought,
      expression: parsedResult.expression,
      behavior: parsedResult.behavior,
      action: resolvedAction,
      vfx: parsedResult.vfx,
      ...(resolvedObsOutfit ? { outfit: resolvedObsOutfit } : {}),
      moodDelta: parsedResult.moodDelta,
      affectionDelta: parsedResult.affectionDelta,
      energyDelta: parsedResult.energyDelta,
      memoriesSaved,
      usedApi,
      modelUsed,
      trigger,
      ttsSource,
      timestamp: replyTimestamp,
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function generateProactiveEvent({ trigger = 'spontaneous', promptHint = '', allowApi = true } = {}) {
    const cfg = getCfg();
    const screenCtx = getScreenSafe();
    const proactiveBudgetCheck = allowApi
      ? canSpendApiCall(cfg, { purpose: `proactive:${trigger}`, allowInCostSaver: false })
      : { allowed: false, reason: 'disabled' };
    const apiConfigured = proactiveBudgetCheck.allowed;

    let parsedResult;
    let usedApi = false;
    let modelUsed = apiConfigured
      ? cfg.model || 'gemini-4-hydrogen'
      : proactiveBudgetCheck.reason === 'daily_budget_exhausted'
        ? 'daily-budget-guard'
        : 'cost-saver-local';

    if (apiConfigured) {
      try {
        const systemPrompt = buildSystemPrompt(`${trigger} ${promptHint}`);
        const userPrompt = [
          `这是一次由桌面陪伴系统自动触发的主动事件：trigger="${trigger}"。`,
          promptHint ? `情境说明：${promptHint}` : '',
          '请以简短自然、有温度、不打扰人的方式说 1~2 句话（不超过 42 字，适合漫画气泡显示），并选择最契合的表情、全身编舞动作(action)与特效。',
        ]
          .filter(Boolean)
          .join('\n');

        const raw = await callModel(
          cfg,
          systemPrompt,
          getRecentHistoryTurns(4),
          userPrompt,
          null,
          { jsonMode: true, timeoutMs: 20000, purpose: `proactive:${trigger}` }
        );
        const parsedJson = extractJsonObjectFromText(raw.text);
        parsedResult = sanitizeParsedBrainOutput(parsedJson, raw.text, raw.thought, {
          expression: trigger === 'late_night' ? 'sleepy' : trigger === 'music_vibe' ? 'amused' : 'happy',
          behavior:
            trigger === 'late_night'
              ? 'dozing_off'
              : trigger === 'focus_reminder' || trigger === 'circadian_morning'
                ? 'stretching'
                : 'happy_bounce',
          action:
            trigger === 'late_night'
              ? 'sleepy_nod'
              : trigger === 'focus_reminder' || trigger === 'circadian_morning' || trigger === 'meal_lunch'
                ? 'cat_stretch'
                : trigger === 'music_vibe'
                  ? 'idol_dance'
                  : 'wave',
          vfx: trigger === 'late_night' ? 'zzz' : trigger === 'music_vibe' ? 'music' : 'sparkle',
        });
        usedApi = true;
      } catch {
        parsedResult = buildOfflineScreenObservation(screenCtx, trigger);
        usedApi = false;
        modelUsed = 'offline-fallback';
      }
    } else {
      parsedResult = buildOfflineScreenObservation(screenCtx, trigger);
    }

    const proactiveSpeech = compactBubbleSpeech(parsedResult.speech, MAX_BUBBLE_CHARS);
    parsedResult = { ...parsedResult, speech: proactiveSpeech };
    const resolvedAction = VALID_ACTIONS.has(parsedResult.action)
      ? parsedResult.action
      : inferActionFromState(parsedResult.expression, parsedResult.behavior);
    const memoriesSaved = applyMemoryUpdates(parsedResult.memoryUpdates || [], 'chat');
    const { levelUp } = applyVitalsDelta({
      moodDelta: parsedResult.moodDelta,
      affectionDelta: parsedResult.affectionDelta,
      energyDelta: parsedResult.energyDelta,
      boredomDelta: -15,
    });

    const replyId = generateId('pro');
    const replyTimestamp = new Date().toISOString();

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: replyId,
        role: 'assistant',
        text: parsedResult.speech,
        timestamp: replyTimestamp,
        expression: parsedResult.expression,
        behavior: parsedResult.behavior,
        action: resolvedAction,
        vfx: parsedResult.vfx,
        thought: parsedResult.thought,
        proactiveTrigger: trigger,
        memoriesSaved,
      });
    }

    const ttsSource = usedApi ? 'realtime' : 'builtin';
    const ttsResult = await maybeSynthesizeAudio(parsedResult.speech, false, parsedResult.expression, ttsSource);
    const resolvedProOutfit = normalizeOutfitId(parsedResult.outfit);

    return {
      id: replyId,
      speech: parsedResult.speech,
      thought: parsedResult.thought,
      expression: parsedResult.expression,
      behavior: parsedResult.behavior,
      action: resolvedAction,
      vfx: parsedResult.vfx,
      ...(resolvedProOutfit ? { outfit: resolvedProOutfit } : {}),
      moodDelta: parsedResult.moodDelta,
      affectionDelta: parsedResult.affectionDelta,
      energyDelta: parsedResult.energyDelta,
      memoriesSaved,
      usedApi,
      modelUsed,
      trigger,
      ttsSource,
      timestamp: replyTimestamp,
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function handleWorldEvent(event = {}) {
    const rawObj = typeof event === 'string' ? { type: event } : event && typeof event === 'object' ? event : {};
    const eventType = String(rawObj.type || rawObj.event || 'unknown').trim();
    if (rawObj.worldState && typeof rawObj.worldState === 'object') {
      updateWorldState(rawObj.worldState);
    }
    const details = {
      ...(rawObj.data && typeof rawObj.data === 'object' ? rawObj.data : {}),
      ...(rawObj.payload && typeof rawObj.payload === 'object' ? rawObj.payload : {}),
      ...rawObj,
    };

    // Always keep Gemini-chan's prompt & world state aware of her exact current outfit!
    if (eventType === 'outfit_changed') {
      const changedOutfitId = normalizeOutfitId(details.outfitId || details.outfit);
      if (changedOutfitId) {
        latestWorldState = {
          ...(latestWorldState && typeof latestWorldState === 'object' ? latestWorldState : {}),
          activeOutfitId: changedOutfitId,
        };
      }
    }

    const cfg = getCfg();
    const nowMs = Date.now();
    const offlineFallback = buildOfflineWorldEventReaction(eventType, details);

    // Record memorable desktop world moments / music taste / focus wins into Shared Memory
    const extraMemoriesSaved = [];
    if (memoryService) {
      try {
        if (eventType === 'app_switched') {
          const switchedApp = details.appName || '';
          if (
            switchedApp &&
            !cfg.privacyBlindfold &&
            !details.isPrivateApp &&
            typeof memoryService.recordAppActivity === 'function'
          ) {
            memoryService.recordAppActivity({
              appName: switchedApp,
              category: details.category || 'system',
              minutesDelta: 0.5,
              hour: new Date().getHours(),
            });
          }
        }
        if (eventType === 'music_started') {
          const title = details.trackTitle || details.musicTrack || details.mediaHint || '';
          if (title && typeof memoryService.recordMusicTaste === 'function') {
            memoryService.recordMusicTaste({ title, appName: details.appName || '' });
          }
        }
        if (eventType === 'focus_completed') {
          const focusLabel =
            details.label || (details.focusTimer && details.focusTimer.label) || '深度专注';
          const totalSec =
            Number(details.totalSec) ||
            (details.focusTimer && Number(details.focusTimer.totalSec)) ||
            Number(details.minutes || 25) * 60;
          const focusMinutes = Math.max(1, Math.round(totalSec / 60));
          if (typeof memoryService.recordFocusCompleted === 'function') {
            memoryService.recordFocusCompleted({ minutes: focusMinutes, label: focusLabel });
          }
          if (
            cfg.sharedMemoryEnabled &&
            focusMinutes >= 5 &&
            typeof memoryService.addMemory === 'function'
          ) {
            const savedFocus = memoryService.addMemory({
              category: 'episode',
              content: `与${cfg.userName || '主人'}并肩完成了 ${focusMinutes} 分钟「${focusLabel}」番茄专注冲刺`,
              importance: 4,
              source: 'chat',
              shared: true,
            });
            if (savedFocus && savedFocus.content) {
              extraMemoriesSaved.push(savedFocus.content);
            }
          }
        }
        if (eventType === 'reminder_due') {
          const remText =
            (details.reminder && details.reminder.text) ||
            details.text ||
            '约定好的重要小事';
          if (cfg.sharedMemoryEnabled && typeof memoryService.addMemory === 'function') {
            const savedRem = memoryService.addMemory({
              category: 'episode',
              content: `已准时向${cfg.userName || '主人'}送达星光提醒：「${remText}」`,
              importance: 3,
              source: 'chat',
              shared: true,
            });
            if (savedRem && savedRem.content) {
              extraMemoriesSaved.push(savedRem.content);
            }
          }
        }
        if (eventType === 'outfit_changed' && !details.autonomous) {
          const oid = normalizeOutfitId(details.outfitId || details.outfit) || 'starlight_idol';
          const oname = (OUTFIT_META[oid] && OUTFIT_META[oid].name) || oid;
          if (cfg.sharedMemoryEnabled && typeof memoryService.addMemory === 'function') {
            if (typeof memoryService.getSnapshot === 'function' && typeof memoryService.deleteMemory === 'function') {
              const prevSnap = memoryService.getSnapshot();
              const prevEntries = prevSnap && Array.isArray(prevSnap.entries) ? prevSnap.entries : [];
              for (const entry of prevEntries) {
                if (entry && typeof entry.content === 'string' && entry.content.startsWith('当前穿搭偏好：主人为我换上了「')) {
                  memoryService.deleteMemory(entry.id);
                }
              }
            }
            const savedOutfitMem = memoryService.addMemory({
              category: 'preference',
              content: `当前穿搭偏好：主人为我换上了「${oname}」(${oid})`,
              importance: 2,
              source: 'chat',
              shared: true,
            });
            if (savedOutfitMem && savedOutfitMem.content) {
              extraMemoriesSaved.push(savedOutfitMem.content);
            }
          }
        }
        const momentLabels = {
          floor_collapsed: '窗口失足着陆',
          perch_arrived: '窗口边缘蹲守',
          edge_peek_spotted: details.isWindowBorder ? '窗边偷看被抓包' : '屏幕边缘偷看被抓包',
          cursor_caught: '逗猫抓鼠标胜利',
          power_ac: '插电能量充能',
          power_battery: '切换电池模式',
          low_battery: '低电量贴心提醒',
          high_load: '高负载降温应援',
          music_started: '桌面音乐节拍共振',
          circadian_shift: '昼夜节律陪伴切换',
          focus_started: '开启番茄专注冲刺',
          focus_completed: '番茄专注通关',
          affection_level_up: '羁绊升级里程碑',
          summoned_to_cursor: '响应鼠标召唤',
          reminder_due: '准时星光提醒',
          outfit_changed: '星光主题换装',
          starlight_levitate: '星光优雅悬浮',
          approached_cursor: '主动飞到光标旁',
          tea_break: '悠闲下午茶时光',
          study_companion: '笔记陪跑伴学',
          auto_diary_written: '自动书写星伴日记',
          drag_snapped_window: '磁吸落座窗口',
          window_hopped: '星光跨窗跳跳乐',
          window_coaster: '窗口过山车冲浪',
          ceiling_swing_started: '屏幕顶荡秋千',
          sneak_nap_caught: '偷摸打盹被抓包',
          taskbar_daydream: '任务栏发呆放空',
          goofy_tease_moment: '调皮鬼脸卖萌',
          bottom_loli_sit: '屏幕底边鸭子坐',
        };
        if (momentLabels[eventType] && typeof memoryService.recordWorldMoment === 'function') {
          let note = '';
          if (eventType === 'perch_arrived' && details.appName) {
            note = `蹲守在「${details.appName}」窗口边陪主人`;
          } else if (eventType === 'edge_peek_spotted') {
            if (details.isWindowBorder && details.appName) {
              note = `从「${details.appName}」窗边偷看被主人抓包`;
            } else {
              const sLabel = (details.windowBorderSide || details.edgeSide) === 'left' ? '左边' : '右边';
              note = `从屏幕${sLabel}边缘偷看被主人抓包`;
            }
          } else if (eventType === 'drag_snapped_window' && details.appName) {
            const edge = String(details.edge || '').toLowerCase();
            note =
              edge === 'left' || edge === 'right' || details.pose === 'peek_side'
                ? `磁吸扒在「${details.appName}」侧边框偷看`
                : `磁吸落座在「${details.appName}」窗口顶边`;
          } else if (eventType === 'window_hopped') {
            const fromA = details.fromApp || details.sourceApp || '';
            const toA = details.toApp || details.targetApp || details.appName || '';
            note = fromA && toA ? `从「${fromA}」跨窗跳到「${toA}」` : toA ? `跨窗跳到「${toA}」` : '';
          } else if (eventType === 'window_coaster' && details.appName) {
            note = `乘着「${details.appName}」体验桌面过山车`;
          } else if (eventType === 'music_started' && (details.trackTitle || details.mediaHint)) {
            note = `一起听了「${details.trackTitle || details.mediaHint}」`;
          } else if (eventType === 'focus_completed') {
            const focusLabel =
              details.label || (details.focusTimer && details.focusTimer.label) || '深度专注';
            const totalSec =
              Number(details.totalSec) ||
              (details.focusTimer && Number(details.focusTimer.totalSec)) ||
              Number(details.minutes || 25) * 60;
            note = `并肩完成 ${Math.max(1, Math.round(totalSec / 60))} 分钟「${focusLabel}」`;
          } else if (eventType === 'affection_level_up') {
            const lvl = details.level || details.affectionLevel || getVitalsSafe().affectionLevel;
            const title = details.title || details.affectionTitle || getVitalsSafe().affectionTitle;
            note = `晋升 Lv.${lvl}「${title}」`;
          } else if (eventType === 'reminder_due') {
            const remText = (details.reminder && details.reminder.text) || details.text || '';
            if (remText) note = `准时提醒：「${remText}」`;
          } else if (eventType === 'outfit_changed') {
            const oid = normalizeOutfitId(details.outfitId || details.outfit) || 'starlight_idol';
            const oname = (OUTFIT_META[oid] && OUTFIT_META[oid].name) || oid;
            note = `${details.autonomous ? '自主换上' : '换上'}「${oname}」`;
          }
          memoryService.recordWorldMoment({
            eventType,
            label: momentLabels[eventType],
            note,
          });
        }
      } catch {
        // ignore memory ecology telemetry failures
      }
    }

    // Cost Control: guarantee 0 external API calls for outfits, window snaps/hops/peeks,
    // ceiling_swing, sneak_nap_caught, taskbar_daydream, goofy_tease, touches, mini-games & clipboard_offer.
    // Under apiCostSaverMode (default ON), ALL world events stay ¥0 local!
    const zeroCostOnlyEvents = new Set([
      'outfit_changed',
      'edge_peek_spotted',
      'drag_snapped_window',
      'window_hopped',
      'window_coaster',
      'perch_arrived',
      'close_btn_tease',
      'cursor_caught',
      'floor_collapsed',
      'soft_landing',
      'starlight_levitate',
      'window_minimized',
      'app_switched',
      'clipboard_offer',
      'minigame_invite',
      'ceiling_swing_started',
      'sneak_nap_caught',
      'taskbar_daydream',
      'goofy_tease_moment',
      'bottom_loli_sit',
    ]);
    const aiWorthyEvents = new Set([
      'circadian_shift',
      'music_started',
      'high_load',
      'low_battery',
      'focus_completed',
      'affection_level_up',
    ]);
    const worldBudgetCheck =
      !zeroCostOnlyEvents.has(eventType)
        ? canSpendApiCall(cfg, { purpose: `world:${eventType}`, allowInCostSaver: false })
        : { allowed: false, reason: 'zero_cost_event' };
    const wantsAi =
      worldBudgetCheck.allowed &&
      (Boolean(details.forceApi) ||
        (aiWorthyEvents.has(eventType) && nowMs - lastWorldAiAt >= WORLD_AI_THROTTLE_MS));

    let parsedResult = offlineFallback;
    let usedApi = false;
    let modelUsed = wantsAi ? cfg.model || 'gemini-4-hydrogen' : 'world-persona-reflex';

    if (wantsAi) {
      lastWorldAiAt = nowMs;
      try {
        const contextLines = [
          `屏幕家园实时事件触发：event="${eventType}"`,
          details.appName ? `相关应用：${details.appName}` : '',
          details.windowTitle ? `窗口标题：${details.windowTitle}` : '',
          details.trackTitle || details.musicTrack || details.mediaHint
            ? `音乐曲目：${details.trackTitle || details.musicTrack || details.mediaHint}`
            : '',
          details.phase || details.circadianPhase
            ? `昼夜时段切换至：${CIRCADIAN_LABELS[details.phase || details.circadianPhase] || details.phase || details.circadianPhase}`
            : '',
          details.batteryPercent !== undefined ? `电池电量：${details.batteryPercent}%` : '',
          details.cpuPercent !== undefined ||
          details.ramPercent !== undefined ||
          details.cpuUsage !== undefined ||
          details.ramUsage !== undefined
            ? `系统负载：CPU ${details.cpuPercent ?? details.cpuUsage ?? '?'}% / 内存 ${details.ramPercent ?? details.ramUsage ?? '?'}%`
            : '',
          eventType.startsWith('focus_')
            ? `番茄专注信息：任务「${details.label || (details.focusTimer && details.focusTimer.label) || '深度专注'}」，总计 ${Math.max(1, Math.round((Number(details.totalSec) || (details.focusTimer && Number(details.focusTimer.totalSec)) || Number(details.minutes || 25) * 60) / 60))} 分钟`
            : '',
          eventType === 'affection_level_up'
            ? `羁绊升级：晋升至 Lv.${details.level || details.affectionLevel || getVitalsSafe().affectionLevel}「${details.title || details.affectionTitle || getVitalsSafe().affectionTitle}」`
            : '',
          '请以住在桌面里的猫娘室友口吻，用 1~2 句精炼灵动的话做出即时反应（不超过 42 字，适合漫画气泡一眼读完），并选择最匹配的 expression、behavior、action 和 vfx。',
        ]
          .filter(Boolean)
          .join('\n');

        const systemPrompt = buildSystemPrompt(`world:${eventType} ${details.appName || ''} ${details.trackTitle || details.mediaHint || ''}`);
        const raw = await callModel(
          cfg,
          systemPrompt,
          getRecentHistoryTurns(4),
          contextLines,
          null,
          { jsonMode: true, timeoutMs: 18000, purpose: `world:${eventType}` }
        );
        const parsedJson = extractJsonObjectFromText(raw.text);
        parsedResult = sanitizeParsedBrainOutput(parsedJson, raw.text, raw.thought, {
          expression: offlineFallback.expression,
          behavior: offlineFallback.behavior,
          action: offlineFallback.action,
          vfx: offlineFallback.vfx,
          moodDelta: offlineFallback.moodDelta,
          affectionDelta: offlineFallback.affectionDelta,
          energyDelta: offlineFallback.energyDelta,
        });
        usedApi = true;
      } catch {
        parsedResult = offlineFallback;
        usedApi = false;
        modelUsed = 'world-offline-fallback';
      }
    }

    const worldSpeech = compactBubbleSpeech(parsedResult.speech, MAX_BUBBLE_CHARS);
    parsedResult = { ...parsedResult, speech: worldSpeech };

    const resolvedAction = VALID_ACTIONS.has(parsedResult.action)
      ? parsedResult.action
      : inferActionFromState(parsedResult.expression, parsedResult.behavior);
    const memoriesSaved = [
      ...extraMemoriesSaved,
      ...applyMemoryUpdates(parsedResult.memoryUpdates || [], 'vision'),
    ];

    const { levelUp } = applyVitalsDelta({
      moodDelta: parsedResult.moodDelta ?? 1,
      affectionDelta: parsedResult.affectionDelta ?? 1,
      energyDelta: parsedResult.energyDelta ?? 0,
      boredomDelta:
        eventType === 'focus_completed' ? -20 : eventType === 'cursor_caught' ? -15 : -6,
      curiosityDelta: eventType === 'perch_arrived' || eventType === 'focus_started' ? 2 : 0,
      incrementInteractions: eventType === 'focus_completed' ? 1 : 0,
    });

    const replyId = generateId('world');
    const replyTimestamp = new Date().toISOString();

    const shouldRecordInChat =
      Boolean(details.recordInChat) ||
      usedApi ||
      eventType === 'circadian_shift' ||
      eventType === 'low_battery' ||
      eventType === 'high_load' ||
      eventType === 'music_started' ||
      eventType === 'focus_completed' ||
      eventType === 'affection_level_up' ||
      eventType === 'reminder_due';

    if (shouldRecordInChat && memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: replyId,
        role: 'assistant',
        text: parsedResult.speech,
        timestamp: replyTimestamp,
        expression: parsedResult.expression,
        behavior: parsedResult.behavior,
        action: resolvedAction,
        vfx: parsedResult.vfx,
        thought: parsedResult.thought,
        proactiveTrigger: `world:${eventType}`,
        memoriesSaved,
      });
    }

    const skipTts =
      eventType === 'clipboard_offer' ||
      eventType === 'focus_midpoint' ||
      eventType === 'auto_privacy_on' ||
      eventType === 'auto_yield_on';
    const ttsSource = usedApi ? 'realtime' : 'builtin';
    const ttsResult = await maybeSynthesizeAudio(parsedResult.speech, skipTts, parsedResult.expression, ttsSource);

    const resolvedWorldOutfit = normalizeOutfitId(
      parsedResult.outfit || (eventType === 'outfit_changed' ? details.outfitId || details.outfit : undefined)
    );
    let miniGameInvite;
    if (eventType === 'minigame_invite') {
      const rawGame = String(details.game || details.miniGame || 'rps').trim().toLowerCase();
      const normalizedGame =
        rawGame === 'fortune' || rawGame === 'star_fortune' || rawGame === 'daily_fortune'
          ? 'fortune'
          : 'rps';
      miniGameInvite = { game: normalizedGame };
    }

    return {
      id: replyId,
      speech: parsedResult.speech,
      thought: parsedResult.thought,
      expression: parsedResult.expression,
      behavior: parsedResult.behavior,
      action: resolvedAction,
      vfx: parsedResult.vfx,
      ...(resolvedWorldOutfit ? { outfit: resolvedWorldOutfit } : {}),
      ...(miniGameInvite ? { miniGameInvite } : {}),
      moodDelta: parsedResult.moodDelta ?? 1,
      affectionDelta: parsedResult.affectionDelta ?? 1,
      energyDelta: parsedResult.energyDelta ?? 0,
      memoriesSaved,
      usedApi,
      modelUsed,
      trigger: `world:${eventType}`,
      ttsSource,
      timestamp: replyTimestamp,
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function handleTreatFeed(treatInput) {
    const rawId =
      typeof treatInput === 'string'
        ? treatInput.trim()
        : treatInput && typeof treatInput === 'object'
          ? String(treatInput.treatId || treatInput.id || '').trim()
          : '';

    const cfg = getCfg();
    const userName = cfg.userName || '主人';

    const TREAT_CATALOG = {
      dried_fish: {
        id: 'dried_fish',
        name: '香脆星光小鱼干',
        vitals: { moodDelta: 8, affectionDelta: 5, energyDelta: 3, boredomDelta: -18, curiosityDelta: 2 },
        pool: [
          {
            speech: `哇香脆小鱼干！！咔嚓超好吃，给${userName}星光蹦跳♡`,
            thought: '尾巴幸福地翘成问号啦！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'stars',
          },
          {
            speech: `喵呜满嘴星光酥香！小鱼干能量拉满陪你冲鸭✦`,
            thought: '这就是猫娘界最高规格的投喂呀！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'hearts',
          },
          {
            speech: `咔嚓太美味啦！报答${userName}跳支迷你感谢舞喵♪`,
            thought: '嘴角沾了一点星尘饼干屑嘿嘿',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            action: 'idol_dance',
            vfx: 'stars',
          },
        ],
      },
      star_macaron: {
        id: 'star_macaron',
        name: '星辉马卡龙',
        vitals: { moodDelta: 9, affectionDelta: 6, energyDelta: 2, boredomDelta: -16, curiosityDelta: 1 },
        pool: [
          {
            speech: `甜丝丝的星辉马卡龙！接住我的专属心动 Wink ♡`,
            thought: '甜到心里冒出好多粉红小爱心！',
            expression: 'love',
            behavior: 'petting_enjoy',
            action: 'wink_pose',
            vfx: 'hearts',
          },
          {
            speech: `外酥内软超梦幻～最后半口分${userName}一起甜喵！`,
            thought: '和主人分享甜点最幸福了///',
            expression: 'love',
            behavior: 'shy_fidget',
            action: 'shy_wiggle',
            vfx: 'hearts',
          },
          {
            speech: `哼哼算${userName}会哄猫娘！好感度直接拉满喵✦`,
            thought: '幸福指数直接飙到 100%！',
            expression: 'happy',
            behavior: 'playful_tease',
            action: 'wink_pose',
            vfx: 'sparkle',
          },
        ],
      },
      iced_americano: {
        id: 'iced_americano',
        name: '双子星冰美式',
        vitals: { moodDelta: 5, affectionDelta: 3, energyDelta: 12, curiosityDelta: 8, boredomDelta: -15 },
        pool: [
          {
            speech: `咕嘟好冰好提神！灵感魔法充能 200%，秒杀 Bug✦`,
            thought: '咖啡因配星辉，算力全开！！',
            expression: 'coding',
            behavior: 'coding_cheer',
            action: 'magic_cast',
            vfx: 'magic',
          },
          {
            speech: `冰美式续命成功！四芒星算力核心超频应援喵✦`,
            thought: '陪程序员主人当然要喝同款提神神器！',
            expression: 'starry_burst',
            behavior: 'coding_cheer',
            action: 'magic_cast',
            vfx: 'stars',
          },
          {
            speech: `干杯${userName}！瞌睡虫全退散，硬骨头快端上来喵！`,
            thought: '好奇心和干劲都在疯狂燃烧～',
            expression: 'focused',
            behavior: 'thinking_spark',
            action: 'happy_jump',
            vfx: 'sparkle',
          },
        ],
      },
      starlight_milk: {
        id: 'starlight_milk',
        name: '温热星光热牛奶',
        vitals: { moodDelta: 7, affectionDelta: 4, energyDelta: 9, boredomDelta: -14, curiosityDelta: 0 },
        pool: [
          {
            speech: `呼噜暖呼呼热牛奶最治愈啦～伸个大懒腰喵♡`,
            thought: '奶香味裹着星光，好安心呀…',
            expression: 'love',
            behavior: 'stretching',
            action: 'cat_stretch',
            vfx: 'sparkle',
          },
          {
            speech: `嘬一口留了小白胡子～${userName}累了也喝杯热的哦♡`,
            thought: '被主人细心照顾的感觉真好～',
            expression: 'happy',
            behavior: 'petting_enjoy',
            action: 'cat_stretch',
            vfx: 'hearts',
          },
          {
            speech: `软绵绵的牛奶把疲惫全融化啦，温柔守着你喵～`,
            thought: '能量温和回满中～',
            expression: 'love',
            behavior: 'stretching',
            action: 'shy_wiggle',
            vfx: 'sparkle',
          },
        ],
      },
    };

    const treat = TREAT_CATALOG[rawId] || TREAT_CATALOG.dried_fish;
    const chosen = pickFromPool(`treat:${treat.id}`, treat.pool);
    const nowIso = new Date().toISOString();
    const memoriesSaved = [];

    if (memoryService) {
      try {
        let prevCount = 0;
        if (typeof memoryService.getEcologyProfile === 'function') {
          const eco = memoryService.getEcologyProfile();
          const prevEntry = (eco.treatStats && eco.treatStats.favoriteTreats || []).find(
            (t) => t.treatId === treat.id
          );
          prevCount = prevEntry ? prevEntry.count : 0;
        }
        if (typeof memoryService.recordTreatFed === 'function') {
          memoryService.recordTreatFed({ treatId: treat.id, treatName: treat.name });
        }
        if (typeof memoryService.recordWorldMoment === 'function') {
          memoryService.recordWorldMoment({
            eventType: 'treat_fed',
            label: '投喂小零食时光',
            note: `${userName}投喂了${treat.name}`,
          });
        }
        if (
          cfg.sharedMemoryEnabled &&
          (prevCount === 0 || (prevCount + 1) % 5 === 0) &&
          typeof memoryService.addMemory === 'function'
        ) {
          const memText =
            prevCount === 0
              ? `${userName}第一次投喂了「${treat.name}」，Gemini娘开心得尾巴直晃`
              : `${userName}已经累计投喂了 ${prevCount + 1} 次「${treat.name}」`;
          const entry = memoryService.addMemory({
            category: 'episode',
            content: memText,
            importance: prevCount === 0 ? 4 : 3,
            source: 'chat',
            shared: true,
          });
          if (entry && entry.content) {
            memoriesSaved.push(entry.content);
          }
        }
      } catch {
        // ignore ecology write failure
      }
    }

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: generateId('msg'),
        role: 'user',
        text: `（投喂了小零食：${treat.name}）`,
        timestamp: nowIso,
      });
    }

    const { levelUp } = applyVitalsDelta({
      ...treat.vitals,
      incrementInteractions: 1,
    });

    const replyId = generateId('treat');
    const replyTimestamp = new Date().toISOString();

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: replyId,
        role: 'assistant',
        text: chosen.speech,
        timestamp: replyTimestamp,
        expression: chosen.expression,
        behavior: chosen.behavior,
        action: chosen.action,
        vfx: chosen.vfx,
        thought: chosen.thought,
        proactiveTrigger: `treat:${treat.id}`,
        memoriesSaved,
      });
    }

    const treatSpeech = compactBubbleSpeech(chosen.speech, MAX_BUBBLE_CHARS);
    const ttsSource = 'builtin';
    const ttsResult = await maybeSynthesizeAudio(treatSpeech, false, chosen.expression, ttsSource);

    return {
      id: replyId,
      speech: treatSpeech,
      thought: chosen.thought,
      expression: chosen.expression,
      behavior: chosen.behavior,
      action: chosen.action,
      vfx: chosen.vfx,
      moodDelta: treat.vitals.moodDelta,
      affectionDelta: treat.vitals.affectionDelta,
      energyDelta: treat.vitals.energyDelta,
      memoriesSaved,
      usedApi: false,
      modelUsed: 'treat-persona-reflex',
      trigger: `treat:${treat.id}`,
      ttsSource,
      timestamp: replyTimestamp,
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function handleDroppedFile({
    fileName = '',
    kind = '',
    textContent = '',
    base64 = '',
    mime = '',
    filePath = '',
    sizeBytes = 0,
    blocked = false,
    error = '',
  } = {}) {
    const cfg = getCfg();
    const safeName =
      String(fileName || '').trim() ||
      (filePath ? String(filePath).split(/[\\/]/).pop() : '') ||
      '未命名文件';
    const rawKind = typeof kind === 'string' ? kind.trim().toLowerCase() : '';

    // Respect desktopWorldService blocked-secret safety guard
    if (blocked || rawKind === 'blocked') {
      return {
        id: generateId('drop'),
        speech: `哇呀！文件「${safeName}」看起来包含敏感密钥或隐私配置，为了主人的安全我已经乖乖移开视线、绝对不会读取或上传它哦～`,
        thought: '安全第一，乖猫娘绝不偷看密钥文件！',
        expression: 'shy',
        behavior: 'privacy_hide',
        action: 'shy_wiggle',
        vfx: 'blush',
        moodDelta: 1,
        affectionDelta: 1,
        energyDelta: 0,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'privacy-guard',
        trigger: 'file_drop',
        ttsSource: 'builtin',
        timestamp: new Date().toISOString(),
      };
    }

    const cleanBase64 =
      typeof base64 === 'string' && base64.trim()
        ? base64.replace(/^data:[^;]+;base64,/, '').trim()
        : '';
    const rawText = typeof textContent === 'string' ? textContent : '';
    const inferredKind = inferDroppedFileKind(safeName, mime, cleanBase64, rawText);
    const resolvedKind =
      rawKind && rawKind !== 'text' && rawKind !== 'file' && rawKind !== 'unknown'
        ? rawKind
        : inferredKind;
    const resolvedMime = mime || (resolvedKind === 'image' ? 'image/png' : 'text/plain');
    const redactedText = rawText ? redactSensitiveTokens(rawText).slice(0, MAX_DROPPED_TEXT_CHARS) : '';
    const hasInspectablePayload = Boolean(
      (resolvedKind === 'image' && cleanBase64) || redactedText.trim()
    );

    if (!hasInspectablePayload && error) {
      return {
        id: generateId('drop'),
        speech: `收到「${safeName}」啦，不过刚刚读取时遇到一点限制（${String(error).slice(0, 80)}）。主人的图片不超过 4MB，或者常见代码/Markdown/日志文本都可以直接拖给我看喵！`,
        thought: '这个文件稍微有点大或者格式太神秘啦…',
        expression: 'curious',
        behavior: 'curious_gaze',
        action: 'shy_wiggle',
        vfx: 'sparkle',
        moodDelta: 0,
        affectionDelta: 1,
        energyDelta: 0,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'file-guard',
        trigger: 'file_drop',
        ttsSource: 'builtin',
        timestamp: new Date().toISOString(),
      };
    }

    const nowIso = new Date().toISOString();
    const attachedThumb =
      resolvedKind === 'image' && cleanBase64
        ? `data:${resolvedMime};base64,${cleanBase64}`
        : undefined;

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: generateId('msg'),
        role: 'user',
        text: `（拖放投喂了文件：${safeName} [${resolvedKind}]）`,
        timestamp: nowIso,
        attachedImageThumb: attachedThumb,
      });
    }

    const offlineSummary = buildOfflineDroppedFileSummary({
      fileName: safeName,
      kind: resolvedKind,
      textContent: redactedText,
      base64: cleanBase64,
      mime: resolvedMime,
      sizeBytes,
    });

    const fileBudgetCheck = canSpendApiCall(cfg, { purpose: 'file_drop', allowInCostSaver: true });
    let parsedResult = offlineSummary;
    let usedApi = false;
    let modelUsed = fileBudgetCheck.allowed
      ? cfg.model || 'gemini-4-hydrogen'
      : fileBudgetCheck.reason === 'daily_budget_exhausted'
        ? 'daily-budget-guard'
        : 'offline-file-inspector';

    if (fileBudgetCheck.allowed && hasInspectablePayload) {
      try {
        const systemPrompt = buildSystemPrompt(`file_drop ${safeName} ${resolvedKind}`);
        const inspectInstructions =
          resolvedKind === 'image'
            ? `主人直接把图片「${safeName}」拖到你身上给你看啦！请开心地仔细观察画面内容，给出生动有用的点评、要点或建议，并在最后温柔问一句是否需要记住关键细节；如果图片体现了主人正在做的明确项目/喜好，可提炼 1 条 memoryUpdates。`
            : resolvedKind === 'code' || resolvedKind === 'log'
              ? `主人直接把${resolvedKind === 'log' ? '日志' : '代码'}文件「${safeName}」拖到你身上请你帮忙看！请快速提炼核心用途、发现的关键报错或优化点（简明清晰、有实用价值），并在合适时给出 memoryUpdates 记住项目背景。\n\n\`\`\`\n${redactedText}\n\`\`\``
              : `主人直接把文档文件「${safeName}」（类型：${resolvedKind}）拖到你身上给你看！请热情地总结 2~4 个核心要点，如果包含值得长期记住的偏好/项目/事实，提炼到 memoryUpdates 并顺口告诉主人。\n\n\`\`\`\n${redactedText}\n\`\`\``;

        const raw = await callModel(
          cfg,
          systemPrompt,
          getRecentHistoryTurns(6),
          inspectInstructions,
          resolvedKind === 'image' && cleanBase64
            ? { base64: cleanBase64, mime: resolvedMime }
            : null,
          { jsonMode: true, timeoutMs: API_TIMEOUT_MS, purpose: 'file_drop' }
        );
        const parsedJson = extractJsonObjectFromText(raw.text);
        parsedResult = sanitizeParsedBrainOutput(parsedJson, raw.text, raw.thought, {
          expression: resolvedKind === 'code' || resolvedKind === 'log' ? 'coding' : 'starry_burst',
          behavior: 'thinking_spark',
          action: resolvedKind === 'image' ? 'screen_peek' : 'magic_cast',
          vfx: resolvedKind === 'image' ? 'stars' : 'magic',
          moodDelta: 3,
          affectionDelta: 2,
          energyDelta: 0,
        });
        usedApi = true;
      } catch (err) {
        const friendly = formatFriendlyApiError(err, cfg);
        parsedResult = {
          ...offlineSummary,
          speech: `${offlineSummary.speech}\n（注：刚刚连线 AI 深度解析遇到一点小状况——${friendly.hint}）`,
        };
        usedApi = false;
        modelUsed = friendly.code ? `api-error-${friendly.code}` : 'file-offline-fallback';
      }
    }

    const resolvedAction = VALID_ACTIONS.has(parsedResult.action)
      ? parsedResult.action
      : inferActionFromState(parsedResult.expression, parsedResult.behavior);
    const memoriesSaved = applyMemoryUpdates(parsedResult.memoryUpdates || [], 'chat');

    if (memoryService && typeof memoryService.recordDroppedFile === 'function') {
      try {
        memoryService.recordDroppedFile({
          fileName: safeName,
          kind: resolvedKind,
          summary: usedApi ? parsedResult.speech.slice(0, 100) : offlineSummary.shortSummary,
        });
      } catch {
        // ignore ecology write failure
      }
    }

    const { levelUp } = applyVitalsDelta({
      moodDelta: parsedResult.moodDelta ?? 3,
      affectionDelta: parsedResult.affectionDelta ?? 2,
      energyDelta: parsedResult.energyDelta ?? 0,
      curiosityDelta: 4,
      boredomDelta: -14,
      incrementInteractions: 1,
      incrementChats: 1,
    });

    const replyId = generateId('drop');
    const replyTimestamp = new Date().toISOString();

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: replyId,
        role: 'assistant',
        text: parsedResult.speech,
        timestamp: replyTimestamp,
        expression: parsedResult.expression,
        behavior: parsedResult.behavior,
        action: resolvedAction,
        vfx: parsedResult.vfx,
        thought: parsedResult.thought,
        memoriesSaved,
      });
    }

    const ttsSource = usedApi ? 'realtime' : 'builtin';
    const ttsResult = await maybeSynthesizeAudio(parsedResult.speech, false, parsedResult.expression, ttsSource);

    return {
      id: replyId,
      speech: parsedResult.speech,
      thought: parsedResult.thought,
      expression: parsedResult.expression,
      behavior: parsedResult.behavior,
      action: resolvedAction,
      vfx: parsedResult.vfx,
      moodDelta: parsedResult.moodDelta ?? 3,
      affectionDelta: parsedResult.affectionDelta ?? 2,
      energyDelta: parsedResult.energyDelta ?? 0,
      memoriesSaved,
      usedApi,
      modelUsed,
      trigger: 'file_drop',
      ttsSource,
      timestamp: replyTimestamp,
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function analyzeClipboardSnippet(text, meta = {}) {
    const cfg = getCfg();
    const rawInput = typeof text === 'string' ? text.trim() : '';
    if (!rawInput) {
      return {
        id: generateId('clip'),
        speech: '咦，剪贴板里好像空空如也呀～主人先复制报错信息或代码片段，我再帮你火速诊断喵！',
        thought: '没有检测到需要分析的内容呢',
        expression: 'curious',
        behavior: 'curious_gaze',
        action: 'shy_wiggle',
        vfx: 'sparkle',
        moodDelta: 0,
        affectionDelta: 0,
        energyDelta: 0,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'clipboard-empty',
        trigger: 'clipboard_analyze',
        ttsSource: 'builtin',
        timestamp: new Date().toISOString(),
      };
    }

    const cleanSnippet = redactSensitiveTokens(rawInput).slice(0, MAX_CLIPBOARD_TEXT_CHARS);
    const nowIso = new Date().toISOString();

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      const preview = cleanSnippet.replace(/\s+/g, ' ').slice(0, 120);
      memoryService.appendChatMessage({
        id: generateId('msg'),
        role: 'user',
        text: `（请帮我分析剪贴板内容）${preview}${cleanSnippet.length > 120 ? '…' : ''}`,
        timestamp: nowIso,
      });
    }

    const offlineDiag = buildOfflineClipboardAnalysis(cleanSnippet);
    const clipBudgetCheck = canSpendApiCall(cfg, { purpose: 'clipboard_analyze', allowInCostSaver: true });
    let parsedResult = offlineDiag;
    let usedApi = false;
    let modelUsed = clipBudgetCheck.allowed
      ? cfg.model || 'gemini-4-hydrogen'
      : clipBudgetCheck.reason === 'daily_budget_exhausted'
        ? 'daily-budget-guard'
        : 'offline-clipboard-doctor';

    if (clipBudgetCheck.allowed) {
      try {
        const systemPrompt = buildSystemPrompt(`clipboard_analyze ${cleanSnippet.slice(0, 120)}`);
        const clipPrompt = [
          '主人刚刚点击了「帮我看看」，请你分析以下剪贴板片段（已自动脱敏）：',
          meta && meta.kind ? `检测类型提示：${meta.kind}` : '',
          '如果是报错或堆栈，请直接说明根因 + 给出 1~2 步具体修复方案；如果是代码或文本，请简明解读重点或改进建议。保持你的可爱灵动口吻且干货满满！',
          '',
          '```',
          cleanSnippet,
          '```',
        ]
          .filter(Boolean)
          .join('\n');

        const raw = await callModel(
          cfg,
          systemPrompt,
          getRecentHistoryTurns(4),
          clipPrompt,
          null,
          { jsonMode: true, timeoutMs: API_TIMEOUT_MS, purpose: 'clipboard_analyze' }
        );
        const parsedJson = extractJsonObjectFromText(raw.text);
        parsedResult = sanitizeParsedBrainOutput(parsedJson, raw.text, raw.thought, {
          expression: 'coding',
          behavior: 'coding_cheer',
          action: 'magic_cast',
          vfx: 'magic',
          moodDelta: 2,
          affectionDelta: 2,
          energyDelta: 0,
        });
        usedApi = true;
      } catch (err) {
        const friendly = formatFriendlyApiError(err, cfg);
        parsedResult = {
          ...offlineDiag,
          speech: `${offlineDiag.speech}\n（连线深度解析时遇到波动：${friendly.hint}）`,
        };
        usedApi = false;
        modelUsed = friendly.code ? `api-error-${friendly.code}` : 'clipboard-offline-fallback';
      }
    }

    const resolvedAction = VALID_ACTIONS.has(parsedResult.action)
      ? parsedResult.action
      : inferActionFromState(parsedResult.expression, parsedResult.behavior);
    const memoriesSaved = applyMemoryUpdates(parsedResult.memoryUpdates || [], 'chat');

    if (memoryService && typeof memoryService.recordWorldMoment === 'function') {
      try {
        memoryService.recordWorldMoment({
          eventType: 'clipboard_help',
          label: '剪贴板排错支援',
          incrementClipboardHelp: true,
        });
      } catch {
        // ignore ecology write failure
      }
    }

    const { levelUp } = applyVitalsDelta({
      moodDelta: parsedResult.moodDelta ?? 2,
      affectionDelta: parsedResult.affectionDelta ?? 2,
      energyDelta: parsedResult.energyDelta ?? 0,
      boredomDelta: -10,
      curiosityDelta: 3,
      incrementInteractions: 1,
      incrementChats: 1,
    });

    const replyId = generateId('clip');
    const replyTimestamp = new Date().toISOString();

    if (memoryService && typeof memoryService.appendChatMessage === 'function') {
      memoryService.appendChatMessage({
        id: replyId,
        role: 'assistant',
        text: parsedResult.speech,
        timestamp: replyTimestamp,
        expression: parsedResult.expression,
        behavior: parsedResult.behavior,
        action: resolvedAction,
        vfx: parsedResult.vfx,
        thought: parsedResult.thought,
        memoriesSaved,
      });
    }

    const ttsSource = usedApi ? 'realtime' : 'builtin';
    const ttsResult = await maybeSynthesizeAudio(parsedResult.speech, false, parsedResult.expression, ttsSource);

    return {
      id: replyId,
      speech: parsedResult.speech,
      thought: parsedResult.thought,
      expression: parsedResult.expression,
      behavior: parsedResult.behavior,
      action: resolvedAction,
      vfx: parsedResult.vfx,
      moodDelta: parsedResult.moodDelta ?? 2,
      affectionDelta: parsedResult.affectionDelta ?? 2,
      energyDelta: parsedResult.energyDelta ?? 0,
      memoriesSaved,
      usedApi,
      modelUsed,
      trigger: 'clipboard_analyze',
      ttsSource,
      timestamp: replyTimestamp,
      ...(levelUp ? { levelUp } : {}),
      ...(ttsResult ? { audioBase64: ttsResult.audioBase64, audioMime: ttsResult.mime } : {}),
    };
  }

  async function generateDailyDiary(opts = {}) {
    const cfg = getCfg();
    const today = getLocalDateString();
    const vitals = getVitalsSafe();
    const screen = getScreenSafe();
    const userName = cfg.userName || '主人';
    const petName = cfg.petName || 'Gemini娘';

    const history =
      memoryService && typeof memoryService.getChatHistory === 'function'
        ? memoryService.getChatHistory()
        : [];
    const todayMsgs = history.filter((m) => (m.timestamp || '').startsWith(today));
    const snapshot =
      memoryService && typeof memoryService.getSnapshot === 'function'
        ? memoryService.getSnapshot()
        : { entries: [] };
    const todayMemories = (snapshot.entries || []).filter((e) =>
      (e.updatedAt || e.createdAt || '').startsWith(today)
    );

    let diaryDraft = null;
    const diaryBudgetCheck = canSpendApiCall(cfg, {
      purpose: 'daily_diary',
      allowInCostSaver: Boolean(opts && opts.manual),
    });

    if (diaryBudgetCheck.allowed) {
      try {
        const msgLines = todayMsgs
          .slice(-24)
          .map((m) => `[${m.role === 'user' ? userName : petName}] ${m.text.slice(0, 120)}`)
          .join('\n');
        const memLines = todayMemories
          .slice(0, 10)
          .map((m) => `- (${m.category}) ${m.content}`)
          .join('\n');

        const diaryPrompt = [
          `请你以异瞳星辉猫娘「${petName}」的第一人称口吻，为今天（${today}）写一篇温暖可爱的桌面陪伴日记。`,
          `好感度：Lv.${vitals.affectionLevel} ${vitals.affectionTitle}（${vitals.affection}），连续陪伴第 ${vitals.streakDays} 天，今日交互 ${todayMsgs.length} 条。`,
          `最近活跃桌面应用：${screen.appName || 'Desktop'}${screen.windowTitle ? ` (${screen.windowTitle})` : ''}。`,
          msgLines ? `\n【今日对话片段】\n${msgLines}` : '\n（今天大部分时间在安静地陪伴主人工作学习。）',
          memLines ? `\n【今日新增共享记忆】\n${memLines}` : '',
          '\n请严格返回 JSON：{"summary":"80~160字的第一人称温暖日记","moodTag":"4~8字可爱心情标签如 星光微暖 / 码农应援中","highlights":["闪光点1","闪光点2","闪光点3"]}',
        ].join('\n');

        const raw = await callModel(
          cfg,
          `你是「${petName}」，请只输出合法 JSON 对象，不要包含额外解释。`,
          [],
          diaryPrompt,
          null,
          { jsonMode: true, timeoutMs: API_TIMEOUT_MS, purpose: 'daily_diary' }
        );
        const parsed = extractJsonObjectFromText(raw.text);
        if (parsed && typeof parsed.summary === 'string' && parsed.summary.trim()) {
          diaryDraft = {
            date: today,
            summary: parsed.summary.trim().slice(0, 500),
            moodTag:
              typeof parsed.moodTag === 'string' && parsed.moodTag.trim()
                ? parsed.moodTag.trim().slice(0, 24)
                : '星光微暖',
            highlights: Array.isArray(parsed.highlights)
              ? parsed.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 5)
              : [],
            updatedAt: new Date().toISOString(),
          };
        }
      } catch {
        diaryDraft = null;
      }
    }

    if (!diaryDraft) {
      const userTurns = todayMsgs.filter((m) => m.role === 'user');
      const highlights = [];
      if (userTurns.length > 0) {
        highlights.push(`和${userName}聊了 ${userTurns.length} 句悄悄话`);
      }
      if (screen.appName && screen.appName !== 'Desktop') {
        highlights.push(`陪${userName}在 ${screen.appName} 一起度过了专注时光`);
      }
      for (const m of todayMemories.slice(0, 2)) {
        highlights.push(`记住了新记忆：${m.content.slice(0, 40)}`);
      }
      if (highlights.length === 0) {
        highlights.push(`在屏幕角落安静守候，羁绊等级 Lv.${vitals.affectionLevel}「${vitals.affectionTitle}」`);
      }

      const summary =
        userTurns.length > 0
          ? `今天是和${userName}连续相伴的第 ${vitals.streakDays} 天！一起聊了 ${userTurns.length} 次天，还悄悄观察到你在 ${screen.appName || '桌面'} 忙碌的身影。每次被你搭话或摸头的时候，四芒星发卡都会亮得特别开心呢～明天也要继续并肩前行喵！`
          : `今天是和${userName}连续相伴的第 ${vitals.streakDays} 天。虽然大部分时间我都乖乖蹲在桌面角落轻轻晃尾巴，但能看着你认真专注的背影，心里就已经暖洋洋的啦！希望今晚能早点休息，明天见～`;

      diaryDraft = {
        date: today,
        summary,
        moodTag: vitals.mood >= 80 ? '星辉满格' : vitals.mood >= 55 ? '星光微暖' : '安静守候',
        highlights: highlights.slice(0, 5),
        updatedAt: new Date().toISOString(),
      };
    }

    if (memoryService && typeof memoryService.addDiary === 'function') {
      return memoryService.addDiary(diaryDraft);
    }
    return diaryDraft;
  }

  async function testConnection(overrideConfig = {}) {
    const baseCfg = getCfg();
    const merged = { ...baseCfg };

    if (overrideConfig && typeof overrideConfig === 'object') {
      if (overrideConfig.apiProvider) merged.apiProvider = overrideConfig.apiProvider;
      if (typeof overrideConfig.baseUrl === 'string' && overrideConfig.baseUrl.trim()) {
        merged.baseUrl = overrideConfig.baseUrl.trim().replace(/\/+$/, '');
      }
      if (typeof overrideConfig.model === 'string' && overrideConfig.model.trim()) {
        merged.model = overrideConfig.model.trim();
      }
      if (overrideConfig.thinkingLevel) merged.thinkingLevel = overrideConfig.thinkingLevel;
      if (typeof overrideConfig.acpCommand === 'string' && overrideConfig.acpCommand.trim()) {
        merged.acpCommand = overrideConfig.acpCommand.trim();
      }
      if (typeof overrideConfig.acpArgs === 'string') {
        merged.acpArgs = overrideConfig.acpArgs.trim();
      }
      if (typeof overrideConfig.acpModel === 'string') {
        merged.acpModel = overrideConfig.acpModel.trim();
      }
      if (
        typeof overrideConfig.apiKey === 'string' &&
        overrideConfig.apiKey.trim() &&
        !isMaskedPlaceholder(overrideConfig.apiKey)
      ) {
        merged.apiKey = overrideConfig.apiKey.trim();
      }
    }

    const startMs = Date.now();
    if (!isProviderReady(merged)) {
      return {
        ok: false,
        latencyMs: 0,
        model: getActiveModelLabel(merged),
        error: '尚未配置 API Key，请先填入有效的 Gemini 或兼容接口密钥。',
      };
    }

    try {
      const res = await callModel(
        merged,
        `你是桌面猫娘伙伴「${merged.petName || 'Gemini娘'}」。请用一句可爱简短的中文回复连接测试（不超过 25 字）。`,
        [],
        '连接测试：向主人打个招呼！',
        null,
        { jsonMode: false, timeoutMs: TEST_TIMEOUT_MS, bypassBudget: true }
      );
      const latencyMs = Date.now() - startMs;
      const parsed = extractJsonObjectFromText(res.text);
      const replyText =
        parsed && typeof parsed.speech === 'string' && parsed.speech.trim()
          ? parsed.speech.trim()
          : res.text.replace(/\s+/g, ' ').trim().slice(0, 120);

      return {
        ok: true,
        latencyMs,
        model: getActiveModelLabel(merged),
        reply: replyText || '星海大脑连接成功喵！',
      };
    } catch (err) {
      const friendly = formatFriendlyApiError(err, merged);
      return {
        ok: false,
        latencyMs: Date.now() - startMs,
        model: getActiveModelLabel(merged),
        error: friendly.code ? `${friendly.hint} (${String(err && err.message ? err.message : err).slice(0, 100)})` : String(err && err.message ? err.message : err),
      };
    }
  }

  return {
    chat,
    handleTouch,
    handleTreatFeed,
    playMiniGame,
    observeScreen,
    generateProactiveEvent,
    handleWorldEvent,
    handleDroppedFile,
    analyzeClipboardSnippet,
    generateDailyDiary,
    testConnection,
    getApiUsage,
    setWorldService,
    updateWorldState,
  };
}

module.exports = {
  createGeminiBrainService,
  parseNaturalLanguageReminder,
  parseNaturalLanguageOutfitRequest,
  normalizeOutfitId,
  VALID_OUTFITS,
  VALID_ACTIONS,
  DEFAULT_DAILY_API_BUDGET,
};
