// AI Coach chat screen

const COACH_PERSONALITIES = [
  { id: 'tough', name: 'Tough Coach', sub: '"Stop negotiating with weakness."', icon: 'lightning', color: '#F87171' },
  { id: 'wisdom', name: 'Wisdom Mentor', sub: '"Small disciplines, powerful futures."', icon: 'leaf', color: '#A78BFA' },
  { id: 'faith', name: 'Faith Mentor', sub: '"Lead with strength and emunah."', icon: 'star-of-david', color: '#D4AF37' },
  { id: 'elite', name: 'Elite Performance', sub: '"Operate like the top 1%."', icon: 'crown', color: '#60A5FA' },
];

const SEED_MESSAGES = [
  { from: 'coach', text: "Boker tov, David. Your score is 86 — top 12% of your year so far. But your family pillar dropped to 70 this week. Tonight is Shabbat. Be there fully — it matters more than the deal." },
  { from: 'user', text: "I've got a 7 PM call I'm trying to move." },
  { from: 'coach', text: "Move it. Friday family time is the foundation everything else stands on. I drafted a reschedule message — want me to send it for you?" },
];

const SUGGESTIONS = [
  'Plan my Shabbat prep',
  'Why did I miss workouts this week?',
  'How do I build a 90-day Q3 plan?',
  'Pep talk before sales calls',
];

const CoachScreen = ({ goBack, state, setState, faithMode = 'jewish' }) => {
  const M = (window.FAITH_MODES && window.FAITH_MODES[faithMode]) || window.FAITH_MODES.jewish;
  const SEED = [
    { from: 'coach', text: M.coachIntro },
    { from: 'user', text: "I've got a 7 PM call I'm trying to move." },
    { from: 'coach', text: faithMode === 'none'
      ? "Move it. Friday family time is non-negotiable. I drafted the reschedule — send it?"
      : faithMode === 'christian'
      ? "Move it. Family is the ground God built you to lead. I drafted the reschedule — send it?"
      : faithMode === 'general'
      ? "Move it. The work that matters most is the people across the table. I drafted the reschedule — send it?"
      : "Move it. Friday family time is the foundation everything else stands on. I drafted a reschedule message — want me to send it for you?" },
  ];
  const [messages, setMessages] = React.useState(state.coachMessages?.length ? state.coachMessages : SEED);
  const [input, setInput] = React.useState('');
  const [typing, setTyping] = React.useState(false);
  const [personality, setPersonality] = React.useState(state.coachPersonality || 'faith');
  const scrollRef = React.useRef(null);

  React.useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, typing]);

  React.useEffect(() => {
    if (!state.coachMessages?.length) {
      setState(s => ({ ...s, coachMessages: SEED }));
    }
    // eslint-disable-next-line
  }, []);

  const send = (text) => {
    if (!text.trim()) return;
    const userMessage = { id: `local-${Date.now()}`, from: 'user', text };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setState(s => ({ ...s, coachMessages: nextMessages }));
    setInput('');
    setTyping(true);
    fetch('/api/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: text, personality, faithMode }),
    })
      .then(r => r.ok ? r.json() : Promise.reject(new Error('Coach unavailable')))
      .then(data => {
        const coachMessage = { id: `coach-${Date.now()}`, from: 'coach', text: data.reply };
        const updated = [...nextMessages, coachMessage];
        setMessages(updated);
        setState(s => ({ ...s, coachMessages: updated }));
      })
      .catch(() => {
        const fallback = { id: `coach-${Date.now()}`, from: 'coach', text: M.coachReply };
        const updated = [...nextMessages, fallback];
        setMessages(updated);
        setState(s => ({ ...s, coachMessages: updated }));
      })
      .finally(() => setTyping(false));
  };

  const current = COACH_PERSONALITIES.find(p => p.id === personality);

  return (
    <div className="fade-in" style={{
      display: 'flex', flexDirection: 'column', height: '100%',
    }}>
      <AppBar
        title="AI Coach"
        sub={current.name + ' · learning your patterns'}
        onBack={goBack}
        right={<div style={{
          padding: '5px 10px', borderRadius: 100, fontSize: 10,
          background: `${current.color}22`, color: current.color, border: `1px solid ${current.color}55`,
          fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase',
          display: 'flex', alignItems: 'center', gap: 5,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: current.color, boxShadow: `0 0 6px ${current.color}` }}/>
          ACTIVE
        </div>}
      />

      {/* Personality picker */}
      <div style={{
        padding: '4px 16px 8px',
        display: 'flex', gap: 8, overflowX: 'auto',
      }}>
        {COACH_PERSONALITIES.map(p => (
          <div key={p.id} onClick={() => {
            setPersonality(p.id);
            setState(s => ({ ...s, coachPersonality: p.id }));
          }} style={{
            padding: '7px 12px', borderRadius: 100,
            background: personality === p.id ? `${p.color}22` : 'rgba(255,255,255,0.03)',
            border: `1px solid ${personality === p.id ? p.color + '66' : 'rgba(255,255,255,0.08)'}`,
            display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
            cursor: 'pointer', fontSize: 12, fontWeight: 600,
            color: personality === p.id ? p.color : 'var(--text-mute)',
          }}>
            <Icon name={p.icon} size={13} color={personality === p.id ? p.color : 'var(--text-mute)'}/>
            {p.name}
          </div>
        ))}
      </div>

      {/* Messages */}
      <div ref={scrollRef} style={{
        flex: 1, overflowY: 'auto',
        padding: '12px 16px 16px',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {messages.map((m, i) => (
          <Message key={i} {...m} color={current.color}/>
        ))}
        {typing && <TypingDots color={current.color}/>}

        {/* Suggestion chips */}
        <div style={{ marginTop: 8 }}>
          <div style={{
            fontSize: 10, color: 'var(--text-dim)', letterSpacing: 1.4,
            textTransform: 'uppercase', fontWeight: 600, marginBottom: 8,
          }}>Try asking</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {SUGGESTIONS.map(s => (
              <div key={s} onClick={() => send(s)} style={{
                padding: '10px 14px', borderRadius: 12,
                background: 'rgba(255,255,255,0.025)',
                border: '1px solid rgba(255,255,255,0.06)',
                fontSize: 13, color: 'var(--text)', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 10,
              }}>
                <Icon name="sparkles" size={13} color={current.color}/>
                {s}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Input */}
      <div style={{
        padding: '8px 12px 90px', position: 'sticky', bottom: 0,
        background: 'linear-gradient(180deg, transparent, rgba(5,7,13,0.95) 30%)',
      }}>
        <div style={{
          display: 'flex', gap: 8, alignItems: 'center',
          padding: '6px 6px 6px 14px', borderRadius: 100,
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.08)',
        }}>
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && send(input)}
            placeholder="Ask your coach..."
            style={{
              flex: 1, background: 'transparent', border: 'none', outline: 'none',
              color: '#fff', fontSize: 14, fontFamily: 'Manrope',
              padding: '6px 0',
            }}
          />
          <div style={{
            width: 34, height: 34, borderRadius: '50%',
            background: 'rgba(255,255,255,0.06)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
          }}>
            <Icon name="mic" size={15} color="var(--text-mute)"/>
          </div>
          <div onClick={() => send(input)} style={{
            width: 38, height: 38, borderRadius: '50%',
            background: 'linear-gradient(180deg, #60A5FA, #2563EB)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 0 12px rgba(59,130,246,0.4)',
          }}>
            <Icon name="send" size={15} color="#fff" strokeWidth={2}/>
          </div>
        </div>
      </div>
    </div>
  );
};

const Message = ({ from, text, color = '#3B82F6' }) => {
  const isUser = from === 'user';
  return (
    <div style={{
      display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start',
      gap: 8, alignItems: 'flex-start',
    }} className="fade-up">
      {!isUser && (
        <div style={{
          width: 28, height: 28, borderRadius: 8, flexShrink: 0,
          background: `linear-gradient(135deg, ${color}, ${color}88)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: `0 0 12px ${color}55`,
        }}>
          <Icon name="sparkles" size={14} color="#fff" strokeWidth={2}/>
        </div>
      )}
      <div style={{
        maxWidth: '78%', padding: '10px 14px',
        borderRadius: isUser ? '18px 18px 6px 18px' : '6px 18px 18px 18px',
        background: isUser
          ? 'linear-gradient(180deg, #3B82F6, #2563EB)'
          : 'rgba(255,255,255,0.04)',
        border: isUser ? 'none' : '1px solid rgba(255,255,255,0.07)',
        fontSize: 13.5, lineHeight: 1.5, color: '#fff',
        boxShadow: isUser ? '0 0 16px rgba(59,130,246,0.3)' : 'none',
      }}>{text}</div>
    </div>
  );
};

const TypingDots = ({ color }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 36 }}>
    <div style={{ display: 'flex', gap: 4 }}>
      {[0,1,2].map(i => (
        <div key={i} style={{
          width: 6, height: 6, borderRadius: '50%', background: color,
          animation: `bounce 1.2s ease infinite`,
          animationDelay: `${i * 0.15}s`,
          opacity: 0.7,
        }}/>
      ))}
    </div>
    <style>{`@keyframes bounce { 0%, 80%, 100% { transform: scale(0.6); opacity: 0.5; } 40% { transform: scale(1); opacity: 1; } }`}</style>
  </div>
);

window.CoachScreen = CoachScreen;
window.COACH_PERSONALITIES = COACH_PERSONALITIES;
