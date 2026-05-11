// Home Dashboard — central screen

const HomeScreen = ({ goToScreen, openPillar, state, setState, faithMode = 'jewish', openAdd }) => {
  const score = state.score;
  const habits = state.priorities;
  const M = (window.FAITH_MODES && window.FAITH_MODES[faithMode]) || window.FAITH_MODES.jewish;
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  // Filter / rename faith pillar by mode
  const pillars = state.pillars.map(p =>
    p.id === 'faith' ? { ...p, name: M.pillarLabel, icon: M.id === 'jewish' ? 'star-of-david' : M.id === 'christian' ? 'plus' : M.id === 'general' ? 'leaf' : 'lightning', color: M.accent } : p
  );

  return (
    <div className="fade-in" style={{ paddingBottom: 110 }}>
      <AppBar
        title={`${M.greeting}, ${state.user?.name || 'David'}`}
        sub={M.id === 'jewish' ? `Erev Shabbat · ${today}` : today}
        hebrewBadge={M.id === 'jewish'}
      />

      {/* Hero: Built Daily Score */}
      <div style={{ padding: '8px 16px 0' }}>
        <Card glow style={{ padding: 18 }}>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
            marginBottom: 4,
          }}>
            <div>
              <div style={{
                fontSize: 10, letterSpacing: 1.6, color: 'var(--text-mute)',
                textTransform: 'uppercase', fontWeight: 600,
              }}>Built Daily Score</div>
              <div style={{
                fontFamily: 'Sora', fontSize: 11, color: 'var(--blue-2)',
                marginTop: 2, fontWeight: 500,
              }}>+4 from yesterday</div>
            </div>
            <div style={{
              padding: '5px 9px', borderRadius: 100,
              background: 'rgba(52,211,153,0.12)', border: '1px solid rgba(52,211,153,0.3)',
              fontSize: 10.5, color: 'var(--green)', fontWeight: 600, letterSpacing: 0.4,
              display: 'flex', alignItems: 'center', gap: 4,
            }}>
              <Icon name="trending" size={11} color="var(--green)"/>
              ELITE
            </div>
          </div>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 18, marginTop: 8,
          }}>
            <ScoreRing score={score} size={118} stroke={9}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontFamily: 'Sora', fontSize: 14, fontWeight: 600, color: '#fff',
                lineHeight: 1.35,
              }}>You're operating at {score}% today.</div>
              <div style={{
                fontFamily: 'Manrope', fontSize: 12.5, color: 'var(--text-mute)',
                marginTop: 6, lineHeight: 1.55,
              }}>Business and mindset are strong. Family pillar needs attention tonight.</div>
            </div>
          </div>
        </Card>
      </div>

      {/* Quick stats */}
      <div style={{ padding: '14px 16px 0', display: 'flex', gap: 8 }}>
        <StatChip icon="flame" label="Day Streak" value="21" color="var(--orange)"/>
        <StatChip icon="bolt" label="Energy" value="High" color="var(--blue-2)"/>
        <StatChip icon="heart" label="Mood" value="8.4" color="var(--gold)"/>
      </div>

      {/* AI Coach insight */}
      <div style={{ padding: '14px 16px 0' }}>
        <Card style={{
          padding: 16,
          background: 'linear-gradient(135deg, rgba(59,130,246,0.10), rgba(37,99,235,0.04))',
          border: '1px solid rgba(96,165,250,0.25)',
        }}
        onClick={() => goToScreen('coach')}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 12,
              background: 'linear-gradient(180deg, #60A5FA, #2563EB)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 0 16px rgba(59,130,246,0.5)',
            }}>
              <Icon name="sparkles" size={18} color="#fff" strokeWidth={2}/>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4,
              }}>
                <div style={{
                  fontFamily: 'Sora', fontWeight: 700, fontSize: 12.5,
                  letterSpacing: 0.4, color: 'var(--blue-2)',
                }}>AI COACH · DAILY READ</div>
              </div>
              <div style={{
                fontFamily: 'Manrope', fontSize: 14, color: 'var(--text)',
                lineHeight: 1.5, fontWeight: 500,
              }}>"You perform 24% better on days you train before 8 AM. You're three days into a streak — protect it."</div>
              <div style={{
                marginTop: 10, fontSize: 12, color: 'var(--blue-2)',
                fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4,
              }}>
                Open conversation <Icon name="chevron-right" size={12} color="var(--blue-2)"/>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Pillar balance */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Pillar Balance" action="View All" onAction={() => goToScreen('progress')}/>
        <Card style={{ padding: '8px 14px' }}>
          {pillars.map(p => (
            <PillarRow key={p.name}
              icon={p.icon} name={p.name} value={p.value} color={p.color}
              onClick={() => openPillar(p.id)}
            />
          ))}
        </Card>
      </div>

      {/* Today's priorities */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Today's Top 3" action="+ Add" onAction={openAdd}/>
        <Card style={{ padding: '4px 16px' }}>
          {habits.map((h, i) => (
            <HabitRow key={i}
              label={h.label} time={h.time} done={h.done}
              onToggle={() => {
                const next = [...habits]; next[i] = { ...next[i], done: !next[i].done };
                setState(s => ({ ...s, priorities: next }));
              }}
            />
          ))}
        </Card>
      </div>

      {/* Verse / Quote — mode-aware */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title={M.id === 'jewish' ? "Today's Word" : M.id === 'christian' ? "Today's Verse" : M.id === 'general' ? "Today's Reflection" : "Today's Code"}/>
        {M.id === 'jewish' ? (
          <HebrewBlessing text={M.verse.native} en={M.verse.en} source={M.verse.source}/>
        ) : (
          <Card style={{
            padding: 18,
            background: `linear-gradient(135deg, ${M.accent}10, ${M.accent}03)`,
            border: `1px solid ${M.accent}33`,
          }}>
            <div style={{
              fontFamily: 'Sora', fontSize: 16, fontWeight: 600, color: '#fff',
              lineHeight: 1.45, fontStyle: 'italic',
            }}>{M.verse.native}</div>
            <div style={{ fontSize: 13, color: 'var(--text-mute)', marginTop: 8, lineHeight: 1.5 }}>{M.verse.en}</div>
            <div style={{
              marginTop: 10, fontFamily: 'Sora', fontSize: 10.5, fontWeight: 700,
              color: M.accent, letterSpacing: 1.4, textTransform: 'uppercase',
            }}>{M.verse.source}</div>
          </Card>
        )}
      </div>

      {/* Quick actions row */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Jump Back In"/>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <QuickAction icon={M.id === 'jewish' ? 'book' : M.id === 'christian' ? 'book' : M.id === 'general' ? 'leaf' : 'lightning'}
            label={M.longVerseTitle}
            sub={M.id === 'jewish' ? '20 min · Parashat Behar' : M.id === 'christian' ? '10 min · Devotional' : M.id === 'general' ? '10 min · Reflection' : '15 min · Hard read'}
            color={M.accent} onClick={() => openPillar('faith')}/>
          <QuickAction icon="shoe" label="Morning Lift" sub="Push · 6:00 AM" color="var(--blue-2)" onClick={() => openPillar('health')}/>
          <QuickAction icon="briefcase" label="Sales calls (5)" sub="3 of 5 done" color="var(--green)" onClick={() => openPillar('business')}/>
          <QuickAction icon="meditate" label="Evening reflection" sub="Journal · 10 min" color="#A78BFA" onClick={() => openPillar('mindset')}/>
        </div>
      </div>

      {/* Brand sign-off */}
      <div style={{
        padding: '32px 16px 16px', textAlign: 'center',
      }}>
        <div style={{
          fontFamily: 'Sora', fontSize: 11, fontWeight: 600,
          letterSpacing: 4, color: 'var(--blue-2)',
        }}>{M.homeFooterEn}</div>
        <div style={{
          fontFamily: M.id === 'jewish' ? 'Frank Ruhl Libre' : 'Sora',
          fontSize: M.id === 'jewish' ? 14 : 11, color: M.accent,
          marginTop: 4, letterSpacing: 2, fontWeight: 600,
        }}>{M.homeFooterNative}</div>
      </div>
    </div>
  );
};

const QuickAction = ({ icon, label, sub, color, onClick }) => (
  <div onClick={onClick} style={{
    padding: 14, borderRadius: 14,
    background: 'rgba(255,255,255,0.025)',
    border: '1px solid rgba(255,255,255,0.06)',
    cursor: 'pointer',
    position: 'relative',
    overflow: 'hidden',
  }}>
    <div style={{
      width: 32, height: 32, borderRadius: 10,
      background: `${color}20`, border: `1px solid ${color}33`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      marginBottom: 8,
    }}>
      <Icon name={icon} size={17} color={color}/>
    </div>
    <div style={{
      fontFamily: 'Sora', fontWeight: 600, fontSize: 13.5, color: '#fff',
    }}>{label}</div>
    <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>{sub}</div>
  </div>
);

window.HomeScreen = HomeScreen;
