import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Activity,
  Archive,
  ArrowUpRight,
  Bot,
  Bluetooth,
  Check,
  ChevronRight,
  CircleHelp,
  Cpu,
  FileArchive,
  FileSearch,
  Gamepad2,
  Gauge,
  HardDrive,
  History,
  Home,
  LayoutGrid,
  Leaf,
  Menu,
  MessageCircle,
  Mic,
  Monitor,
  Music2,
  PackageOpen,
  Palette,
  PersonStanding,
  Power,
  Radio,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  SunMedium,
  Volume2,
  WandSparkles,
  Wifi,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { CharacterStage } from './components/CharacterStage';
import {
  CHARACTER_STATE_META,
  CHARACTER_STATE_ORDER,
  readStoredAppearance,
  storeAppearance,
  type CharacterModelInfo,
  type CharacterState,
  type OrionAppearance,
} from './orionCharacter';

type PageKey =
  | 'Dashboard'
  | 'AI Conversations'
  | 'Computer Control'
  | 'File Manager'
  | 'Bluetooth Devices'
  | 'Music Control'
  | 'System Monitor'
  | 'Voice & Language Settings'
  | 'Local AI Model Manager'
  | 'Security & Permissions'
  | 'Activity History'
  | 'General Settings'
  | 'Appearance Settings'
  | 'Gaming Mode'
  | 'Background Settings';

type Message = {
  from: 'user' | 'orion';
  text: string;
  time: string;
};

type AssistantPhase = 'idle' | 'thinking' | 'speaking';

type NavItem = {
  label: PageKey;
  icon: LucideIcon;
};

const ORION_REPLY = 'I’m on it. I’ll keep this action within your approved permissions.';
const THINKING_MS = 900;

const navItems: NavItem[] = [
  { label: 'Dashboard', icon: Home },
  { label: 'AI Conversations', icon: MessageCircle },
  { label: 'Computer Control', icon: Monitor },
  { label: 'File Manager', icon: Archive },
  { label: 'Bluetooth Devices', icon: Bluetooth },
  { label: 'Music Control', icon: Music2 },
  { label: 'System Monitor', icon: Activity },
  { label: 'Voice & Language Settings', icon: Mic },
  { label: 'Local AI Model Manager', icon: PackageOpen },
  { label: 'Security & Permissions', icon: ShieldCheck },
  { label: 'Activity History', icon: History },
  { label: 'General Settings', icon: Settings },
  { label: 'Appearance Settings', icon: Palette },
  { label: 'Gaming Mode', icon: Gamepad2 },
  { label: 'Background Settings', icon: SlidersHorizontal },
];

const quickActions = [
  { label: 'Open App', icon: LayoutGrid, tone: 'cyan' },
  { label: 'Manage Files', icon: Archive, tone: 'blue' },
  { label: 'Connect Bluetooth', icon: Bluetooth, tone: 'cyan' },
  { label: 'Play Music', icon: Music2, tone: 'magenta' },
  { label: 'Extract ZIP', icon: FileArchive, tone: 'amber' },
  { label: 'Find a File', icon: FileSearch, tone: 'green' },
];

function App() {
  const [activePage, setActivePage] = useState<PageKey>('Dashboard');
  const [appearance, setAppearance] = useState<OrionAppearance>(readStoredAppearance);
  const [assistantPhase, setAssistantPhase] = useState<AssistantPhase>('idle');
  const [modelInfo, setModelInfo] = useState<CharacterModelInfo | null>(null);
  const [isGamingMode, setIsGamingMode] = useState<boolean>(true);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [message, setMessage] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([
    { from: 'user', text: 'Play Valorant', time: '08:45 PM' },
    {
      from: 'orion',
      text: 'Sure! Launching Valorant for you.\nI will keep running in the background.',
      time: '08:45 PM',
    },
  ]);
  const phaseTimers = useRef<{ thinking: number | null; speaking: number | null }>({
    thinking: null,
    speaking: null,
  });

  const activeLabel = useMemo(() => {
    if (activePage === 'Dashboard') return 'Mission control';
    return activePage;
  }, [activePage]);

  // The only real character state sources in this interface are the voice toggle and the
  // reply lifecycle of the command input. Nothing else is invented.
  const characterState: CharacterState = isListening ? 'listening' : assistantPhase;

  const clearPhaseTimers = useCallback((): void => {
    if (phaseTimers.current.thinking !== null) window.clearTimeout(phaseTimers.current.thinking);
    if (phaseTimers.current.speaking !== null) window.clearTimeout(phaseTimers.current.speaking);
    phaseTimers.current = { thinking: null, speaking: null };
  }, []);

  useEffect(() => clearPhaseTimers, [clearPhaseTimers]);

  const handleModelInfo = useCallback((info: CharacterModelInfo): void => {
    setModelInfo((current) => (current?.key === info.key ? current : info));
  }, []);

  const changeAppearance = useCallback((next: OrionAppearance): void => {
    setAppearance(next);
    storeAppearance(next);
  }, []);

  const stopResponse = useCallback((): void => {
    clearPhaseTimers();
    setAssistantPhase('idle');
  }, [clearPhaseTimers]);

  const sendMessage = (): void => {
    const trimmedMessage = message.trim();
    if (!trimmedMessage) return;

    setMessages((currentMessages: Message[]) => [
      ...currentMessages,
      { from: 'user', text: trimmedMessage, time: 'Now' },
      { from: 'orion', text: ORION_REPLY, time: 'Now' },
    ]);
    setMessage('');

    // Interface turn state: the reply is "thinking" while it is prepared, then "speaking"
    // while it is presented, and returns to idle. "Stop response" cancels it immediately.
    clearPhaseTimers();
    setAssistantPhase('thinking');
    phaseTimers.current.thinking = window.setTimeout(() => {
      phaseTimers.current.thinking = null;
      setAssistantPhase('speaking');
      const speakingMs = Math.min(6000, Math.max(2200, ORION_REPLY.length * 42));
      phaseTimers.current.speaking = window.setTimeout(() => {
        phaseTimers.current.speaking = null;
        setAssistantPhase('idle');
      }, speakingMs);
    }, THINKING_MS);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') sendMessage();
  };

  const handleNavClick = (label: PageKey): void => {
    setActivePage(label);
    setIsSidebarOpen(false);
  };

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <aside className={`sidebar ${isSidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-symbol"><OrbitLogo /></div>
          <div>
            <div className="brand-name">ORION</div>
            <div className="brand-subtitle">Your Personal AI Assistant</div>
          </div>
        </div>

        <nav className="main-nav" aria-label="Primary navigation">
          {navItems.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`nav-item ${activePage === label ? 'nav-item-active' : ''}`}
              onClick={() => handleNavClick(label)}
            >
              <Icon size={18} strokeWidth={activePage === label ? 2.4 : 1.8} />
              <span>{label}</span>
              {label === 'Gaming Mode' && <span className="nav-live-dot" />}
            </button>
          ))}
        </nav>

        <div className="privacy-card">
          <div className="privacy-icon"><ShieldCheck size={21} /></div>
          <div>
            <strong>Running in Private Mode</strong>
            <span>100% Local · No Cloud</span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu-button" onClick={() => setIsSidebarOpen((open) => !open)} aria-label="Toggle menu">
            {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="device-pill">
            <div className="windows-mark"><span /><span /><span /><span /></div>
            <div>
              <strong>Windows 11</strong>
              <small>Acer Aspire 3 A324-53</small>
            </div>
          </div>
          <div className="topbar-center">
            <span className="topbar-orion">ORION</span>
            <span className="topbar-tagline">Think <i /> Speak <i /> Act</span>
          </div>
          <div className="topbar-actions">
            <button className={`mode-pill ${isGamingMode ? 'mode-pill-active' : ''}`} onClick={() => setIsGamingMode((mode) => !mode)}>
              <Leaf size={22} />
              <span><strong>{isGamingMode ? 'Lightweight Mode' : 'Full Assistant Mode'}</strong><small>{isGamingMode ? 'Optimized for Gaming' : 'Ready for action'}</small></span>
            </button>
            <div className="window-actions">
              <button aria-label="Minimize"><span className="minimize-icon" /></button>
              <button aria-label="Maximize"><span className="maximize-icon" /></button>
              <button aria-label="Close"><X size={19} /></button>
            </div>
          </div>
        </header>

        <div className="page-heading">
          <div>
            <span className="eyebrow"><span className="eyebrow-pulse" /> {activeLabel}</span>
            <h1>{activePage === 'Dashboard' ? <>Hello, <span>Pranav</span>.</> : activePage}</h1>
            <p>{activePage === 'Dashboard' ? <>I am <strong>ORION</strong>.<br />How can I help you today?</> : 'Your local-first command center is ready.'}</p>
          </div>
          <div className="heading-actions">
            <button className="icon-button" aria-label="Help"><CircleHelp size={18} /></button>
            <button className="avatar-button" aria-label="Profile">P</button>
          </div>
        </div>

        {activePage === 'Dashboard' ? (
          <DashboardContent
            isGamingMode={isGamingMode}
            setIsGamingMode={setIsGamingMode}
            isListening={isListening}
            setIsListening={setIsListening}
            message={message}
            setMessage={setMessage}
            messages={messages}
            sendMessage={sendMessage}
            handleKeyDown={handleKeyDown}
            appearance={appearance}
            characterState={characterState}
            onOpenAppearance={() => handleNavClick('Appearance Settings')}
            onUseOrb={() => changeAppearance('orb')}
            onModelInfo={handleModelInfo}
            onStopResponse={stopResponse}
          />
        ) : activePage === 'Appearance Settings' ? (
          <AppearanceSettings
            appearance={appearance}
            onChangeAppearance={changeAppearance}
            isGamingMode={isGamingMode}
            characterState={characterState}
            modelInfo={modelInfo}
            onModelInfo={handleModelInfo}
          />
        ) : (
          <SubPage page={activePage} isGamingMode={isGamingMode} setIsGamingMode={setIsGamingMode} />
        )}
      </main>
    </div>
  );
}

type DashboardContentProps = {
  isGamingMode: boolean;
  setIsGamingMode: (value: boolean) => void;
  isListening: boolean;
  setIsListening: (value: boolean) => void;
  message: string;
  setMessage: (value: string) => void;
  messages: Message[];
  sendMessage: () => void;
  handleKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  appearance: OrionAppearance;
  characterState: CharacterState;
  onOpenAppearance: () => void;
  onUseOrb: () => void;
  onModelInfo: (info: CharacterModelInfo) => void;
  onStopResponse: () => void;
};

function DashboardContent({
  isGamingMode,
  setIsGamingMode,
  isListening,
  setIsListening,
  message,
  setMessage,
  messages,
  sendMessage,
  handleKeyDown,
  appearance,
  characterState,
  onOpenAppearance,
  onUseOrb,
  onModelInfo,
  onStopResponse,
}: DashboardContentProps) {
  const stateMeta = CHARACTER_STATE_META[characterState];
  const statusTitle =
    characterState === 'idle' ? (isGamingMode ? 'Idle & Optimized' : 'Ready to assist') : stateMeta.label;
  const statusCaption =
    characterState === 'idle'
      ? isGamingMode
        ? 'Waiting quietly for your command...'
        : 'All local systems are online'
      : stateMeta.caption;

  return (
    <div className="dashboard-grid">
      <section className="dashboard-primary">
        <div className={`hero-panel ${appearance === 'character' ? 'hero-panel-character' : ''}`}>
          <div className="hero-copy">
            <div className={`status-card status-card-${characterState}`}>
              <span className="status-light" />
              <div><strong>{statusTitle}</strong><small>{statusCaption}</small></div>
            </div>
          </div>
          {appearance === 'character' ? (
            <CharacterStage state={characterState} isGamingMode={isGamingMode} onUseOrb={onUseOrb} onModelInfo={onModelInfo} />
          ) : (
            <OrbStage />
          )}
          <button type="button" className="hero-appearance-link" onClick={onOpenAppearance}>
            <Palette size={12} /> Appearance
          </button>
          <div className="hero-meta"><span>LOCAL CORE 01</span><span className="meta-line" /><span>SECURE LINK</span></div>
        </div>

        <section className="conversation-panel panel-glow">
          <div className="panel-header">
            <div className="panel-title"><div className="title-icon blue"><Bot size={19} /></div><div><h2>Command interface</h2><span>Private conversation channel</span></div></div>
            <span className="connected-label"><span /> Connected</span>
          </div>
          <div className="message-list">
            {messages.slice(-4).map((item: Message, index: number) => (
              <div className={`message-row ${item.from === 'user' ? 'message-user' : 'message-orion'}`} key={`${item.time}-${index}`}>
                <div className={`message-avatar ${item.from === 'orion' ? 'orion-avatar' : ''}`}>{item.from === 'orion' ? <OrbitLogo /> : 'P'}</div>
                <div className="message-bubble"><div>{item.text.split('\n').map((line: string, lineIndex: number) => <span key={lineIndex}>{line}{lineIndex === 0 && item.text.includes('\n') ? <br /> : null}</span>)}</div><time>{item.time}</time></div>
              </div>
            ))}
          </div>
          <div className="command-row">
            <div className="command-input-wrap"><WandSparkles size={17} /><input value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={handleKeyDown} placeholder="Type a message or speak..." aria-label="Command message" /></div>
            <button className="send-button" onClick={sendMessage}>Send <Send size={16} /></button>
          </div>
          <div className="voice-controls">
            <button className={`voice-button ${isListening ? 'voice-button-active' : ''}`} onClick={() => setIsListening(!isListening)} aria-label={isListening ? 'Stop listening' : 'Start listening'}>{isListening ? <Square size={17} fill="currentColor" /> : <Mic size={20} />}</button>
            <button className="round-control" aria-label="Toggle speech"><Volume2 size={18} /></button>
            <button className="round-control" aria-label="Stop response" onClick={onStopResponse}><Square size={15} fill="currentColor" /></button>
            <div className={`waveform ${isListening ? 'waveform-active' : ''}`}><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div>
            <span className="voice-caption">{isListening ? 'Listening for your command' : 'Voice ready'}</span>
          </div>
        </section>

        <section className={`gaming-banner ${isGamingMode ? 'gaming-banner-active' : ''}`}>
          <div className="gaming-icon"><Gamepad2 size={24} /></div>
          <div className="gaming-copy"><div><h2>Gaming Mode</h2><span className="auto-badge"><span /> Auto Detect <Radio size={11} /></span></div><p>{isGamingMode ? 'ORION is keeping your frame-time steady in the background.' : 'Enable lightweight mode to automatically pause nonessential AI work.'}</p></div>
          <button className={`toggle ${isGamingMode ? 'toggle-on' : ''}`} onClick={() => setIsGamingMode(!isGamingMode)} aria-label="Toggle gaming mode"><span /></button>
          <div className="gaming-checks"><span><Check size={13} /> Pause AI & Voice</span><span><Check size={13} /> Minimal Background</span><span><Check size={13} /> No FPS Impact</span></div>
          <div className="game-brand"><span className="valorant-mark">V</span><strong>VALORANT</strong></div>
        </section>
      </section>

      <aside className="dashboard-side">
        <SystemStatus />
        <QuickActions />
        <ActivityCard />
      </aside>
    </div>
  );
}

function OrbStage({ className = '' }: { className?: string }) {
  return (
    <div className={`orb-stage ${className}`.trim()} aria-label="ORION active core">
      <div className="orb-ring ring-back" />
      <div className="orb-ring ring-middle" />
      <div className="orb-ring ring-front" />
      <div className="orb-core"><OrbitLogo /></div>
      <span className="orbit-node node-one" /><span className="orbit-node node-two" /><span className="orbit-node node-three" />
    </div>
  );
}

function AppearanceSettings({
  appearance,
  onChangeAppearance,
  isGamingMode,
  characterState,
  modelInfo,
  onModelInfo,
}: {
  appearance: OrionAppearance;
  onChangeAppearance: (next: OrionAppearance) => void;
  isGamingMode: boolean;
  characterState: CharacterState;
  modelInfo: CharacterModelInfo | null;
  onModelInfo: (info: CharacterModelInfo) => void;
}) {
  return (
    <div className="appearance-wrap">
      <section className="appearance-preview panel-glow">
        <div className="appearance-preview-header">
          <div>
            <span className="eyebrow">LIVE PREVIEW</span>
            <h3>{appearance === 'character' ? 'ORION Character' : 'ORION Orb'}</h3>
          </div>
          <span className="module-status"><i /> {appearance === 'character' ? 'ORION_Character.glb' : 'Original core'}</span>
        </div>
        <div className={`appearance-stage ${appearance === 'character' ? 'appearance-stage-character' : 'appearance-stage-orb'}`}>
          {appearance === 'character' ? (
            <CharacterStage
              state={characterState}
              isGamingMode={isGamingMode}
              onUseOrb={() => onChangeAppearance('orb')}
              onModelInfo={onModelInfo}
            />
          ) : (
            <OrbStage />
          )}
        </div>
        <p className="appearance-preview-caption">
          {appearance === 'character'
            ? 'Full-body humanoid rendered locally with Three.js using the real ORION_Character.glb model, skeleton, materials and clips.'
            : 'The original glowing ORION core with orbiting rings, kept as the lightweight alternative.'}
        </p>
      </section>

      <div className="appearance-side">
        <section className="appearance-options panel-glow">
          <div className="panel-header">
            <div className="panel-title">
              <div className="title-icon cyan"><Palette size={18} /></div>
              <div><h2>Appearance</h2><span>Choose how ORION appears on the dashboard</span></div>
            </div>
          </div>
          <div className="appearance-grid">
            <button
              type="button"
              className={`appearance-card ${appearance === 'character' ? 'appearance-card-active' : ''}`}
              onClick={() => onChangeAppearance('character')}
              aria-pressed={appearance === 'character'}
            >
              <span className="appearance-art appearance-art-character"><PersonStanding size={30} /></span>
              <span className="appearance-card-copy">
                <strong>3D Character</strong>
                <small>Full-body ORION humanoid loaded from ORION_Character.glb.</small>
              </span>
              <span className="appearance-badge">{appearance === 'character' ? 'Active' : 'Select'}</span>
            </button>
            <button
              type="button"
              className={`appearance-card ${appearance === 'orb' ? 'appearance-card-active' : ''}`}
              onClick={() => onChangeAppearance('orb')}
              aria-pressed={appearance === 'orb'}
            >
              <span className="appearance-art appearance-art-orb"><span className="orb-core orb-core-mini"><OrbitLogo /></span></span>
              <span className="appearance-card-copy">
                <strong>ORION Orb</strong>
                <small>The original glowing ORION core with orbital rings.</small>
              </span>
              <span className="appearance-badge">{appearance === 'orb' ? 'Active' : 'Select'}</span>
            </button>
          </div>
        </section>

        <section className="appearance-info panel-glow">
          <div className="panel-header">
            <div className="panel-title">
              <div className="title-icon blue"><Sparkles size={18} /></div>
              <div><h2>Character animation</h2><span>Only clips present in the GLB are played</span></div>
            </div>
            <span className={`appearance-playback ${appearance === 'orb' || !isGamingMode ? 'is-live' : ''}`}>
              <span /> {appearance === 'orb' ? 'Orb active' : isGamingMode ? 'Paused in Lightweight Mode' : 'Live'}
            </span>
          </div>
          <div className="clip-map">
            {CHARACTER_STATE_ORDER.map((key) => (
              <div className="clip-row" key={key}>
                <span>{CHARACTER_STATE_META[key].label}</span>
                <i />
                <code>{modelInfo ? (modelInfo.resolved[key] ?? '—') : '…'}</code>
              </div>
            ))}
          </div>
          <p className="appearance-hint">
            Clips detected: <strong>{modelInfo ? modelInfo.clips.join(' · ') : 'reading model…'}</strong>.
            There are no dedicated Listening, Thinking or Speaking clips in this GLB, so those interface
            states reuse the real Idle clip instead of inventing new animation.
          </p>
        </section>
      </div>
    </div>
  );
}

function SystemStatus() {
  const statuses = [
    { label: 'CPU Usage', value: '12%', icon: Cpu, progress: 24, color: 'green' },
    { label: 'RAM Usage', value: '320 MB / 16 GB', icon: Gauge, progress: 18, color: 'green' },
    { label: 'Storage Free', value: '120 GB / 512 GB', icon: HardDrive, progress: 48, color: 'blue' },
    { label: 'Battery', value: '78%', icon: SunMedium, progress: 78, color: 'green' },
  ];

  return <section className="status-panel panel-glow"><div className="panel-header"><div className="panel-title"><div className="title-icon cyan"><Activity size={19} /></div><h2>System Status</h2></div><span className="good-badge"><span /> All Good</span></div><div className="status-meters">{statuses.map(({ label, value, icon: Icon, progress, color }) => <div className="meter-row" key={label}><Icon size={17} /><span className="meter-label">{label}</span><div className="meter"><span className={color} style={{ width: `${progress}%` }} /></div><strong>{value}</strong></div>)}</div><div className="status-list"><StatusLine icon={Bluetooth} label="Bluetooth" value="Connected" /><StatusLine icon={OrbitLogo} label="ORION Status" value="Active" /><StatusLine icon={Wifi} label="Windows" value="Connected" /></div></section>;
}

function StatusLine({ icon: Icon, label, value }: { icon: LucideIcon | (() => JSX.Element); label: string; value: string }) {
  return <div className="status-line"><Icon size={17} /><span>{label}</span><strong>{value}</strong><i /></div>;
}

function QuickActions() {
  return <section className="quick-panel panel-glow"><div className="panel-header"><div className="panel-title"><div className="title-icon amber"><Zap size={18} /></div><h2>Quick Actions</h2></div><button className="see-all">See All <ArrowUpRight size={14} /></button></div><div className="quick-grid">{quickActions.map(({ label, icon: Icon, tone }) => <button className="quick-action" key={label}><span className={`quick-icon ${tone}`}><Icon size={21} /></span><span>{label}</span></button>)}</div></section>;
}

function ActivityCard() {
  return <section className="activity-card panel-glow"><div className="activity-top"><div className="mini-orion"><OrbitLogo /></div><div><strong>ORION</strong><span><i /> Running in Background</span></div><button aria-label="More options"><ChevronRight size={17} /></button></div><div className="activity-actions"><button><Home size={14} /> Open Dashboard</button><button><Gamepad2 size={14} /> Gaming Mode <span className="active-dot" /></button><button><Power size={14} /> Exit ORION</button></div></section>;
}

type SubPageKey = Exclude<PageKey, 'Dashboard' | 'Appearance Settings'>;

function SubPage({ page, isGamingMode, setIsGamingMode }: { page: SubPageKey; isGamingMode: boolean; setIsGamingMode: (value: boolean) => void }) {
  const pageData: Record<SubPageKey, { icon: LucideIcon; description: string; stats: string[] }> = {
    'AI Conversations': { icon: MessageCircle, description: 'Your private conversations stay on this device.', stats: ['12 conversations', 'English · Hindi · Hinglish', 'Local memory enabled'] },
    'Computer Control': { icon: Monitor, description: 'Approved actions are checked before they reach Windows.', stats: ['8 approved actions', '0 pending approvals', 'Protected mode'] },
    'File Manager': { icon: Archive, description: 'Find, organize and manage files inside your approved folders.', stats: ['4 folders indexed', '120 GB available', 'No sensitive folders'] },
    'Bluetooth Devices': { icon: Bluetooth, description: 'Manage paired devices and your active audio connection.', stats: ['3 paired devices', '1 connected now', 'Ready to connect'] },
    'Music Control': { icon: Music2, description: 'Control playback without leaving your command center.', stats: ['Nothing playing', 'Default output: Speakers', 'Volume at 62%'] },
    'System Monitor': { icon: Activity, description: 'A lightweight view of the resources ORION is using right now.', stats: ['CPU 12%', 'RAM 320 MB', 'GPU idle'] },
    'Voice & Language Settings': { icon: Mic, description: 'Choose how ORION listens, speaks and responds.', stats: ['Voice: Nova', 'English + Hindi', 'Push to talk'] },
    'Local AI Model Manager': { icon: PackageOpen, description: 'Load local models only when you need them.', stats: ['1 model available', 'On-demand loading', 'Gaming unload enabled'] },
    'Security & Permissions': { icon: ShieldCheck, description: 'You stay in control of every action ORION can perform.', stats: ['Private mode on', '14 permissions reviewed', 'Emergency stop ready'] },
    'Activity History': { icon: History, description: 'Review a clear timeline of commands and approved actions.', stats: ['Today: 6 actions', 'No blocked actions', 'History stored locally'] },
    'General Settings': { icon: Settings, description: 'Personalize the way ORION looks and behaves.', stats: ['Dark interface', 'Startup: enabled', 'Notifications: quiet'] },
    'Gaming Mode': { icon: Gamepad2, description: 'Prioritize frame-time stability while you play.', stats: ['Valorant detected', 'AI paused while gaming', 'Resume on exit'] },
    'Background Settings': { icon: SlidersHorizontal, description: 'Keep ORION available in the tray without slowing you down.', stats: ['Tray icon: enabled', 'Idle target: 100–250 MB', 'Localhost only'] },
  };
  const data = pageData[page];
  const Icon = data.icon;

  return <div className="subpage-wrap"><section className="subpage-hero panel-glow"><div className="subpage-icon"><Icon size={28} /></div><div><span className="eyebrow">ORION MODULE</span><h2>{page}</h2><p>{data.description}</p></div><span className="module-status"><i /> Online</span></section><div className="subpage-grid">{data.stats.map((stat: string, index: number) => <div className="stat-card panel-glow" key={stat}><span className="stat-index">0{index + 1}</span><strong>{stat}</strong><span className="stat-line" /></div>)}</div><section className="module-workspace panel-glow"><div className="workspace-header"><div><span className="eyebrow">CONTROL SURFACE</span><h3>{page === 'Gaming Mode' ? 'Performance protection' : 'Ready when you are'}</h3></div><div className="workspace-controls"><button className="secondary-button"><Settings size={15} /> Configure</button><button className="primary-button" onClick={() => page === 'Gaming Mode' && setIsGamingMode(!isGamingMode)}>{page === 'Gaming Mode' ? (isGamingMode ? 'Gaming Mode On' : 'Enable Gaming Mode') : 'Open controls'} <ArrowUpRight size={15} /></button></div></div><div className="workspace-empty"><div className="workspace-glow"><Sparkles size={28} /></div><strong>{page === 'Gaming Mode' ? (isGamingMode ? 'ORION is protecting your game session' : 'Gaming protection is ready') : 'This workspace is prepared for the local backend'}</strong><p>{page === 'Gaming Mode' ? 'AI inference, voice capture and nonessential monitoring stay paused while a game is active.' : 'The visual control surface is ready for your approved local integrations.'}</p></div></section></div>;
}

function OrbitLogo() {
  return <div className="orbit-logo"><span className="orbit-logo-stroke">A</span><i /><i /></div>;
}

export default App;
