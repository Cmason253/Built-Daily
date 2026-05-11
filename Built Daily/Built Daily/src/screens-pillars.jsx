// Pillar dashboards (Health, Business, Family, Mindset, Wealth)

const PILLAR_DEFS = {
  health: {
    name: 'Health', color: '#34D399', icon: 'heart',
    tagline: 'Strong body. More energy. Better avodah.',
    metrics: [
      { icon: 'shoe', label: 'Steps', value: '7,842' },
      { icon: 'moon', label: 'Sleep', value: '7h 23m' },
      { icon: 'flame', label: 'Calories', value: '1,842' },
      { icon: 'water', label: 'Water', value: '64 oz' },
    ],
    habits: [
      { label: 'Workout · Push day', time: '6:00 AM', done: true },
      { label: '10K steps', time: 'all-day', done: true },
      { label: 'Drink 80oz water', done: true },
      { label: 'Eat clean (3 meals)', done: true },
      { label: 'Supplements', done: true },
      { label: 'Stretch / mobility', done: false },
    ],
    insight: 'Your sleep dropped 38min vs last week. Move bedtime to 10:30 to recover energy by Monday.',
  },
  business: {
    name: 'Business', color: '#60A5FA', icon: 'briefcase',
    tagline: 'Build today. Impact tomorrow.',
    metrics: [
      { icon: 'dollar', label: 'Revenue', value: '$14.2K' },
      { icon: 'phone', label: 'Calls', value: '27' },
      { icon: 'users', label: 'Meetings', value: '3' },
      { icon: 'target', label: 'Pipeline', value: '$48K' },
    ],
    habits: [
      { label: 'Sales calls (5)', done: true },
      { label: 'Follow ups (8)', done: true },
      { label: 'Proposals sent', done: true },
      { label: 'Social media post', done: true },
      { label: 'Learn / read · 30 min', done: true },
      { label: 'Plan tomorrow', done: false },
      { label: 'Track metrics', done: false },
    ],
    insight: 'Your closing rate is 2.4× higher Tue–Thu. Block calls there. Move admin to Friday.',
  },
  family: {
    name: 'Family', color: '#F472B6', icon: 'family',
    tagline: 'Lead with love. Build their future.',
    metrics: [
      { icon: 'clock', label: 'Quality Time', value: '2h 15m' },
      { icon: 'star-of-david', label: 'Activities', value: '3' },
      { icon: 'heart', label: 'Gratitude', value: '1' },
      { icon: 'phone', label: 'Calls', value: '2' },
    ],
    habits: [
      { label: 'Family dinner · phones away', time: '7:00 PM', done: true },
      { label: 'No phone time (1h)', done: true },
      { label: 'Kids activity together', done: true },
      { label: 'Time with spouse', done: true },
      { label: 'Call parents', done: true },
      { label: 'Gratitude note to family', done: false },
    ],
    insight: 'You skip family dinner most often on Thursdays. Block 7–8 PM tonight — show up fully present.',
  },
  mindset: {
    name: 'Mindset', color: '#A78BFA', icon: 'brain',
    tagline: 'Stronger mind. Stronger life.',
    metrics: [
      { icon: 'meditate', label: 'Meditation', value: '10 min' },
      { icon: 'book', label: 'Reading', value: '15 pages' },
      { icon: 'leaf', label: 'Journal', value: '1' },
      { icon: 'eye', label: 'Focus', value: '4h 12m' },
    ],
    habits: [
      { label: 'Meditation / breathwork', time: '6:30 AM', done: true },
      { label: 'Reading · 15 pages', done: true },
      { label: 'Journal entry', done: true },
      { label: 'Affirmations', done: true },
      { label: 'Learn something new', done: false },
      { label: 'No negativity / complaints', done: false },
    ],
    insight: 'Your focus peaks 7–11 AM. Move deep work there. Save admin and DMs for after lunch.',
  },
  wealth: {
    name: 'Wealth', color: '#D4AF37', icon: 'crown',
    tagline: 'Manage well. Multiply more.',
    metrics: [
      { icon: 'dollar', label: 'Saved', value: '$2,600' },
      { icon: 'trending', label: 'Invested', value: '$12.4K' },
      { icon: 'target', label: 'Credit', value: '720' },
      { icon: 'lightning', label: 'Side Inc.', value: '$840' },
    ],
    habits: [
      { label: 'Track expenses', done: true },
      { label: 'Invest contribution', done: true },
      { label: 'Side income action', done: true },
      { label: 'Budget review', done: true },
      { label: 'Debt payoff action', done: true },
      { label: 'Net worth check', done: false },
    ],
    insight: 'You\'re 14% ahead on savings this quarter. Redirect $200/mo into the Roth — your future self thanks you.',
  },
  faith: null, // handled by FaithScreen
};

const PillarScreen = ({ pillarId, goBack, openCoach, state, setState }) => {
  const def = PILLAR_DEFS[pillarId];
  const habits = state.pillarHabits?.[pillarId] || def.habits;
  const completed = habits.filter(h => h.done).length;
  const score = Math.round((completed / habits.length) * 100);
  const updateHabit = (index) => {
    setState(s => {
      const list = s.pillarHabits?.[pillarId] || def.habits;
      const next = list.map((h, i) => i === index ? { ...h, done: !h.done } : h);
      const nextScore = Math.round((next.filter(h => h.done).length / next.length) * 100);
      return {
        ...s,
        pillarHabits: { ...(s.pillarHabits || {}), [pillarId]: next },
        pillars: s.pillars.map(p => p.id === pillarId ? { ...p, value: nextScore } : p),
      };
    });
  };

  return (
    <div className="fade-in" style={{ paddingBottom: 110 }}>
      <AppBar title={def.name} sub={def.tagline} onBack={goBack}/>

      {/* Score header */}
      <div style={{ padding: '8px 16px 0' }}>
        <Card style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <ScoreRing score={score} size={104} stroke={8} color={def.color}/>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 10, letterSpacing: 1.6, color: 'var(--text-mute)', textTransform: 'uppercase', fontWeight: 600 }}>
                {def.name} Score
              </div>
              <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 18, color: '#fff', marginTop: 4 }}>
                {completed} of {habits.length} done
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-mute)', marginTop: 4, lineHeight: 1.5 }}>
                {def.tagline}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Metrics grid */}
      <div style={{ padding: '14px 16px 0' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {def.metrics.map(m => (
            <div key={m.label} style={{
              padding: '12px 14px', borderRadius: 12,
              background: 'rgba(255,255,255,0.025)',
              border: '1px solid rgba(255,255,255,0.06)',
              display: 'flex', alignItems: 'center', gap: 10,
            }}>
              <Icon name={m.icon} size={18} color={def.color}/>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 16, color: '#fff' }}>{m.value}</div>
                <div style={{ fontSize: 10.5, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: 1 }}>{m.label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* AI insight */}
      <div style={{ padding: '20px 16px 0' }}>
        <Card style={{
          padding: 16,
          background: `linear-gradient(135deg, ${def.color}15, ${def.color}05)`,
          border: `1px solid ${def.color}33`,
        }} onClick={openCoach}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 10,
              background: `${def.color}25`, border: `1px solid ${def.color}55`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <Icon name="sparkles" size={15} color={def.color}/>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 11, letterSpacing: 1.4, color: def.color, textTransform: 'uppercase' }}>
                Coach insight
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text)', marginTop: 6, lineHeight: 1.55 }}>
                "{def.insight}"
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Habit list */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Today's Habits" action={`${completed}/${habits.length}`}/>
        <Card style={{ padding: '4px 16px' }}>
          {habits.map((h, i) => (
            <HabitRow key={i} label={h.label} time={h.time} done={h.done}
              onToggle={() => {
                updateHabit(i);
              }}
            />
          ))}
        </Card>
      </div>

      {/* Weekly trend */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="7-Day Trend" action="View full"/>
        <Card style={{ padding: '14px 16px' }}>
          <WeekTrend color={def.color}/>
        </Card>
      </div>
    </div>
  );
};

const WeekTrend = ({ color = '#3B82F6' }) => {
  const days = ['M','T','W','T','F','S','S'];
  const vals = [62, 78, 70, 88, 72, 84, 86];
  const max = 100;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 110 }}>
      {vals.map((v, i) => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%' }}>
          <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end' }}>
            <div style={{
              width: '100%', height: `${(v/max)*100}%`,
              background: i === vals.length - 1
                ? `linear-gradient(180deg, ${color}, ${color}88)`
                : `linear-gradient(180deg, ${color}55, ${color}22)`,
              borderRadius: 6,
              boxShadow: i === vals.length - 1 ? `0 0 12px ${color}66` : 'none',
              transition: 'all 0.6s',
            }}/>
          </div>
          <div style={{ fontSize: 10, color: i === vals.length - 1 ? color : 'var(--text-dim)', fontWeight: 600 }}>{days[i]}</div>
        </div>
      ))}
    </div>
  );
};

window.PillarScreen = PillarScreen;
window.PILLAR_DEFS = PILLAR_DEFS;
