# ✨ Gemini娘 · Live2D AI Desktop Pet

> **把你的真实 Windows 桌面当家**——纯透明悬浮、零假房间背景、47 部件自研零 SDK WebGL2 Live2D、多套换装与姿态（含袜子/赤脚变体）、双通道 Fish Audio 语音（312 条本地预烘焙 MP3 + 实时 LLM 合成）、Gemini 4 Hydrogen 大脑与跨工具共享记忆的二次元桌面伙伴。

---

## 🚀 快速启动与打包

- **Windows 一键启动（源码模式）**：双击项目根目录的 [`启动Gemini桌宠.bat`](./启动Gemini桌宠.bat)
- **命令行启动 / 开发**：
  ```bash
  npm install
  npm run build
  npm run pet       # Electron 生产模式启动
  npm run dev       # 浏览器预览调试
  ```
- **打包独立无黑窗 Windows EXE**（自动生成 `release/Gemini娘桌宠/Gemini娘桌宠.exe` 与 `Gemini娘桌宠.lnk` 快捷方式）：
  ```bash
  npm run package:exe
  ```
  - 打包产物为 `WINDOWS_GUI` 子系统，无控制台黑框，支持 `--background` 静默托盘常驻。
  - 可选参数：`node scripts/package-exe.mjs --sync-secrets`（仅在本地打包时同步你的 `data/config.json` 与 `data/secrets.local.json` 至便携包目录；`release/`、`data/`、`memory/` 与 `*.lnk` 均已被 `.gitignore` 排除）。

> 首次使用请复制 [`config/config.example.json`](./config/config.example.json) 为 `data/config.json` 并按需修改；也可以直接在「控制台 → 模型与设置」中填写接口地址与密钥，程序会自动将敏感密钥隔离保存在本地 `data/secrets.local.json`（不会被提交）。

---

## ⌨️ 全局快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl + Shift + G` | 打开 / 切换「对话与控制台」窗口 |
| `Ctrl + Shift + V` | 立刻让 Gemini娘 帮我看一眼当前屏幕 |
| `Ctrl + Shift + P` | 一键开关「遮眼隐私模式」（暂停截屏与剪贴板感知） |
| `Ctrl + Shift + L` | 锁定 / 解锁鼠标穿透（锁定时按住 `Ctrl` 悬停可临时交互） |
| `Ctrl + Shift + C` | ✨ **召唤到鼠标旁（Come Here!）**（如被系统占用自动回退 `Alt + Shift + C`） |

---

## 🔊 双通道语音（Fish Audio + 312 条本地预烘焙 MP3）

- **内置台词本地秒播（0 延迟、0 流量）**：[`public/audio/builtin-voices/`](./public/audio/builtin-voices/) 已内置 **312 条**常见互动台词（触摸、换装、脱鞋/脱袜、动作、小游戏、窗口生态等）的本地 MP3 与 `manifest.json`。
- **LLM 回复实时合成**：仅当大模型真正动态生成对话/看屏/文件分析回复时，才按配置调用 Fish Audio（或 GPT-SoVITS / Genie-TTS / OpenAI 兼容 TTS / Edge TTS / Web Speech）实时合成朗读。
- **三处独立音量与通道开关**：主音量、内置本地语音开关与音量、实时 LLM 语音开关与音量，在以下三处同步可调：
  1. 控制台 Tab 4「Fish Audio 语音与独立音量控制」卡片（支持双通道试听）
  2. 桌宠底部悬浮停靠栏的小喇叭弹窗
  3. 右下角系统托盘 / 右键菜单「🔊 语音控制」子菜单
- **重新烘焙内置语音**：配置好 `data/secrets.local.json` 中的 `ttsApiKey` 与 `data/config.json` 中的 `ttsReferenceId`（或通过环境变量 `FISH_AUDIO_API_KEY`、`FISH_AUDIO_REFERENCE_ID` 传入）后运行：
  ```bash
  npm run bake:voices
  ```

---

## 🎨 高精 Live2D、换装与互动

- **零 SDK WebGL2 47 部件精拆引擎**：支持 `2.0x` HiDPI 超采样、`8x` 各向异性过滤与预乘 Alpha，内置发丝、猫耳、3 级耦合猫尾、裙摆飘带、领口铃铛与晶翼物理动力学。
- **多套主题换装与姿态**：`public/characters/ai-gemini/outfits/` 含 **19 项**换装条目（含卫衣、睡衣、水手服、女仆装、冬装斗篷及袜子/赤脚变体），`poses/` 含 **73 项**动作姿态条目，支持昼夜与场景自动换装及 **20 套**全身动作编舞。
- **9 款自由搭配配饰**：星光全息眼镜、双子星芒小皇冠、双子星轨光环、双子星辰魔法杖、星轨监听耳机、双子星辉脸颊贴纸、双子星光小羽翼、星辉猫猫小铃铛、华丽垂星飘带。
- **触碰与彩蛋**：点击星芒发卡发动魔法施法、戳猫尾巴炸毛、连戳脸颊/身体生闷气、双击身体跳星光偶像舞、快速晃动拖拽晕乎乎、鼠标在附近快速挥动触发追逐互动。

---

## 🏠 屏幕家园生态引擎（Screen-World-As-Home）

- **任务栏自由漫步 & 窗口随行停靠**：在任务栏散步或坐到活跃窗口顶部边缘，随窗移动；窗口最小化/关闭时重力跌落至下层窗口或任务栏。
- **跨多显示器物理重力 & 屏幕边缘探头偷看**。
- **文件 & 图片直接拖投**：支持 PNG/JPG/WebP/GIF（≤ 4MB）与代码/Markdown/JSON/日志（≤ 12KB），本地自动拦截 `.env`、私钥与凭据文件。
- **隐私剪贴板报错小助手**：纯本地过滤 API Key、JWT、密码、银行卡与私钥，绝不自动上传；检测到报错/代码片段时仅在气泡询问是否分析。
- **音乐节拍共振**：识别网易云音乐、QQ 音乐、Spotify、Apple Music、Foobar2000、PotPlayer、B 站音乐/MV，自动戴耳机随节拍互动。
- **系统状态与心流共情**：感知电源插拔、低电量、CPU/内存高负载、昼夜节律与全屏游戏/视频自动避让，零键盘记录。
- **番茄专注计时、4 种零食投喂、Lv.1–Lv.10 羁绊升级与自然语言提醒**（本地持久化于 `data/reminders.json`）。

---

## 🧠 配置、模型与隐私说明

- **模型配置**：支持 **Gemini Native** 与 **OpenAI 兼容接口**，默认模型 `gemini-4-hydrogen`（推荐 `thinkingLevel: low`）。非敏感偏好保存在本地 `data/config.json`，API 密钥保存在本地 `data/secrets.local.json`。
- **共享记忆**：自动维护本地 `memory/shared_memory.md`（及对话记录、日记等，全部已在 `.gitignore` 忽略）；也可在设置中绑定外部 `Master_Memory.md` 或配置 Google Apps Script Webhook（可通过环境变量 `GOOGLE_MEMORY_DOC_ID` / `GOOGLE_MEMORY_FOLDER_ID` 或自行修改模板中的占位符 `YOUR_GOOGLE_DOC_ID`）。
- **仓库隐私承诺**：本仓库不含任何个人 API Key、自定义中转域名、声线 ID、Google Doc ID、聊天记录、日记、本地路径或打包产物；首次拉取后填入你自己的配置即可使用。

---

## 📄 开源协议与致谢

- 代码部分遵循 [`AGPL-3.0-only`](./LICENSE) 开源协议。
- **角色原画立绘致谢**：`public/characters/ai-gemini/**` 美术资产单独适用 [`public/characters/ai-gemini/LICENSE.md`](./public/characters/ai-gemini/LICENSE.md)，原画作者 **ZipZipPipe**（Pixiv Artwork `#148186519`），仅限署名的个人、非商业使用。
- **零 SDK WebGL2 Live2D 架构致谢**：**Misakago** 及开源 Live2D / Electron 桌面伙伴社区。
