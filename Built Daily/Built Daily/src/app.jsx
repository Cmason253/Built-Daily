// Built Daily — root app

  const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "screen": "home",
  "faithMode": "jewish",
  "coachPersonality": "faith",
  "scoreOverride": 86
}/*EDITMODE-END*/;

const INITIAL_STATE = {
  user: { name: 'David', faithMode: 'jewish' },
  score: 86,
  pillars: [
    { id: 'health',   name: 'Health',   icon: 'heart',         value: 88, color: '#34D399' },
    { id: 'business', name: 'Business', icon: 'briefcase',     value: 92, color: '#60A5FA' },
    { id: 'family',   name: 'Family',   icon: 'family',        value: 70, color: '#F472B6' },
    { id: 'mindset',  name: 'Mindset',  icon: 'brain',         value: 76, color: '#A78BFA' },
    { id: 'wealth',   name: 'Wealth',   icon: 'crown',         value: 81, color: '#D4AF37' },
    { id: 'faith',    name: 'Faith',    icon: 'star-of-david', value: 84, color: '#3B82F6' },
  ],
  priorities: [
    { label: 'Workout · Push day', time: '6:00 AM', done: true },
    { label: 'Learn Gemara · 30 min', time: '9:00 AM', done: true },
    { label: 'Help a Yid · Chesed', time: '7:00 PM', done: false },
  ],
  faithHabits: [
    { id: 'faith-1', label: 'Shacharit', done: true },
    { id: 'faith-2', label: 'Torah Study', time: '20 min', done: true },
    { id: 'faith-3', label: 'Tehillim / Psalms', done: true },
    { id: 'faith-4', label: 'Tzedakah', done: true },
    { id: 'faith-5', label: 'Gemara / Chumash', done: true },
    { id: 'faith-6', label: 'Evening Reflection', done: false },
  ],
  pillarHabits: {},
  coachPersonality: 'faith',
  coachMessages: [],
  community: null,
};

function App({ t, setTweak }) {
  const [state, setState] = React.useState(INITIAL_STATE);
  const [screen, setScreen] = React.useState(t.screen || 'welcome');
  const [history, setHistory] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const saveTimer = React.useRef(null);
  const loaded = React.useRef(false);

  React.useEffect(() => {
    fetch('/api/state')
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load app state')))
      .then(data => {
        setState(s => normalizeState({ ...s, ...data }));
        if (data.user?.faithMode) setTweak('faithMode', data.user.faithMode);
      })
      .catch(() => setState(s => normalizeState(s)))
      .finally(() => {
        loaded.current = true;
        setLoading(false);
      });
  }, []);

  React.useEffect(() => {
    if (!loaded.current) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setSyncing(true);
      fetch('/api/state', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(state),
      }).finally(() => setSyncing(false));
    }, 350);
    return () => clearTimeout(saveTimer.current);
  }, [state]);

  React.useEffect(() => {
    if (t.screen && t.screen !== screen) setScreen(t.screen);
    // eslint-disable-next-line
  }, [t.screen]);

  React.useEffect(() => {
    if (t.coachPersonality !== state.coachPersonality) {
      setState(s => ({ ...s, coachPersonality: t.coachPersonality }));
    }
    // eslint-disable-next-line
  }, [t.coachPersonality]);

  React.useEffect(() => {
    if (typeof t.scoreOverride === 'number') {
      setState(s => ({ ...s, score: t.scoreOverride }));
    }
  }, [t.scoreOverride]);

  React.useEffect(() => {
    if (t.faithMode && t.faithMode !== state.user?.faithMode) {
      setState(s => ({ ...s, user: { ...(s.user || {}), faithMode: t.faithMode } }));
    }
    // eslint-disable-next-line
  }, [t.faithMode]);

  const goToScreen = (s) => {
    setHistory(h => [...h, screen]);
    setScreen(s);
    setTweak('screen', s);
  };
  const goBack = () => {
    const prev = history[history.length - 1] || 'home';
    setHistory(h => h.slice(0, -1));
    setScreen(prev);
    setTweak('screen', prev);
  };
  const openPillar = (id) => goToScreen(id === 'faith' ? 'faith' : `pillar:${id}`);

  const renderBody = () => {
    if (screen === 'welcome') {
      return <WelcomeScreen onStart={() => { setScreen('home'); setTweak('screen', 'home'); }}/>;
    }
    if (screen === 'home') {
      return <HomeScreen goToScreen={goToScreen} openPillar={openPillar} state={state} setState={setState} faithMode={t.faithMode} openAdd={() => setAddOpen(true)}/>;
    }
    if (screen === 'faith') {
      return <FaithScreen goBack={goBack} state={state} setState={setState} faithMode={t.faithMode}/>;
    }
    if (screen.startsWith('pillar:')) {
      const id = screen.split(':')[1];
      return <PillarScreen pillarId={id} goBack={goBack} openCoach={() => goToScreen('coach')} state={state} setState={setState}/>;
    }
    if (screen === 'coach') return <CoachScreen goBack={goBack} state={state} setState={setState} faithMode={t.faithMode}/>;
    if (screen === 'habits') return <HabitsScreen goBack={goBack} state={state} setState={setState}/>;
    if (screen === 'progress') return <ProgressScreen goBack={goBack} state={state}/>;
    if (screen === 'community') return <CommunityScreen goBack={goBack} community={state.community} setCommunity={(community) => setState(s => ({ ...s, community }))}/>;
    return <HomeScreen goToScreen={goToScreen} openPillar={openPillar} state={state} setState={setState} faithMode={t.faithMode} openAdd={() => setAddOpen(true)}/>;
  };

  // Map screens to bottom nav active state
  const navActive = (() => {
    if (screen === 'home') return 'home';
    if (screen === 'habits') return 'habits';
    if (screen === 'progress') return 'progress';
    if (screen === 'coach') return 'coach';
    if (screen === 'community') return 'community';
    return null;
  })();

  const showBottomNav = screen !== 'welcome';

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{
        position: 'absolute', inset: 0,
        overflowY: 'auto', overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
      }}>
        {loading ? <LoadingScreen/> : renderBody()}
      </div>
      {syncing && <SyncBadge/>}
      {addOpen && <AddItemModal
        onClose={() => setAddOpen(false)}
        onAdd={(item) => {
          setState(s => addItemToState(s, item));
          setAddOpen(false);
        }}
      />}
      {showBottomNav && (
        <BottomNav active={navActive} onChange={(id) => {
          if (id === 'add') return setAddOpen(true);
          setHistory([]);
          setScreen(id);
          setTweak('screen', id);
        }}/>
      )}
    </div>
  );
}

function normalizeState(state) {
  const pillarHabits = { ...(state.pillarHabits || {}) };
  if (window.PILLAR_DEFS) {
    Object.keys(window.PILLAR_DEFS).forEach(id => {
      if (id !== 'faith' && !pillarHabits[id]) {
        pillarHabits[id] = window.PILLAR_DEFS[id].habits.map((h, i) => ({ id: `${id}-${i + 1}`, ...h }));
      }
    });
  }
  return {
    ...INITIAL_STATE,
    ...state,
    user: { ...INITIAL_STATE.user, ...(state.user || {}) },
    priorities: (state.priorities || INITIAL_STATE.priorities).map((h, i) => ({ id: h.id || `prio-${i + 1}`, ...h })),
    faithHabits: (state.faithHabits || INITIAL_STATE.faithHabits).map((h, i) => ({ id: h.id || `faith-${i + 1}`, ...h })),
    pillarHabits,
  };
}

function addItemToState(state, item) {
  const nextItem = {
    id: `${item.type}-${Date.now()}`,
    label: item.label.trim(),
    time: item.time.trim() || undefined,
    done: false,
  };
  if (item.type === 'priority') {
    return { ...state, priorities: [nextItem, ...state.priorities] };
  }
  if (item.type === 'faith') {
    return { ...state, faithHabits: [nextItem, ...state.faithHabits] };
  }
  return {
    ...state,
    pillarHabits: {
      ...state.pillarHabits,
      [item.type]: [nextItem, ...(state.pillarHabits[item.type] || [])],
    },
  };
}

const LoadingScreen = () => (
  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
    <BuiltDailyMark size={46}/>
    <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 13, color: 'var(--blue-2)', letterSpacing: 1.4 }}>LOADING YOUR BUILD</div>
  </div>
);

const SyncBadge = () => (
  <div style={{
    position: 'absolute', top: 58, right: 18, zIndex: 80,
    padding: '5px 9px', borderRadius: 100,
    background: 'rgba(59,130,246,0.14)', border: '1px solid rgba(96,165,250,0.25)',
    color: 'var(--blue-2)', fontFamily: 'Sora', fontSize: 10, fontWeight: 700, letterSpacing: 1,
  }}>SAVING</div>
);

const AddItemModal = ({ onClose, onAdd }) => {
  const [type, setType] = React.useState('priority');
  const [label, setLabel] = React.useState('');
  const [time, setTime] = React.useState('');
  const options = [
    { id: 'priority', label: 'Top 3' },
    { id: 'faith', label: 'Faith' },
    { id: 'health', label: 'Health' },
    { id: 'business', label: 'Business' },
    { id: 'family', label: 'Family' },
    { id: 'mindset', label: 'Mindset' },
    { id: 'wealth', label: 'Wealth' },
  ];
  return (
    <div onClick={onClose} style={{
      position: 'absolute', inset: 0, zIndex: 90, background: 'rgba(0,0,0,0.62)',
      backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'flex-end',
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        width: '100%', padding: '18px 18px 34px',
        background: 'linear-gradient(180deg, #10192C, #080D18)',
        borderTopLeftRadius: 22, borderTopRightRadius: 22,
        border: '1px solid rgba(255,255,255,0.08)',
      }}>
        <div style={{ fontFamily: 'Sora', fontWeight: 800, fontSize: 21, color: '#fff' }}>Add to today</div>
        <div style={{ marginTop: 14, display: 'flex', gap: 7, overflowX: 'auto' }}>
          {options.map(o => (
            <div key={o.id} onClick={() => setType(o.id)} style={{
              padding: '7px 11px', borderRadius: 100, cursor: 'pointer', flexShrink: 0,
              background: type === o.id ? 'rgba(59,130,246,0.18)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${type === o.id ? 'rgba(96,165,250,0.45)' : 'rgba(255,255,255,0.08)'}`,
              color: type === o.id ? 'var(--blue-2)' : 'var(--text-mute)',
              fontSize: 12, fontWeight: 700,
            }}>{o.label}</div>
          ))}
        </div>
        <input value={label} onChange={e => setLabel(e.target.value)} autoFocus
          placeholder="What are you building today?"
          style={modalInputStyle({ marginTop: 16 })}/>
        <input value={time} onChange={e => setTime(e.target.value)}
          placeholder="Time, optional"
          style={modalInputStyle({ marginTop: 10 })}/>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <div onClick={onClose} style={modalButtonStyle(true)}>Cancel</div>
          <div onClick={() => label.trim() && onAdd({ type, label, time })} style={modalButtonStyle(false)}>Add</div>
        </div>
      </div>
    </div>
  );
};

const modalInputStyle = (extra) => ({
  width: '100%', padding: '13px 14px', borderRadius: 14,
  border: '1px solid rgba(255,255,255,0.09)', outline: 'none',
  background: 'rgba(255,255,255,0.04)', color: '#fff',
  fontFamily: 'Manrope', fontSize: 14, ...extra,
});

const modalButtonStyle = (secondary) => ({
  flex: 1, padding: 13, borderRadius: 14, textAlign: 'center', cursor: 'pointer',
  background: secondary ? 'rgba(255,255,255,0.05)' : 'linear-gradient(180deg, #60A5FA, #2563EB)',
  border: secondary ? '1px solid rgba(255,255,255,0.08)' : 'none',
  color: '#fff', fontFamily: 'Sora', fontWeight: 700, fontSize: 14,
});

function Tweaks({ t, setTweak }) {
  return (
    <TweaksPanel title="Built Daily">
      <TweakSection label="Screen">
        <TweakSelect
          label="Active screen"
          value={t.screen}
          onChange={(v) => setTweak('screen', v)}
          options={[
            { value: 'welcome', label: 'Welcome' },
            { value: 'home', label: 'Home' },
            { value: 'faith', label: 'Faith' },
            { value: 'pillar:health', label: 'Health' },
            { value: 'pillar:business', label: 'Business' },
            { value: 'pillar:family', label: 'Family' },
            { value: 'pillar:mindset', label: 'Mindset' },
            { value: 'pillar:wealth', label: 'Wealth' },
            { value: 'coach', label: 'AI Coach' },
            { value: 'habits', label: 'Habits' },
            { value: 'progress', label: 'Progress' },
            { value: 'community', label: 'Community' },
          ]}
        />
      </TweakSection>
      <TweakSection label="Personalization">
        <TweakSelect
          label="Faith mode"
          value={t.faithMode}
          onChange={(v) => setTweak('faithMode', v)}
          options={[
            { value: 'jewish', label: 'Jewish' },
            { value: 'christian', label: 'Christian' },
            { value: 'general', label: 'General Faith' },
            { value: 'none', label: 'Non-religious' },
          ]}
        />
        <TweakSelect
          label="Coach personality"
          value={t.coachPersonality}
          onChange={(v) => setTweak('coachPersonality', v)}
          options={[
            { value: 'tough', label: 'Tough Coach' },
            { value: 'wisdom', label: 'Wisdom Mentor' },
            { value: 'faith', label: 'Faith Mentor' },
            { value: 'elite', label: 'Elite Performance' },
          ]}
        />
        <TweakSlider
          label="Built Daily Score"
          value={t.scoreOverride} min={40} max={100} step={1}
          onChange={(v) => setTweak('scoreOverride', v)}
        />
      </TweakSection>
    </TweaksPanel>
  );
}

function Root() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  return (
    <>
      <IOSDevice dark width={402} height={874}>
        <div style={{
          width: '100%', height: '100%', position: 'relative',
          background: `
            radial-gradient(900px 600px at 0% 0%, rgba(59,130,246,0.10), transparent 60%),
            radial-gradient(700px 500px at 100% 100%, rgba(212,175,55,0.06), transparent 60%),
            #05070D
          `,
          color: 'var(--text)',
          overflow: 'hidden',
        }}>
          <div style={{
            position: 'absolute', inset: 0, overflow: 'hidden',
          }}>
            <App t={t} setTweak={setTweak}/>
          </div>
        </div>
      </IOSDevice>
      <Tweaks t={t} setTweak={setTweak}/>
    </>
  );
}

ReactDOM.createRoot(document.getElementById('stage')).render(<Root/>);
