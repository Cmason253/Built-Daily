// Welcome, Habits, Progress, Community, Onboarding teaser

const WelcomeScreen = ({ onStart }) => (
  <div style={{
    height: '100%', position: 'relative', overflow: 'hidden',
    display: 'flex', flexDirection: 'column',
  }}>
    {/* Cinematic background */}
    <div style={{
      position: 'absolute', inset: 0,
      background: `
        radial-gradient(ellipse 80% 60% at 50% 30%, rgba(59,130,246,0.25), transparent 60%),
        radial-gradient(ellipse 70% 50% at 50% 90%, rgba(212,175,55,0.18), transparent 60%),
        linear-gradient(180deg, #0a1228 0%, #050811 60%, #000 100%)
      `,
    }}/>
    {/* Subtle grid */}
    <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: 0.06 }}>
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="#60A5FA" strokeWidth="0.5"/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid)"/>
    </svg>

    <div style={{ flex: 1, padding: '92px 28px 0', position: 'relative', display: 'flex', flexDirection: 'column' }}>
      {/* Logo */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center' }}>
        <BuiltDailyMark size={44}/>
        <div>
          <div style={{
            fontFamily: 'Sora', fontWeight: 800, fontSize: 22, letterSpacing: 1, color: '#fff',
            lineHeight: 1,
          }}>BUILT</div>
          <div style={{
            fontFamily: 'Sora', fontWeight: 800, fontSize: 22, letterSpacing: 1,
            background: 'linear-gradient(180deg, #60A5FA, #2563EB)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            lineHeight: 1, marginTop: -2,
          }}>DAILY</div>
        </div>
      </div>

      {/* Hero copy */}
      <div style={{ marginTop: 80, textAlign: 'center' }}>
        <div style={{
          fontFamily: 'Sora', fontWeight: 700, fontSize: 32, lineHeight: 1.15,
          color: '#fff', letterSpacing: -0.8,
        }}>
          Become who you<br/>were <span style={{
            background: 'linear-gradient(180deg, #60A5FA, #2563EB)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>built</span> to be.
        </div>
        <div style={{
          marginTop: 16, fontSize: 14.5, color: 'var(--text-mute)',
          lineHeight: 1.55, maxWidth: 320, margin: '16px auto 0',
        }}>
          A daily operating system for discipline, faith, family, and growth — guided by an AI coach that learns you.
        </div>
      </div>

      {/* Pillars row */}
      <div style={{
        marginTop: 36, display: 'flex', justifyContent: 'center', gap: 14,
        flexWrap: 'wrap', maxWidth: 320, marginLeft: 'auto', marginRight: 'auto',
      }}>
        {[
          { icon: 'heart', color: '#34D399' },
          { icon: 'star-of-david', color: '#D4AF37' },
          { icon: 'family', color: '#F472B6' },
          { icon: 'briefcase', color: '#60A5FA' },
          { icon: 'brain', color: '#A78BFA' },
          { icon: 'crown', color: '#D4AF37' },
        ].map((p, i) => (
          <div key={i} style={{
            width: 42, height: 42, borderRadius: 12,
            background: `${p.color}18`, border: `1px solid ${p.color}33`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            animation: `fade-up 0.6s ${i*0.08}s both`,
          }}>
            <Icon name={p.icon} size={18} color={p.color}/>
          </div>
        ))}
      </div>

      <div style={{ flex: 1 }}/>

      {/* CTA */}
      <div style={{ paddingBottom: 56 }}>
        <div onClick={onStart} style={{
          padding: '16px 24px', borderRadius: 100,
          background: 'linear-gradient(180deg, #60A5FA, #2563EB)',
          textAlign: 'center', cursor: 'pointer',
          fontFamily: 'Sora', fontWeight: 700, fontSize: 15, color: '#fff',
          letterSpacing: 0.4,
          boxShadow: '0 0 0 4px rgba(59,130,246,0.12), 0 12px 30px rgba(59,130,246,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        }}>
          Begin Your Build
          <Icon name="chevron-right" size={16} color="#fff" strokeWidth={2.4}/>
        </div>
        <div style={{
          marginTop: 14, textAlign: 'center',
          fontFamily: 'Sora', fontSize: 11, fontWeight: 600,
          color: 'var(--text-mute)', letterSpacing: 3,
        }}>ONE LIFE · BUILT DAILY</div>
        <div style={{
          marginTop: 4, textAlign: 'center',
          fontFamily: 'Frank Ruhl Libre', fontSize: 13, color: 'var(--gold)',
          letterSpacing: 1.2,
        }}>לְכָבוֹד שָׁמַיִם</div>
      </div>
    </div>
  </div>
);

const BuiltDailyMark = ({ size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48">
    <defs>
      <linearGradient id="bdm" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#60A5FA"/>
        <stop offset="100%" stopColor="#2563EB"/>
      </linearGradient>
    </defs>
    <path d="M10 6h18a10 10 0 010 20h-4 4a10 10 0 010 20H10z M10 6v40" fill="none" stroke="url(#bdm)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round"/>
    <path d="M30 26h-6m6-20l-4 4m4 36l-4-4" stroke="url(#bdm)" strokeWidth="3" strokeLinecap="round" fill="none"/>
  </svg>
);

// Habits screen
const HabitsScreen = ({ goBack, state, setState }) => {
  const all = [
    ...state.faithHabits.map((h, i) => ({ ...h, source: 'faith', sourceIndex: i, pillar: 'Faith', color: '#D4AF37' })),
    ...(state.pillarHabits?.health || PILLAR_DEFS.health.habits).map((h, i) => ({ ...h, source: 'health', sourceIndex: i, pillar: 'Health', color: '#34D399' })),
    ...(state.pillarHabits?.mindset || PILLAR_DEFS.mindset.habits).map((h, i) => ({ ...h, source: 'mindset', sourceIndex: i, pillar: 'Mindset', color: '#A78BFA' })),
    ...(state.pillarHabits?.business || PILLAR_DEFS.business.habits).slice(0, 4).map((h, i) => ({ ...h, source: 'business', sourceIndex: i, pillar: 'Business', color: '#60A5FA' })),
  ];
  const [filter, setFilter] = React.useState('All');
  const filters = ['All', 'Faith', 'Health', 'Mindset', 'Business'];
  const filtered = filter === 'All' ? all : all.filter(h => h.pillar === filter);
  const completed = filtered.filter(h => h.done).length;
  const toggleHabit = (h) => {
    setState(s => {
      if (h.source === 'faith') {
        const next = s.faithHabits.map((item, i) => i === h.sourceIndex ? { ...item, done: !item.done } : item);
        const nextScore = Math.round((next.filter(item => item.done).length / next.length) * 100);
        return {
          ...s,
          faithHabits: next,
          pillars: s.pillars.map(p => p.id === 'faith' ? { ...p, value: nextScore } : p),
        };
      }
      const list = s.pillarHabits?.[h.source] || PILLAR_DEFS[h.source].habits;
      const next = list.map((item, i) => i === h.sourceIndex ? { ...item, done: !item.done } : item);
      const nextScore = Math.round((next.filter(item => item.done).length / next.length) * 100);
      return {
        ...s,
        pillarHabits: { ...(s.pillarHabits || {}), [h.source]: next },
        pillars: s.pillars.map(p => p.id === h.source ? { ...p, value: nextScore } : p),
      };
    });
  };

  return (
    <div className="fade-in" style={{ paddingBottom: 110 }}>
      <AppBar title="Habits" sub={`${completed} of ${filtered.length} done today`} onBack={goBack}/>

      {/* Streak card */}
      <div style={{ padding: '8px 16px 0' }}>
        <Card style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 64, height: 64, borderRadius: 18,
              background: 'linear-gradient(180deg, rgba(251,146,60,0.25), rgba(251,146,60,0.08))',
              border: '1px solid rgba(251,146,60,0.4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 24px rgba(251,146,60,0.25)',
            }}>
              <Icon name="flame" size={30} color="#FB923C" strokeWidth={1.6}/>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 28, color: '#fff', letterSpacing: -0.6 }}>21 days</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-mute)', marginTop: 2 }}>Longest streak ever · Iron tier</div>
            </div>
            <div style={{
              padding: '5px 9px', borderRadius: 100, fontSize: 10.5,
              background: 'rgba(251,146,60,0.12)', color: '#FB923C',
              border: '1px solid rgba(251,146,60,0.3)', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase',
            }}>Tier 3</div>
          </div>
        </Card>
      </div>

      {/* Filter chips */}
      <div style={{ padding: '14px 16px 0', display: 'flex', gap: 8, overflowX: 'auto' }}>
        {filters.map(f => (
          <div key={f} onClick={() => setFilter(f)} style={{
            padding: '7px 14px', borderRadius: 100,
            background: filter === f ? 'rgba(59,130,246,0.18)' : 'rgba(255,255,255,0.03)',
            border: `1px solid ${filter === f ? 'rgba(96,165,250,0.45)' : 'rgba(255,255,255,0.08)'}`,
            color: filter === f ? 'var(--blue-2)' : 'var(--text-mute)',
            fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0,
          }}>{f}</div>
        ))}
      </div>

      {/* Habits list */}
      <div style={{ padding: '16px 16px 0' }}>
        <Card style={{ padding: '4px 16px' }}>
          {filtered.map((h, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <HabitRow label={h.label} time={h.time} done={h.done} hebrew={h.hebrew}
                  sub={h.pillar}
                  onToggle={() => {
                    toggleHabit(h);
                  }}
                />
              </div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
};

// Progress screen
const ProgressScreen = ({ goBack, state }) => {
  const [range, setRange] = React.useState('Week');
  return (
    <div className="fade-in" style={{ paddingBottom: 110 }}>
      <AppBar title="Progress" sub="Transformation analytics" onBack={goBack}/>

      {/* Range tabs */}
      <div style={{ padding: '8px 16px 0', display: 'flex', gap: 6 }}>
        {['Week','Month','Quarter','Year'].map(r => (
          <div key={r} onClick={() => setRange(r)} style={{
            flex: 1, padding: '8px 0', textAlign: 'center', borderRadius: 10,
            background: range === r ? 'rgba(59,130,246,0.16)' : 'rgba(255,255,255,0.03)',
            border: `1px solid ${range === r ? 'rgba(96,165,250,0.45)' : 'rgba(255,255,255,0.08)'}`,
            color: range === r ? 'var(--blue-2)' : 'var(--text-mute)',
            fontSize: 12, fontWeight: 600, cursor: 'pointer',
          }}>{r}</div>
        ))}
      </div>

      {/* Score chart */}
      <div style={{ padding: '14px 16px 0' }}>
        <Card style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-mute)', letterSpacing: 1.4, textTransform: 'uppercase', fontWeight: 600 }}>Avg Built Daily</div>
              <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 32, color: '#fff', marginTop: 4, letterSpacing: -0.8 }}>
                82.4 <span style={{ fontSize: 14, color: 'var(--green)', fontWeight: 600 }}>+6.2</span>
              </div>
            </div>
            <div style={{
              padding: '5px 10px', borderRadius: 100, fontSize: 11,
              background: 'rgba(52,211,153,0.12)', color: 'var(--green)',
              border: '1px solid rgba(52,211,153,0.3)', fontWeight: 700, letterSpacing: 1,
            }}>BEST WEEK</div>
          </div>
          <ScoreChart/>
        </Card>
      </div>

      {/* Pillar breakdown */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Pillar Performance"/>
        <Card style={{ padding: '8px 14px' }}>
          {state.pillars.map(p => (
            <PillarRow key={p.id} icon={p.icon} name={p.name} value={p.value} color={p.color}/>
          ))}
        </Card>
      </div>

      {/* Milestones */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Recent Milestones"/>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Milestone icon="flame" color="#FB923C" title="21 day streak unlocked" sub="Iron Tier reached"/>
          <Milestone icon="briefcase" color="#60A5FA" title="$14.2K month-to-date" sub="58% above target"/>
          <Milestone icon="book" color="#D4AF37" title="Finished Mesilat Yesharim" sub="Started 32 days ago"/>
          <Milestone icon="moon" color="#A78BFA" title="14 nights · 7+ hours sleep" sub="Best stretch this year"/>
        </div>
      </div>
    </div>
  );
};

const Milestone = ({ icon, color, title, sub }) => (
  <div style={{
    padding: 14, borderRadius: 14,
    background: 'rgba(255,255,255,0.025)',
    border: '1px solid rgba(255,255,255,0.06)',
    display: 'flex', alignItems: 'center', gap: 12,
  }}>
    <div style={{
      width: 36, height: 36, borderRadius: 10,
      background: `${color}18`, border: `1px solid ${color}33`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <Icon name={icon} size={17} color={color}/>
    </div>
    <div style={{ flex: 1 }}>
      <div style={{ fontFamily: 'Sora', fontWeight: 600, fontSize: 13.5, color: '#fff' }}>{title}</div>
      <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 2 }}>{sub}</div>
    </div>
  </div>
);

const ScoreChart = () => {
  // simple area chart, 30 points
  const points = [62,66,64,71,68,74,72,78,74,80,75,82,80,84,79,86,83,88,85,86,84,90,87,85,89,86,88,84,86,86];
  const w = 320, h = 110, max = 100, min = 50;
  const px = (i) => (i / (points.length - 1)) * w;
  const py = (v) => h - ((v - min) / (max - min)) * h;
  const path = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
  const area = path + ` L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h+10}`} width="100%" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="sc-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.5"/>
          <stop offset="100%" stopColor="#60A5FA" stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={area} fill="url(#sc-area)"/>
      <path d={path} fill="none" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      {/* last point */}
      <circle cx={px(points.length-1)} cy={py(points[points.length-1])} r="4" fill="#60A5FA"/>
      <circle cx={px(points.length-1)} cy={py(points[points.length-1])} r="8" fill="#60A5FA" opacity="0.25"/>
    </svg>
  );
};

// Community screen
const CommunityScreen = ({ goBack }) => (
  <div className="fade-in" style={{ paddingBottom: 110 }}>
    <AppBar title="Brotherhood" sub="Daily wins · accountability" onBack={goBack}/>

    {/* Active challenge */}
    <div style={{ padding: '8px 16px 0' }}>
      <Card glow style={{
        padding: 16,
        background: 'linear-gradient(135deg, rgba(212,175,55,0.10), rgba(59,130,246,0.06))',
        border: '1px solid rgba(212,175,55,0.25)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
          <Icon name="crown" size={13} color="var(--gold)"/>
          <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 11, letterSpacing: 1.4, color: 'var(--gold)', textTransform: 'uppercase' }}>Active Challenge</div>
        </div>
        <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 18, color: '#fff' }}>40 Days · Iron Discipline</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-mute)', marginTop: 4 }}>Day 21 of 40 · 4 brothers in your circle</div>
        <div style={{ marginTop: 12 }}><PillBar value={52.5} color="#D4AF37"/></div>
      </Card>
    </div>

    {/* Leaderboard */}
    <div style={{ padding: '20px 16px 0' }}>
      <SectionHeader title="Your Circle · This Week"/>
      <Card style={{ padding: '4px 16px' }}>
        {[
          { rank: 1, name: 'Mendel R.', score: 92, you: false },
          { rank: 2, name: 'You', score: 86, you: true },
          { rank: 3, name: 'Avi G.', score: 84, you: false },
          { rank: 4, name: 'Yaakov L.', score: 81, you: false },
          { rank: 5, name: 'Shmuel B.', score: 76, you: false },
        ].map((r, i, arr) => (
          <div key={i} style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0',
            borderBottom: i < arr.length-1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
          }}>
            <div style={{
              width: 26, height: 26, borderRadius: '50%',
              background: r.rank === 1 ? 'linear-gradient(180deg, #E8C570, #B8860B)'
                : r.rank === 2 ? 'rgba(192,192,192,0.2)'
                : 'rgba(255,255,255,0.05)',
              border: r.you ? '1.5px solid var(--blue-2)' : '1px solid rgba(255,255,255,0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700, color: r.rank === 1 ? '#000' : '#fff',
            }}>{r.rank}</div>
            <div style={{
              flex: 1, fontFamily: 'Sora', fontWeight: r.you ? 700 : 500, fontSize: 14,
              color: r.you ? 'var(--blue-2)' : '#fff',
            }}>{r.name}{r.you && ' · you'}</div>
            <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 14, color: '#fff' }}>{r.score}</div>
          </div>
        ))}
      </Card>
    </div>

    {/* Daily wins feed */}
    <div style={{ padding: '20px 16px 0' }}>
      <SectionHeader title="Daily Wins" action="Share yours"/>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <FeedCard name="Mendel R." time="2h" win="Closed a $48K deal — and made it home for dinner. Both matter." pillar="Business" color="#60A5FA"/>
        <FeedCard name="Avi G." time="5h" win="Finished Mishna Berura siman 70. 6 months of daily learning." pillar="Faith" color="#D4AF37"/>
        <FeedCard name="Yaakov L." time="8h" win="60 days workout streak. My kids see me show up. That's the whole point." pillar="Health" color="#34D399"/>
      </div>
    </div>
  </div>
);

const FeedCard = ({ name, time, win, pillar, color }) => (
  <Card style={{ padding: 14 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
      <div style={{
        width: 30, height: 30, borderRadius: '50%',
        background: `linear-gradient(135deg, ${color}, ${color}88)`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 11, fontWeight: 700, color: '#fff',
      }}>{name[0]}</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: 'Sora', fontWeight: 600, fontSize: 13, color: '#fff' }}>{name}</div>
        <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{time} ago · {pillar}</div>
      </div>
      <div style={{
        padding: '3px 8px', borderRadius: 100, fontSize: 10,
        background: `${color}18`, color, border: `1px solid ${color}33`,
        fontWeight: 600, letterSpacing: 0.4,
      }}>+{Math.floor(Math.random() * 8 + 4)}</div>
    </div>
    <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>{win}</div>
  </Card>
);

window.WelcomeScreen = WelcomeScreen;
window.HabitsScreen = HabitsScreen;
window.ProgressScreen = ProgressScreen;
window.CommunityScreen = CommunityScreen;
window.BuiltDailyMark = BuiltDailyMark;
