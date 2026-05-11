// Reusable atoms: ScoreRing, Card, PillBar, HabitRow, Chip, etc.

const Card = ({ children, style, glow, onClick, accent, ...rest }) => (
  <div onClick={onClick} style={{
    background: 'linear-gradient(180deg, rgba(255,255,255,0.025), rgba(255,255,255,0.005))',
    border: '1px solid rgba(255,255,255,0.07)',
    borderRadius: 18,
    padding: 16,
    position: 'relative',
    overflow: 'hidden',
    backdropFilter: 'blur(8px)',
    boxShadow: glow ? '0 0 0 1px rgba(59,130,246,0.25), 0 12px 40px rgba(59,130,246,0.15)' : '0 1px 0 rgba(255,255,255,0.04) inset',
    cursor: onClick ? 'pointer' : 'default',
    ...style,
  }} {...rest}>
    {accent && (
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: `radial-gradient(400px 200px at 100% 0%, ${accent}, transparent 60%)`,
        opacity: 0.5,
      }}/>
    )}
    <div style={{ position: 'relative' }}>{children}</div>
  </div>
);

const ScoreRing = ({ score = 86, size = 120, stroke = 9, label, sub, color = '#3B82F6', glowColor }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (score / 100) * c;
  const g = glowColor || color;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id={`g-${color}-${size}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="1"/>
            <stop offset="100%" stopColor={color} stopOpacity="0.6"/>
          </linearGradient>
          <filter id={`glow-${color}-${size}`}>
            <feGaussianBlur stdDeviation="3.5" result="b"/>
            <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
        <circle cx={size/2} cy={size/2} r={r} stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} fill="none"/>
        <circle cx={size/2} cy={size/2} r={r}
          stroke={`url(#g-${color}-${size})`}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={off}
          filter={`url(#glow-${color}-${size})`}
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.2,0.8,0.2,1)' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <div style={{
          fontFamily: 'Sora', fontWeight: 700, fontSize: size * 0.32,
          letterSpacing: -1, lineHeight: 1, color: '#fff',
        }}>{score}</div>
        <div style={{
          fontFamily: 'Manrope', fontSize: 10, color: 'var(--text-mute)',
          letterSpacing: 1.2, marginTop: 2,
        }}>/100</div>
      </div>
    </div>
  );
};

const PillBar = ({ value = 80, color = '#3B82F6', height = 6 }) => (
  <div style={{
    width: '100%', height, borderRadius: height,
    background: 'rgba(255,255,255,0.06)', overflow: 'hidden',
  }}>
    <div style={{
      width: `${value}%`, height: '100%',
      background: `linear-gradient(90deg, ${color}, ${color}AA)`,
      boxShadow: `0 0 12px ${color}55`,
      borderRadius: height,
      transition: 'width 1.2s cubic-bezier(0.2,0.8,0.2,1)',
    }}/>
  </div>
);

const PillarRow = ({ icon, name, value, color = '#3B82F6', onClick }) => (
  <div onClick={onClick} style={{
    display: 'grid', gridTemplateColumns: 'auto 80px 1fr 36px',
    alignItems: 'center', gap: 10, padding: '8px 0',
    cursor: onClick ? 'pointer' : 'default',
  }}>
    <div style={{
      width: 28, height: 28, borderRadius: 8,
      background: `${color}22`, color,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: `1px solid ${color}33`,
    }}>
      <Icon name={icon} size={15} color={color}/>
    </div>
    <div style={{ fontFamily: 'Sora', fontWeight: 500, fontSize: 14 }}>{name}</div>
    <PillBar value={value} color={color}/>
    <div style={{
      fontFamily: 'Sora', fontWeight: 600, fontSize: 13, textAlign: 'right',
      color: '#fff',
    }}>{value}</div>
  </div>
);

const HabitRow = ({ label, time, done, onToggle, sub, hebrew }) => (
  <div onClick={onToggle} style={{
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '12px 0', cursor: 'pointer',
    borderBottom: '1px solid rgba(255,255,255,0.05)',
  }}>
    <div style={{
      width: 22, height: 22, borderRadius: '50%',
      border: done ? '2px solid #3B82F6' : '1.5px solid rgba(255,255,255,0.25)',
      background: done ? '#3B82F6' : 'transparent',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      transition: 'all 0.2s',
      boxShadow: done ? '0 0 16px rgba(59,130,246,0.5)' : 'none',
      flexShrink: 0,
    }}>
      {done && <svg width="11" height="11" viewBox="0 0 11 11"><path d="M2 5.5L4.5 8 9 3" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>}
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{
        fontFamily: 'Manrope', fontWeight: 500, fontSize: 15,
        color: done ? 'var(--text-mute)' : 'var(--text)',
        textDecorationLine: done ? 'line-through' : 'none',
        textDecorationColor: 'rgba(255,255,255,0.25)',
      }}>{label}</div>
      {sub && <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2 }}>{sub}</div>}
    </div>
    {hebrew && <div style={{ fontFamily: 'Frank Ruhl Libre', fontSize: 16, color: 'var(--gold)', opacity: 0.85 }}>{hebrew}</div>}
    {time && <div style={{ fontFamily: 'JetBrains Mono', fontSize: 11, color: 'var(--text-dim)' }}>{time}</div>}
  </div>
);

const StatChip = ({ icon, label, value, color = '#3B82F6' }) => (
  <div style={{
    flex: 1, padding: '12px 10px', borderRadius: 14,
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.06)',
    display: 'flex', flexDirection: 'column', gap: 4,
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <Icon name={icon} size={14} color={color}/>
      <div style={{ fontFamily: 'Sora', fontWeight: 600, fontSize: 14, color: '#fff' }}>{value}</div>
    </div>
    <div style={{ fontSize: 10.5, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: 1 }}>{label}</div>
  </div>
);

const SectionHeader = ({ title, action, onAction }) => (
  <div style={{
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    margin: '4px 0 10px', padding: '0 4px',
  }}>
    <div style={{
      fontFamily: 'Sora', fontWeight: 600, fontSize: 11,
      letterSpacing: 1.6, color: 'var(--text-mute)',
      textTransform: 'uppercase',
    }}>{title}</div>
    {action && (
      <div onClick={onAction} style={{
        fontSize: 12, color: 'var(--blue-2)', fontWeight: 600, cursor: 'pointer',
      }}>{action}</div>
    )}
  </div>
);

// Top app bar inside the screen (custom — replaces IOSNavBar)
const AppBar = ({ left, title, sub, right, onBack, hebrewBadge }) => (
  <div style={{
    paddingTop: 56, padding: '56px 18px 8px',
    display: 'flex', alignItems: 'center', gap: 12,
  }}>
    {onBack ? (
      <div onClick={onBack} style={{
        width: 38, height: 38, borderRadius: 12,
        background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
      }}>
        <Icon name="chevron-left" size={18} color="#EAF1FF"/>
      </div>
    ) : (left || <div style={{
      width: 38, height: 38, borderRadius: 12,
      background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
    }}><Icon name="menu" size={18} color="#EAF1FF"/></div>)}
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{
        fontFamily: 'Sora', fontWeight: 700, fontSize: 18, lineHeight: 1.1,
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span>{title}</span>
        {hebrewBadge && <Icon name="star-of-david" size={14} color="var(--gold)"/>}
      </div>
      {sub && <div style={{ fontSize: 12.5, color: 'var(--text-mute)', marginTop: 2 }}>{sub}</div>}
    </div>
    {right || (
      <div style={{
        position: 'relative',
        width: 38, height: 38, borderRadius: 12,
        background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
      }}>
        <Icon name="bell" size={17} color="#EAF1FF"/>
        <div style={{
          position: 'absolute', top: 7, right: 8,
          width: 7, height: 7, borderRadius: '50%',
          background: 'var(--blue-2)', boxShadow: '0 0 8px rgba(96,165,250,0.8)',
        }}/>
      </div>
    )}
  </div>
);

// Bottom nav
const BottomNav = ({ active, onChange }) => {
  const items = [
    { id: 'home', icon: 'home', label: 'Home' },
    { id: 'habits', icon: 'check-circle', label: 'Habits' },
    { id: 'progress', icon: 'chart', label: 'Progress' },
    { id: 'coach', icon: 'sparkles', label: 'Coach' },
    { id: 'community', icon: 'users', label: 'Community' },
  ];
  return (
    <div style={{
      position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 30,
      paddingBottom: 28, paddingTop: 10,
      background: 'linear-gradient(180deg, transparent, rgba(5,7,13,0.85) 30%, rgba(5,7,13,0.95))',
      backdropFilter: 'blur(20px)',
      borderTop: '1px solid rgba(255,255,255,0.06)',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-around',
        padding: '0 8px', position: 'relative',
      }}>
        {items.slice(0,2).map(it => (
          <NavItem key={it.id} {...it} active={active === it.id} onClick={() => onChange(it.id)}/>
        ))}
        {/* center FAB */}
        <div onClick={() => onChange('add')} style={{
          width: 50, height: 50, borderRadius: '50%',
          background: 'linear-gradient(180deg, #60A5FA, #2563EB)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 0 4px rgba(59,130,246,0.12), 0 8px 24px rgba(59,130,246,0.5)',
          cursor: 'pointer',
          marginTop: -8,
        }}>
          <Icon name="plus" size={24} color="#fff" strokeWidth={2.4}/>
        </div>
        {items.slice(2).map(it => (
          <NavItem key={it.id} {...it} active={active === it.id} onClick={() => onChange(it.id)}/>
        ))}
      </div>
    </div>
  );
};

const NavItem = ({ icon, label, active, onClick }) => (
  <div onClick={onClick} style={{
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
    padding: '4px 8px', cursor: 'pointer', minWidth: 50,
  }}>
    <Icon name={icon} size={20} color={active ? 'var(--blue-2)' : 'var(--text-dim)'} strokeWidth={active ? 2 : 1.7}/>
    <div style={{
      fontSize: 10, fontWeight: 600,
      color: active ? 'var(--blue-2)' : 'var(--text-dim)',
      letterSpacing: 0.2,
    }}>{label}</div>
  </div>
);

const HebrewBlessing = ({ text, en, source }) => (
  <div style={{
    padding: '16px 18px', borderRadius: 16,
    background: 'linear-gradient(180deg, rgba(212,175,55,0.06), rgba(212,175,55,0.02))',
    border: '1px solid rgba(212,175,55,0.18)',
  }}>
    <div style={{
      fontFamily: 'Frank Ruhl Libre', fontSize: 22, fontWeight: 500,
      color: 'var(--gold-2)', textAlign: 'right', direction: 'rtl',
      letterSpacing: 0.5, lineHeight: 1.4,
    }}>{text}</div>
    {en && <div style={{
      fontSize: 13, color: 'var(--text)', marginTop: 8,
      fontStyle: 'italic', lineHeight: 1.45,
    }}>"{en}"</div>}
    {source && <div style={{
      fontSize: 10.5, color: 'var(--gold)', marginTop: 6,
      letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 600,
    }}>{source}</div>}
  </div>
);

const QuoteCard = ({ text, source }) => (
  <Card style={{ padding: '18px 18px' }}>
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
      <div style={{
        fontFamily: 'Sora', fontSize: 28, fontWeight: 700,
        color: 'var(--blue-2)', lineHeight: 0.6, marginTop: 6,
      }}>"</div>
      <div style={{ flex: 1 }}>
        <div style={{
          fontFamily: 'Manrope', fontSize: 14.5, fontStyle: 'italic',
          color: 'var(--text)', lineHeight: 1.5,
        }}>{text}</div>
        <div style={{
          fontFamily: 'Sora', fontSize: 10.5, fontWeight: 700,
          color: 'var(--blue-2)', marginTop: 8,
          letterSpacing: 1.4, textTransform: 'uppercase',
        }}>{source}</div>
      </div>
    </div>
  </Card>
);

Object.assign(window, {
  Card, ScoreRing, PillBar, PillarRow, HabitRow, StatChip, SectionHeader,
  AppBar, BottomNav, NavItem, HebrewBlessing, QuoteCard,
});
