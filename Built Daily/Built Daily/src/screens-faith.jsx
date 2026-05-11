// Faith Dashboard — multi-mode (Jewish / Christian / General / None)

const FaithScreen = ({ goBack, state, setState, faithMode = 'jewish' }) => {
  const M = FAITH_MODES[faithMode] || FAITH_MODES.jewish;
  const habits = state.faithHabits;
  const completed = habits.filter(h => h.done).length;

  return (
    <div className="fade-in" style={{ paddingBottom: 110 }}>
      <AppBar title={M.sectionTitle} sub={M.id === 'jewish' ? 'Erev Shabbat · Iyar 22, 5786' : 'Friday, May 10'} onBack={goBack} hebrewBadge={M.id === 'jewish'}/>

      {/* Hero — varies by mode */}
      <div style={{ padding: '8px 16px 0' }}>
        <FaithHero M={M}/>
      </div>

      {/* Faith score */}
      <div style={{ padding: '14px 16px 0' }}>
        <Card style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <ScoreRing score={state.pillars.find(p => p.id === 'faith').value} size={94} stroke={7} color={M.accent}/>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 10, letterSpacing: 1.6, color: 'var(--text-mute)', textTransform: 'uppercase', fontWeight: 600 }}>Daily {M.sectionTitle} Score</div>
              <div style={{ fontFamily: 'Sora', fontWeight: 600, fontSize: 16, marginTop: 6, color: '#fff' }}>{M.motto}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-mute)', marginTop: 2, lineHeight: 1.5 }}>Keep going. {M.id === 'none' ? 'Reps, not vibes.' : 'Stay grounded.'}</div>
            </div>
          </div>
        </Card>
      </div>

      {/* Today's habits */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title={`Today's ${M.id === 'jewish' ? 'Mitzvot & Habits' : M.id === 'none' ? 'Disciplines' : 'Practices'}`} action={`${completed}/${habits.length}`}/>
        <Card style={{ padding: '4px 16px' }}>
          {habits.map((h, i) => (
            <HabitRow key={i} label={h.label} time={h.time} done={h.done} hebrew={h.hebrew}
              onToggle={() => {
                const next = [...habits]; next[i] = { ...next[i], done: !next[i].done };
                const nextScore = Math.round((next.filter(h => h.done).length / next.length) * 100);
                setState(s => ({
                  ...s,
                  faithHabits: next,
                  pillars: s.pillars.map(p => p.id === 'faith' ? { ...p, value: nextScore } : p),
                }));
              }}
            />
          ))}
        </Card>
      </div>

      {/* Long verse / devotional / code */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title={M.longVerseTitle}/>
        <Card style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Icon name={M.id === 'jewish' ? 'book' : M.id === 'christian' ? 'book' : M.id === 'general' ? 'leaf' : 'lightning'} size={15} color={M.accent}/>
            <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 11, letterSpacing: 1.4, color: M.accent, textTransform: 'uppercase' }}>{M.longVerseSection}</div>
          </div>
          <div style={{
            fontFamily: M.id === 'jewish' ? 'Frank Ruhl Libre' : 'Sora',
            fontSize: M.id === 'jewish' ? 22 : 17,
            fontWeight: M.id === 'jewish' ? 500 : 600,
            color: M.id === 'jewish' ? '#F5E6B8' : '#fff',
            textAlign: M.id === 'jewish' ? 'right' : 'left',
            direction: M.id === 'jewish' ? 'rtl' : 'ltr',
            lineHeight: 1.5, letterSpacing: 0.3, whiteSpace: 'pre-line',
          }}>{M.longVerseNative}</div>
          <div style={{ fontSize: 13, color: 'var(--text)', marginTop: 12, fontStyle: 'italic', lineHeight: 1.5 }}>{M.longVerseEn}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <FaithBtn label={M.id === 'jewish' ? 'Read · 5 min' : M.id === 'christian' ? 'Read · 5 min' : 'Reflect · 5 min'} accent={M.accent}/>
            <FaithBtn label="Listen" outline/>
            <FaithBtn label="Discuss" outline/>
          </div>
        </Card>
      </div>

      {/* Upcoming — Shabbat / Service / Practice / Reset */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title={M.upcomingTitle}/>
        <Card style={{
          padding: 16, position: 'relative',
          background: `linear-gradient(135deg, ${M.accent}1A, ${M.accent}05)`,
          border: `1px solid ${M.accent}3A`,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {M.showCandles ? (
              <div style={{ position: 'relative', width: 56, height: 64, flexShrink: 0 }}>
                <Candle x={10} delay={0}/>
                <Candle x={32} delay={0.4}/>
              </div>
            ) : (
              <div style={{
                width: 56, height: 56, borderRadius: 14,
                background: `${M.accent}1A`, border: `1px solid ${M.accent}55`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <Icon name={M.id === 'christian' ? 'plus' : M.id === 'general' ? 'meditate' : 'flame'} size={26} color={M.accent}/>
              </div>
            )}
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'Sora', fontWeight: 600, fontSize: 12, color: M.accent, letterSpacing: 1.2, textTransform: 'uppercase' }}>{M.upcomingLabel}</div>
              <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 26, color: '#fff', marginTop: 2, letterSpacing: -0.6 }}>{M.upcomingTime}</div>
              <div style={{ fontSize: 12, color: 'var(--text-mute)', marginTop: 2 }}>{M.upcomingSub}</div>
            </div>
          </div>
          <div style={{
            marginTop: 14, padding: '10px 12px', borderRadius: 10,
            background: 'rgba(0,0,0,0.25)', border: `1px solid ${M.accent}22`,
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <Icon name="check-circle" size={14} color="var(--green)"/>
            <div style={{ flex: 1, fontSize: 12.5, color: 'var(--text)' }}>{M.prepLabel}</div>
            <div style={{ fontSize: 11, color: 'var(--blue-2)', fontWeight: 600 }}>Open list</div>
          </div>
        </Card>
      </div>

      {/* Giving */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title={M.givingLabel}/>
        <Card style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-mute)', letterSpacing: 1.4, textTransform: 'uppercase', fontWeight: 600 }}>{M.givingTitle}</div>
              <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 22, marginTop: 4, color: '#fff' }}>
                $420 <span style={{ color: 'var(--text-dim)', fontSize: 14, fontWeight: 500 }}>/ $600</span>
              </div>
            </div>
            <div style={{
              padding: '4px 9px', borderRadius: 100, fontSize: 11, fontWeight: 600,
              background: `${M.accent}1F`, color: M.accent, border: `1px solid ${M.accent}55`,
            }}>70%</div>
          </div>
          <PillBar value={70} color={M.accent} height={7}/>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 11.5, color: 'var(--text-dim)' }}>
            <span>3 acts of kindness this week</span>
            <span style={{ color: M.accent }}>+ Log act</span>
          </div>
        </Card>
      </div>

      {/* Footer mode signature */}
      <div style={{ padding: '28px 16px 8px', textAlign: 'center' }}>
        <div style={{
          fontFamily: M.id === 'jewish' ? 'Frank Ruhl Libre' : 'Sora',
          fontSize: M.id === 'jewish' ? 18 : 12,
          fontWeight: M.id === 'jewish' ? 500 : 700,
          color: M.accent, letterSpacing: M.id === 'jewish' ? 1.5 : 3,
        }}>{M.footerNative}</div>
        <div style={{
          fontSize: 10.5, color: 'var(--text-dim)', marginTop: 4,
          letterSpacing: 2.4, fontWeight: 500,
        }}>{M.footerEn}</div>
      </div>
    </div>
  );
};

// Mode-specific hero art
const FaithHero = ({ M }) => {
  if (M.id === 'jewish') {
    return (
      <div style={{
        height: 168, borderRadius: 18, position: 'relative', overflow: 'hidden',
        background: `radial-gradient(ellipse at 20% 30%, rgba(212,175,55,0.25), transparent 60%), radial-gradient(ellipse at 80% 70%, rgba(59,130,246,0.18), transparent 50%), linear-gradient(160deg, #1a1810, #0a0c14 70%, #050609)`,
        border: '1px solid rgba(212,175,55,0.18)',
      }}>
        <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: 0.18 }}>
          <defs><pattern id="stones" width="60" height="22" patternUnits="userSpaceOnUse"><rect width="60" height="22" fill="none"/><path d="M0 22h60M0 11h60M15 0v11M45 11v11" stroke="rgba(212,175,55,0.5)" strokeWidth="0.5"/></pattern></defs>
          <rect width="100%" height="100%" fill="url(#stones)"/>
        </svg>
        <div style={{ position: 'absolute', right: 22, top: 32, width: 70, height: 70, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,200,100,0.5), transparent 70%)', filter: 'blur(10px)' }}/>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
          <div style={{
            fontFamily: 'Frank Ruhl Libre', fontWeight: 500, fontSize: 26,
            color: '#F5E6B8', textAlign: 'center', direction: 'rtl', lineHeight: 1.5,
            textShadow: '0 0 24px rgba(212,175,55,0.6)', whiteSpace: 'pre-line',
          }}>{M.heroNative}</div>
        </div>
        <HeroBadge label={M.heroSource} icon={M.heroIcon} color={M.accent}/>
      </div>
    );
  }
  if (M.id === 'christian') {
    return (
      <div style={{
        height: 168, borderRadius: 18, position: 'relative', overflow: 'hidden',
        background: `radial-gradient(ellipse at 50% 100%, rgba(255,180,80,0.35), transparent 60%), radial-gradient(ellipse at 50% 0%, rgba(255,220,120,0.18), transparent 60%), linear-gradient(180deg, #1a140a, #0a0c14 70%, #050609)`,
        border: '1px solid rgba(232,197,112,0.22)',
      }}>
        {/* Sunrise rays */}
        <svg width="100%" height="100%" viewBox="0 0 400 168" style={{ position: 'absolute', inset: 0, opacity: 0.5 }}>
          {[...Array(9)].map((_, i) => (
            <line key={i} x1="200" y1="168" x2={50 + i*37.5} y2="0" stroke="rgba(255,200,120,0.18)" strokeWidth="1"/>
          ))}
          <circle cx="200" cy="168" r="60" fill="rgba(255,200,120,0.25)" filter="blur(8px)"/>
        </svg>
        {/* Cross silhouette */}
        <svg width="60" height="80" viewBox="0 0 60 80" style={{ position: 'absolute', left: 24, bottom: 12, opacity: 0.85 }}>
          <rect x="27" y="10" width="6" height="70" fill="#1a1208"/>
          <rect x="12" y="28" width="36" height="6" fill="#1a1208"/>
          <rect x="27" y="10" width="6" height="70" fill="rgba(232,197,112,0.4)" filter="blur(2px)"/>
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
          <div style={{
            fontFamily: 'Sora', fontWeight: 600, fontSize: 17, color: '#F5E6B8',
            textAlign: 'center', lineHeight: 1.45, whiteSpace: 'pre-line', maxWidth: 240,
            textShadow: '0 0 24px rgba(232,197,112,0.5)',
          }}>{M.heroNative}</div>
        </div>
        <HeroBadge label={M.heroSource} icon="plus" color={M.accent}/>
      </div>
    );
  }
  if (M.id === 'general') {
    return (
      <div style={{
        height: 168, borderRadius: 18, position: 'relative', overflow: 'hidden',
        background: `radial-gradient(ellipse at 30% 50%, rgba(167,139,250,0.25), transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(96,165,250,0.15), transparent 50%), linear-gradient(160deg, #0e0a1c, #0a0c14 60%, #050609)`,
        border: '1px solid rgba(167,139,250,0.22)',
      }}>
        {/* Concentric rings */}
        <svg width="100%" height="100%" viewBox="0 0 400 168" style={{ position: 'absolute', inset: 0, opacity: 0.4 }}>
          {[40, 70, 100, 130].map(r => (
            <circle key={r} cx="200" cy="84" r={r} fill="none" stroke="rgba(167,139,250,0.4)" strokeWidth="0.6"/>
          ))}
          <circle cx="200" cy="84" r="6" fill="rgba(167,139,250,0.7)" filter="blur(2px)"/>
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
          <div style={{
            fontFamily: 'Sora', fontWeight: 500, fontSize: 17, color: '#E0D6FA',
            textAlign: 'center', lineHeight: 1.45, whiteSpace: 'pre-line', maxWidth: 260,
            fontStyle: 'italic',
            textShadow: '0 0 24px rgba(167,139,250,0.5)',
          }}>{M.heroNative}</div>
        </div>
        <HeroBadge label={M.heroSource} icon="leaf" color={M.accent}/>
      </div>
    );
  }
  // none — Lion
  return (
    <div style={{
      height: 200, borderRadius: 18, position: 'relative', overflow: 'hidden',
      background: `radial-gradient(ellipse at 50% 80%, rgba(251,146,60,0.25), transparent 60%), linear-gradient(180deg, #100a05, #0a0c14 60%, #050609)`,
      border: '1px solid rgba(251,146,60,0.22)',
    }}>
      <LionSVG/>
      <div style={{
        position: 'absolute', left: 0, right: 0, bottom: 14, textAlign: 'center',
        padding: '0 20px',
      }}>
        <div style={{
          fontFamily: 'Sora', fontWeight: 700, fontSize: 14, color: '#fff',
          letterSpacing: 0.3, lineHeight: 1.4, whiteSpace: 'pre-line',
          textShadow: '0 0 20px rgba(0,0,0,0.8)',
        }}>{M.heroNative}</div>
      </div>
      <HeroBadge label={M.heroSource} icon="crown" color={M.accent}/>
    </div>
  );
};

const LionSVG = () => (
  <svg viewBox="0 0 400 200" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
    <defs>
      <radialGradient id="lion-glow" cx="50%" cy="40%">
        <stop offset="0%" stopColor="rgba(251,146,60,0.25)"/>
        <stop offset="100%" stopColor="rgba(251,146,60,0)"/>
      </radialGradient>
    </defs>
    <rect width="400" height="200" fill="url(#lion-glow)"/>
    {/* Stylized lion mane + face — geometric */}
    <g transform="translate(200 90)" opacity="0.8">
      {/* mane rays */}
      {[...Array(24)].map((_, i) => {
        const a = (i * 15 - 90) * Math.PI / 180;
        const r1 = 38, r2 = 64 + (i % 2) * 8;
        return <line key={i}
          x1={Math.cos(a) * r1} y1={Math.sin(a) * r1}
          x2={Math.cos(a) * r2} y2={Math.sin(a) * r2}
          stroke="rgba(251,146,60,0.55)" strokeWidth="2.5" strokeLinecap="round"/>;
      })}
      {/* face */}
      <circle r="34" fill="#1a0f08" stroke="rgba(251,146,60,0.7)" strokeWidth="1.5"/>
      {/* eyes */}
      <circle cx="-10" cy="-6" r="3" fill="#FB923C"/>
      <circle cx="10" cy="-6" r="3" fill="#FB923C"/>
      <circle cx="-10" cy="-6" r="1.2" fill="#fff"/>
      <circle cx="10" cy="-6" r="1.2" fill="#fff"/>
      {/* nose */}
      <path d="M-4 6 L0 10 L4 6 Z" fill="rgba(251,146,60,0.85)"/>
      {/* mouth */}
      <path d="M-6 14 Q0 18 6 14" stroke="rgba(251,146,60,0.6)" strokeWidth="1.5" fill="none"/>
      {/* whisker dots */}
      <circle cx="-14" cy="10" r="0.8" fill="rgba(251,146,60,0.7)"/>
      <circle cx="14" cy="10" r="0.8" fill="rgba(251,146,60,0.7)"/>
    </g>
  </svg>
);

const HeroBadge = ({ label, icon, color }) => (
  <div style={{
    position: 'absolute', bottom: 12, left: 18,
    display: 'flex', alignItems: 'center', gap: 8,
    fontSize: 10.5, color, letterSpacing: 1.4, textTransform: 'uppercase', fontWeight: 600,
    background: 'rgba(0,0,0,0.35)', padding: '4px 10px', borderRadius: 100,
    border: `1px solid ${color}33`, backdropFilter: 'blur(6px)',
  }}>
    <Icon name={icon} size={11} color={color}/>
    {label}
  </div>
);

const FaithBtn = ({ label, outline, accent = '#D4AF37' }) => (
  <div style={{
    padding: '8px 12px', borderRadius: 10,
    background: outline ? 'transparent' : `${accent}24`,
    border: `1px solid ${outline ? 'rgba(255,255,255,0.1)' : accent + '55'}`,
    fontSize: 12, fontWeight: 600,
    color: outline ? 'var(--text)' : accent,
    cursor: 'pointer', flex: 1, textAlign: 'center',
  }}>{label}</div>
);

const Candle = ({ x, delay }) => (
  <div style={{ position: 'absolute', left: x, bottom: 0 }}>
    <div style={{
      width: 8, height: 12, marginLeft: 4,
      background: 'radial-gradient(ellipse at center bottom, #FFD580, #FF9933 60%, transparent)',
      borderRadius: '50% 50% 50% 50% / 60% 60% 40% 40%',
      filter: 'blur(0.5px)',
      animation: `flicker 1.${(delay*10)|0}s ease-in-out infinite alternate`,
      boxShadow: '0 0 12px rgba(255,180,80,0.7)',
    }}/>
    <div style={{ width: 8, height: 28, background: 'linear-gradient(180deg, #F5E6B8, #C9A663)', marginTop: 1, marginLeft: 4, borderRadius: 1 }}/>
    <div style={{ width: 16, height: 6, background: 'linear-gradient(180deg, #B8860B, #6E4F00)', borderRadius: '2px 2px 0 0', marginTop: 1 }}/>
    <style>{`@keyframes flicker { 0% { opacity: 0.7; transform: scale(0.95); } 100% { opacity: 1; transform: scale(1.05); } }`}</style>
  </div>
);

window.FaithScreen = FaithScreen;
