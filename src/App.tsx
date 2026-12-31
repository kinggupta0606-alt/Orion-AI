import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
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
  RotateCcw,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  SunMedium,
  Volume2,
  VolumeX,
  WandSparkles,
  Wifi,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { CharacterStage } from './components/CharacterStage';
import {
  CHARACTER_SOURCES,
  CHARACTER_STATE_META,
  CHARACTER_STATE_ORDER,
  MAIN_CHARACTER_ID,
  ORB_SELECTION,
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

type ToastState = { id: number; title: string; message: string };
type ModalKind = 'help' | 'profile' | 'exit' | null;
type ActionNote = { title: string; message: string };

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
  const [isGamingMode, setIsGamingMode] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [isShutdown, setIsShutdown] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [message, setMessage] = useState<string>('');
  const selectedCharacter = useMemo(
    () => CHARACTER_SOURCES.find((source) => source.id === appearance) ?? CHARACTER_SOURCES[0],
    [appearance],
  );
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
  const toastTimer = useRef<number | null>(null);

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

  const showToast = useCallback((title: string, message: string): void => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), title, message });
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const navigateTo = useCallback(
    (page: PageKey, note?: ActionNote): void => {
      setActivePage(page);
      setIsSidebarOpen(false);
      if (note) showToast(note.title, note.message);
    },
    [showToast],
  );

  const handleExit = (): void => {
    clearPhaseTimers();
    setAssistantPhase('idle');
    setIsListening(false);
    setModal(null);
    setIsShutdown(true);
  };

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

  if (isShutdown) {
    return (
      <div className="shutdown-screen">
        <div className="shutdown-orb"><OrbitLogo /></div>
        <h2>ORION has exited</h2>
        <p>All background processes stopped. Nothing is listening.</p>
        <button
          className="primary-button"
          onClick={() => {
            setIsShutdown(false);
            showToast('Welcome back', 'ORION is running locally again.');
          }}
        ><RotateCcw size={15} /> Restart ORION</button>
      </div>
    );
  }

  if (isMinimized) {
    return (
      <div className="minimized-screen">
        <div className="minimized-pill">
          <div className="mini-orion"><OrbitLogo /></div>
          <div className="minimized-copy">
            <strong>ORION minimized</strong>
            <span>Running quietly in the background</span>
          </div>
          <button
            className="primary-button"
            onClick={() => {
              setIsMinimized(false);
              showToast('Welcome back', 'ORION is back on screen.');
            }}
          ><ArrowUpRight size={15} /> Restore ORION</button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />
      <div className="ambient ambient-four" />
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
              onClick={() => navigateTo(label)}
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
              <button aria-label="Minimize" onClick={() => { setIsMinimized(true); showToast('ORION minimized', 'Still running in the background.'); }}><span className="minimize-icon" /></button>
              <button aria-label="Maximize" onClick={() => { setIsSidebarOpen((open) => !open); showToast('Window menu', 'Use the menu button to browse modules.'); }}><span className="maximize-icon" /></button>
              <button aria-label="Close" onClick={() => setModal('exit')}><X size={19} /></button>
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
            <button className="icon-button" aria-label="Help" onClick={() => setModal('help')}><CircleHelp size={18} /></button>
            <button className="avatar-button" aria-label="Profile" onClick={() => setModal('profile')}>P</button>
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
            characterSource={selectedCharacter}
            characterState={characterState}
            onOpenAppearance={() => navigateTo('Appearance Settings')}
            onUseOrb={() => changeAppearance('orb')}
            onModelInfo={handleModelInfo}
            onStopResponse={stopResponse}
            navigateTo={navigateTo}
            isMuted={isMuted}
            setIsMuted={setIsMuted}
            onExitRequest={() => setModal('exit')}
            showToast={showToast}
          />
        ) : activePage === 'Appearance Settings' ? (
          <AppearanceSettings
            appearance={appearance}
            characterSource={selectedCharacter}
            onChangeAppearance={changeAppearance}
            isGamingMode={isGamingMode}
            characterState={characterState}
            modelInfo={modelInfo}
            onModelInfo={handleModelInfo}
          />
        ) : (
          <SubPage
            page={activePage}
            isGamingMode={isGamingMode}
            setIsGamingMode={setIsGamingMode}
            showToast={showToast}
          />
        )}
      </main>

      {toast ? <Toast toast={toast} onClose={() => setToast(null)} /> : null}

      {modal === 'help' ? (
        <ModalShell
          title="Quick help"
          subtitle="How to drive ORION"
          onClose={() => setModal(null)}
        >
          <ul className="help-list">
            <li>Type a command in the command interface and press <strong>Send</strong>.</li>
            <li>Use the mic button to put ORION into <strong>Listening</strong> state.</li>
            <li><strong>Lightweight Mode</strong> pauses rendering while you play.</li>
            <li>Pick the 3D character or the orb in <strong>Appearance Settings</strong>.</li>
            <li>Every quick action jumps straight to its module.</li>
          </ul>
        </ModalShell>
      ) : null}

      {modal === 'profile' ? (
        <ModalShell
          title="Pranav"
          subtitle="Local account · Administrator"
          onClose={() => setModal(null)}
        >
          <div className="profile-row">
            <div className="avatar-button avatar-button-lg">P</div>
            <div className="profile-copy">
              <strong>Signed in locally</strong>
              <span>No cloud account · No telemetry · 100% private</span>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {modal === 'exit' ? (
        <ModalShell
          title="Exit ORION?"
          subtitle="This stops the assistant in the background."
          onClose={() => setModal(null)}
          footer={
            <>
              <button className="secondary-button" onClick={() => setModal(null)}>Stay</button>
              <button className="primary-button danger" onClick={handleExit}>Exit ORION</button>
            </>
          }
        >
          <p className="modal-text">
            Voice capture, command processing and monitoring will stop until you restart ORION.
          </p>
        </ModalShell>
      ) : null}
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
  characterSource: (typeof CHARACTER_SOURCES)[number];
  characterState: CharacterState;
  onOpenAppearance: () => void;
  onUseOrb: () => void;
  onModelInfo: (info: CharacterModelInfo) => void;
  onStopResponse: () => void;
  navigateTo: (page: PageKey, note?: ActionNote) => void;
  isMuted: boolean;
  setIsMuted: (value: boolean) => void;
  onExitRequest: () => void;
  showToast: (title: string, message: string) => void;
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
  characterSource,
  characterState,
  onOpenAppearance,
  onUseOrb,
  onModelInfo,
  onStopResponse,
  navigateTo,
  isMuted,
  setIsMuted,
  onExitRequest,
  showToast,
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
    <div className="dashboard-stack">
      <section className={`dashboard-character-section ${appearance === ORB_SELECTION ? 'dashboard-character-orb' : ''}`}>
        <div className="dashboard-character-copy">
          <span className="eyebrow"><span className="eyebrow-pulse" /> ORION CORE</span>
          <h2>Always here. Always ready.</h2>
          <p>Your private local assistant, standing by for your next command.</p>
        </div>
        <div className="dashboard-character-stage">
          {appearance !== ORB_SELECTION ? (
            <CharacterStage source={characterSource} state={characterState} isGamingMode={isGamingMode} onUseOrb={onUseOrb} onModelInfo={onModelInfo} />
          ) : (
            <OrbStage />
          )}
        </div>
        <div className="dashboard-character-status">
          <div className={`status-card status-card-${characterState}`}>
            <span className="status-light" />
            <div><strong>{statusTitle}</strong><small>{statusCaption}</small></div>
          </div>
          <button type="button" className="hero-appearance-link" onClick={onOpenAppearance}>
            <Palette size={12} /> Change appearance
          </button>
        </div>
        <div className="hero-meta"><span>LOCAL CORE 01</span><span className="meta-line" /><span>SECURE LINK</span></div>
      </section>

      <section className="dashboard-lower-section dashboard-system-section">
        <div className="dashboard-section-heading"><span className="eyebrow">01 · SYSTEM PULSE</span><h2>System status</h2><p>The essentials at a glance, running locally.</p></div>
        <SystemStatus />
      </section>

      <section className="dashboard-lower-section dashboard-command-section">
        <div className="dashboard-section-heading"><span className="eyebrow">02 · PRIVATE CHANNEL</span><h2>Command interface</h2><p>Send a text command or use voice controls without leaving the dashboard.</p></div>
        <section className="conversation-panel panel-glow">
          <div className="panel-header">
            <div className="panel-title"><div className="title-icon blue"><Bot size={19} /></div><div><h2>Private conversation channel</h2><span>Responses stay on this device</span></div></div>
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
            <button className={`round-control ${isMuted ? 'round-control-muted' : ''}`} aria-label={isMuted ? 'Unmute voice replies' : 'Mute voice replies'} onClick={() => { setIsMuted(!isMuted); showToast(isMuted ? 'Voice replies on' : 'Voice replies muted', isMuted ? 'ORION will speak responses again.' : 'ORION will stay silent but keep working.'); }}>
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button className="round-control" aria-label="Stop response" onClick={onStopResponse}><Square size={15} fill="currentColor" /></button>
            <div className={`waveform ${isListening ? 'waveform-active' : ''}`}><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div>
            <span className="voice-caption">{isListening ? 'Listening for your command' : 'Voice ready'}</span>
          </div>
        </section>
      </section>

      <section className="dashboard-lower-section dashboard-quick-section">
        <div className="dashboard-section-heading"><span className="eyebrow">03 · SHORTCUTS</span><h2>Quick actions</h2><p>Jump straight into the tools you use most.</p></div>
        <QuickActions navigateTo={navigateTo} />
      </section>

      <section className="dashboard-lower-section dashboard-background-section">
        <div className="dashboard-section-heading"><span className="eyebrow">04 · BACKGROUND STATUS</span><h2>ORION background status</h2><p>Keep the assistant available while you work or play.</p></div>
        <ActivityCard navigateTo={navigateTo} onExit={onExitRequest} onToast={showToast} />
        <section className={`gaming-banner ${isGamingMode ? 'gaming-banner-active' : ''}`}>
          <div className="gaming-icon"><Gamepad2 size={24} /></div>
          <div className="gaming-copy"><div><h2>Gaming Mode</h2><span className="auto-badge"><span /> Auto Detect <Radio size={11} /></span></div><p>{isGamingMode ? 'ORION is keeping your frame-time steady in the background.' : 'Enable lightweight mode to automatically pause nonessential AI work.'}</p></div>
          <button className={`toggle ${isGamingMode ? 'toggle-on' : ''}`} onClick={() => setIsGamingMode(!isGamingMode)} aria-label="Toggle gaming mode"><span /></button>
          <div className="gaming-checks"><span><Check size={13} /> Pause AI & Voice</span><span><Check size={13} /> Minimal Background</span><span><Check size={13} /> No FPS Impact</span></div>
          <div className="game-brand"><span className="valorant-mark">V</span><strong>VALORANT</strong></div>
        </section>
      </section>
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
  characterSource,
  onChangeAppearance,
  isGamingMode,
  characterState,
  modelInfo,
  onModelInfo,
}: {
  appearance: OrionAppearance;
  characterSource: (typeof CHARACTER_SOURCES)[number];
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
            <h3>{appearance !== ORB_SELECTION ? characterSource.name : 'ORION Orb'}</h3>
          </div>
          <span className="module-status"><i /> {appearance !== ORB_SELECTION ? characterSource.format.toUpperCase() : 'Original core'}</span>
        </div>
        <div className={`appearance-stage ${appearance !== ORB_SELECTION ? 'appearance-stage-character' : 'appearance-stage-orb'}`}>
          {appearance !== ORB_SELECTION ? (
            <CharacterStage
              source={characterSource}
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
          {appearance !== ORB_SELECTION
            ? `${characterSource.name} rendered locally with the supplied 3D model, skeleton, materials and clips.`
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
            {CHARACTER_SOURCES.map((source) => (
              <button
                type="button"
                key={source.id}
                className={`appearance-card ${appearance === source.id ? 'appearance-card-active' : ''}`}
                onClick={() => onChangeAppearance(source.id)}
                aria-pressed={appearance === source.id}
              >
                <span className="appearance-art appearance-art-character"><PersonStanding size={30} /></span>
                <span className="appearance-card-copy">
                  <strong>{source.name}</strong>
                  <small>{source.description ?? '3D character rendered locally.'}</small>
                </span>
                <span className="appearance-badge">{appearance === source.id ? 'Active' : 'Select'}</span>
              </button>
            ))}
            <button
              type="button"
              className={`appearance-card ${appearance === ORB_SELECTION ? 'appearance-card-active' : ''}`}
              onClick={() => onChangeAppearance(ORB_SELECTION)}
              aria-pressed={appearance === ORB_SELECTION}
            >
              <span className="appearance-art appearance-art-orb"><span className="orb-core orb-core-mini"><OrbitLogo /></span></span>
              <span className="appearance-card-copy">
                <strong>ORION Orb</strong>
                <small>The original glowing ORION core with orbital rings.</small>
              </span>
              <span className="appearance-badge">{appearance === ORB_SELECTION ? 'Active' : 'Select'}</span>
            </button>
          </div>
        </section>

        <section className="appearance-info panel-glow">
          <div className="panel-header">
            <div className="panel-title">
              <div className="title-icon blue"><Sparkles size={18} /></div>
              <div><h2>Character animation</h2><span>Only clips present in the GLB are played</span></div>
            </div>
            <span className={`appearance-playback ${appearance === ORB_SELECTION || !isGamingMode ? 'is-live' : ''}`}>
              <span /> {appearance === ORB_SELECTION ? 'Orb active' : isGamingMode ? 'Paused in Lightweight Mode' : 'Live'}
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

const QUICK_ACTION_TARGET: Record<string, { page: PageKey; note: ActionNote }> = {
  'Open App': { page: 'Computer Control', note: { title: 'Open App', message: 'Opening the approved apps module.' } },
  'Manage Files': { page: 'File Manager', note: { title: 'Manage Files', message: 'Jumping to your indexed folders.' } },
  'Connect Bluetooth': { page: 'Bluetooth Devices', note: { title: 'Connect Bluetooth', message: 'Pairing panel is ready.' } },
  'Play Music': { page: 'Music Control', note: { title: 'Play Music', message: 'Playback controls are ready.' } },
  'Extract ZIP': { page: 'File Manager', note: { title: 'Extract ZIP', message: 'Pick an archive inside your approved folders.' } },
  'Find a File': { page: 'File Manager', note: { title: 'Find a File', message: 'Search inside your indexed folders.' } },
};

function QuickActions({ navigateTo }: { navigateTo: (page: PageKey, note?: ActionNote) => void }) {
  return <section className="quick-panel panel-glow"><div className="panel-header"><div className="panel-title"><div className="title-icon amber"><Zap size={18} /></div><h2>Quick Actions</h2></div><button className="see-all" onClick={() => navigateTo('Activity History', { title: 'Activity History', message: 'Every quick action is logged here.' })}>See All <ArrowUpRight size={14} /></button></div><div className="quick-grid">{quickActions.map(({ label, icon: Icon, tone }) => <button className="quick-action" key={label} onClick={() => { const target = QUICK_ACTION_TARGET[label]; if (target) navigateTo(target.page, target.note); }}><span className={`quick-icon ${tone}`}><Icon size={21} /></span><span>{label}</span></button>)}</div></section>;
}

function ActivityCard({ navigateTo, onExit, onToast }: { navigateTo: (page: PageKey, note?: ActionNote) => void; onExit: () => void; onToast: (title: string, message: string) => void }) {
  return <section className="activity-card panel-glow"><div className="activity-top"><div className="mini-orion"><OrbitLogo /></div><div><strong>ORION</strong><span><i /> Running in Background</span></div><button aria-label="More options" onClick={() => navigateTo('Background Settings', { title: 'Background Settings', message: 'Tray and memory controls are here.' })}><ChevronRight size={17} /></button></div><div className="activity-actions"><button onClick={() => navigateTo('Dashboard')}><Home size={14} /> Open Dashboard</button><button onClick={() => navigateTo('Gaming Mode', { title: 'Gaming Mode', message: 'Gaming protection settings are ready.' })}><Gamepad2 size={14} /> Gaming Mode <span className="active-dot" /></button><button onClick={onExit}><Power size={14} /> Exit ORION</button></div></section>;
}

function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  return (
    <div className="toast" role="status">
      <div className="toast-copy">
        <strong>{toast.title}</strong>
        <span>{toast.message}</span>
      </div>
      <button className="toast-close" aria-label="Dismiss" onClick={onClose}><X size={14} /></button>
    </div>
  );
}

function ModalShell({ title, subtitle, children, footer, onClose }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card panel-glow" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div><h3>{title}</h3><span>{subtitle}</span></div>
          <button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

type SubPageKey = Exclude<PageKey, 'Dashboard' | 'Appearance Settings'>;

function SubPage({ page, isGamingMode, setIsGamingMode, showToast }: { page: SubPageKey; isGamingMode: boolean; setIsGamingMode: (value: boolean) => void; showToast: (title: string, message: string) => void }) {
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

  return <div className="subpage-wrap"><section className="subpage-hero panel-glow"><div className="subpage-icon"><Icon size={28} /></div><div><span className="eyebrow">ORION MODULE</span><h2>{page}</h2><p>{data.description}</p></div><span className="module-status"><i /> Online</span></section><div className="subpage-grid">{data.stats.map((stat: string, index: number) => <div className="stat-card panel-glow" key={stat}><span className="stat-index">0{index + 1}</span><strong>{stat}</strong><span className="stat-line" /></div>)}</div><section className="module-workspace panel-glow"><div className="workspace-header"><div><span className="eyebrow">CONTROL SURFACE</span><h3>{page === 'Gaming Mode' ? 'Performance protection' : 'Ready when you are'}</h3></div><div className="workspace-controls"><button className="secondary-button" onClick={() => showToast('Configure', 'Detailed options for this module are on the way.')}>Configure</button><button className="primary-button" onClick={() => { if (page === 'Gaming Mode') { setIsGamingMode(!isGamingMode); showToast(isGamingMode ? 'Gaming Mode off' : 'Gaming Mode on', isGamingMode ? 'Full assistant mode restored.' : 'AI and voice are paused for gaming.'); } else { showToast(page, 'This module is live and running locally.'); }}}>{page === 'Gaming Mode' ? (isGamingMode ? 'Gaming Mode On' : 'Enable Gaming Mode') : 'Open controls'} <ArrowUpRight size={15} /></button></div></div><div className="workspace-empty"><div className="workspace-glow"><Sparkles size={28} /></div><strong>{page === 'Gaming Mode' ? (isGamingMode ? 'ORION is protecting your game session' : 'Gaming protection is ready') : 'This workspace is prepared for the local backend'}</strong><p>{page === 'Gaming Mode' ? 'AI inference, voice capture and nonessential monitoring stay paused while a game is active.' : 'The visual control surface is ready for your approved local integrations.'}</p></div></section></div>;
}

function OrbitLogo() {
  return <div className="orbit-logo"><span className="orbit-logo-stroke">A</span><i /><i /></div>;
}

export default App;
