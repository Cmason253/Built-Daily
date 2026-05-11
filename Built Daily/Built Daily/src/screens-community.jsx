// Community / Brotherhood — accountability feed, AI coach posts, leaderboard, groups
// Original design — auto-generated achievement posts with reactions.

const REACTION_ICONS = [
  { id: 'fire',     icon: 'flame',     color: '#F59E0B', label: 'Fire' },
  { id: 'strength', icon: 'bolt',      color: '#3B82F6', label: 'Strength' },
  { id: 'heart',    icon: 'heart',     color: '#F472B6', label: 'Respect' },
  { id: 'crown',    icon: 'crown',     color: '#D4AF37', label: 'Honor' },
];

// Privacy banner — small chip
const PrivacyBanner = ({ scope, onChange }) => {
  const SCOPES = [
    { id: 'public', label: 'Public' },
    { id: 'circle', label: 'Brotherhood Circle' },
    { id: 'family', label: 'Family Only' },
    { id: 'private', label: 'Private' },
  ];
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 14px', borderRadius: 14,
      background: 'rgba(59,130,246,0.06)',
      border: '1px solid rgba(59,130,246,0.18)',
    }}>
      <Icon name="lock" size={13} color="var(--blue-2)"/>
      <div style={{ flex: 1, fontSize: 12, color: 'var(--text)' }}>
        <span style={{ color: 'var(--text-mute)' }}>Sharing with </span>
        <span style={{ fontFamily: 'Sora', fontWeight: 600, color: 'var(--blue-2)' }}>
          {SCOPES.find(s => s.id === scope)?.label}
        </span>
      </div>
      <div onClick={onChange} style={{
        fontFamily: 'Sora', fontSize: 11, fontWeight: 600, color: 'var(--text-mute)',
        padding: '4px 10px', borderRadius: 100,
        border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer',
      }}>Change</div>
    </div>
  );
};

// Reaction row — interactive
const ReactionRow = ({ counts, onReact, comments }) => (
  <div style={{
    display: 'flex', alignItems: 'center', gap: 6, marginTop: 12,
    paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.05)',
  }}>
    {REACTION_ICONS.map(r => (
      <div key={r.id} onClick={() => onReact(r.id)} style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '5px 9px', borderRadius: 100,
        background: counts[r.id]?.mine ? `${r.color}20` : 'rgba(255,255,255,0.03)',
        border: `1px solid ${counts[r.id]?.mine ? `${r.color}40` : 'rgba(255,255,255,0.06)'}`,
        cursor: 'pointer', transition: 'all .2s ease',
      }}>
        <Icon name={r.icon} size={11} color={counts[r.id]?.mine ? r.color : 'var(--text-mute)'}/>
        <div style={{
          fontSize: 11, fontFamily: 'Sora', fontWeight: 600,
          color: counts[r.id]?.mine ? r.color : 'var(--text-mute)',
        }}>{counts[r.id]?.n || 0}</div>
      </div>
    ))}
    <div style={{ flex: 1 }}/>
    <div style={{
      display: 'flex', alignItems: 'center', gap: 5,
      padding: '5px 9px', borderRadius: 100, cursor: 'pointer',
      color: 'var(--text-mute)',
    }}>
      <Icon name="message" size={11} color="var(--text-mute)"/>
      <div style={{ fontSize: 11, fontFamily: 'Sora', fontWeight: 600 }}>{comments}</div>
    </div>
  </div>
);

// Standard achievement post
const AchievementPost = ({ post, onReact }) => {
  const P = post.pillar;
  return (
    <Card style={{ padding: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{
          width: 34, height: 34, borderRadius: '50%',
          background: `linear-gradient(135deg, ${P.color}, ${P.color}88)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 12, fontWeight: 700, color: '#fff',
        }}>{post.name[0]}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: 'Sora', fontWeight: 600, fontSize: 13.5, color: '#fff',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            {post.name}
            {post.streakBadge && (
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 3,
                padding: '2px 7px', borderRadius: 100,
                background: 'rgba(245,158,11,0.12)',
                border: '1px solid rgba(245,158,11,0.25)',
                fontSize: 9.5, fontFamily: 'Sora', fontWeight: 700,
                color: '#F59E0B', letterSpacing: 0.4,
              }}>
                <Icon name="flame" size={9} color="#F59E0B"/>
                {post.streakBadge}
              </span>
            )}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
            {post.time} · <span style={{ color: P.color }}>{P.name}</span>
          </div>
        </div>
        <div style={{
          padding: '3px 8px', borderRadius: 100, fontSize: 10,
          background: `${P.color}18`, color: P.color, border: `1px solid ${P.color}33`,
          fontWeight: 600,
        }}>+{post.points}</div>
      </div>

      {/* Achievement headline */}
      <div style={{
        marginTop: 12, fontFamily: 'Sora', fontWeight: 700, fontSize: 14.5, color: '#fff',
        lineHeight: 1.35,
      }}>{post.headline}</div>

      {/* Caption */}
      {post.caption && (
        <div style={{ fontSize: 12.5, color: 'var(--text-mute)', lineHeight: 1.55, marginTop: 6 }}>
          {post.caption}
        </div>
      )}

      {/* Featured comment */}
      {post.topComment && (
        <div style={{
          marginTop: 12, padding: '10px 12px', borderRadius: 12,
          background: 'rgba(255,255,255,0.025)',
          border: '1px solid rgba(255,255,255,0.04)',
          display: 'flex', gap: 8,
        }}>
          <div style={{
            width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
            background: post.topComment.coach
              ? 'linear-gradient(135deg, #D4AF37, #B8860B)'
              : 'rgba(255,255,255,0.1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10, fontWeight: 700, color: post.topComment.coach ? '#000' : '#fff',
          }}>{post.topComment.coach ? <Icon name="sparkles" size={10} color="#000"/> : post.topComment.name[0]}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontSize: 11, fontFamily: 'Sora', fontWeight: 600,
              color: post.topComment.coach ? 'var(--gold)' : '#fff',
            }}>
              {post.topComment.name}{post.topComment.coach && ' · AI Coach'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 2, lineHeight: 1.4 }}>
              {post.topComment.text}
            </div>
          </div>
        </div>
      )}

      <ReactionRow counts={post.reactions} onReact={(id) => onReact(post.id, id)} comments={post.comments}/>
    </Card>
  );
};

// AI Coach featured post — bigger, gold accent
const CoachPost = ({ post, onReact }) => (
  <Card style={{
    padding: 16,
    background: 'linear-gradient(135deg, rgba(212,175,55,0.10), rgba(59,130,246,0.04))',
    border: '1px solid rgba(212,175,55,0.22)',
    position: 'relative',
  }}>
    <div style={{
      position: 'absolute', top: 14, right: 14,
      fontFamily: 'Sora', fontSize: 9, fontWeight: 700,
      color: 'var(--gold)', letterSpacing: 1.4, textTransform: 'uppercase',
      padding: '3px 8px', borderRadius: 100,
      background: 'rgba(212,175,55,0.10)',
      border: '1px solid rgba(212,175,55,0.25)',
    }}>AI Coach</div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{
        width: 36, height: 36, borderRadius: '50%',
        background: 'linear-gradient(135deg, #E8C570, #B8860B)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 0 20px rgba(212,175,55,0.4)',
      }}>
        <Icon name="sparkles" size={16} color="#000"/>
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 14, color: '#fff' }}>
          {post.coachName}
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
          {post.time} · noticed something
        </div>
      </div>
    </div>
    <div style={{
      marginTop: 12, fontSize: 14, lineHeight: 1.55, color: 'var(--text)',
      fontStyle: 'italic',
    }}>
      "{post.text}"
    </div>
    <ReactionRow counts={post.reactions} onReact={(id) => onReact(post.id, id)} comments={post.comments}/>
  </Card>
);

// Your wins ready to share — collapsible card
const YourWinsCard = ({ wins, onToggleShare }) => {
  const sharing = wins.filter(w => w.share).length;
  return (
    <Card style={{ padding: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div style={{
          width: 28, height: 28, borderRadius: 8,
          background: 'rgba(59,130,246,0.12)',
          border: '1px solid rgba(59,130,246,0.25)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon name="bolt" size={14} color="var(--blue-2)"/>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 13, color: '#fff' }}>
            Your wins today
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
            {sharing} of {wins.length} ready to share
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {wins.map((w, i) => (
          <div key={i} onClick={() => onToggleShare(i)} style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '8px 0', cursor: 'pointer',
            borderBottom: i < wins.length-1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
          }}>
            <Icon
              name={w.share ? 'check-circle' : 'circle'}
              size={16}
              color={w.share ? 'var(--blue-2)' : 'var(--text-dim)'}
            />
            <div style={{ flex: 1, fontSize: 12.5, color: w.share ? 'var(--text)' : 'var(--text-mute)' }}>
              {w.label}
            </div>
            <div style={{ fontSize: 10.5, color: w.color, fontFamily: 'Sora', fontWeight: 600 }}>{w.pillar}</div>
          </div>
        ))}
      </div>
    </Card>
  );
};

// Tab pills
const TabRow = ({ tabs, active, onChange }) => (
  <div style={{
    display: 'flex', gap: 6,
    padding: '4px', borderRadius: 100,
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.05)',
  }}>
    {tabs.map(t => (
      <div key={t.id} onClick={() => onChange(t.id)} style={{
        flex: 1, textAlign: 'center', padding: '8px 0', borderRadius: 100,
        fontFamily: 'Sora', fontSize: 12, fontWeight: 600,
        background: active === t.id ? 'rgba(59,130,246,0.18)' : 'transparent',
        color: active === t.id ? 'var(--blue-2)' : 'var(--text-mute)',
        border: active === t.id ? '1px solid rgba(59,130,246,0.3)' : '1px solid transparent',
        cursor: 'pointer', transition: 'all .15s ease',
      }}>{t.label}</div>
    ))}
  </div>
);

// Initial seed
const SEED_POSTS = [
  {
    id: 'p1', kind: 'coach',
    coachName: 'Atlas',
    time: '12m',
    text: "David's discipline is compounding. 21 days, no skips. This is what becoming looks like — keep stacking.",
    reactions: { fire: { n: 14, mine: false }, strength: { n: 22, mine: false }, heart: { n: 8, mine: false }, crown: { n: 11, mine: true } },
    comments: 4,
  },
  {
    id: 'p2', kind: 'achievement',
    name: 'Mendel R.',
    time: '32m',
    pillar: { name: 'Business', color: '#60A5FA' },
    headline: 'Closed a $48K deal — and made it home for dinner.',
    caption: 'Both matter. Discipline at the desk. Presence at the table.',
    points: 9,
    streakBadge: '38 day streak',
    reactions: { fire: { n: 18, mine: true }, strength: { n: 12, mine: false }, heart: { n: 5, mine: false }, crown: { n: 7, mine: false } },
    comments: 6,
    topComment: { name: 'Avi G.', text: 'This. Kavod for showing up on both sides.', coach: false },
  },
  {
    id: 'p3', kind: 'achievement',
    name: 'Avi G.',
    time: '1h',
    pillar: { name: 'Faith', color: '#D4AF37' },
    headline: 'Finished Mishna Berura siman 70.',
    caption: '6 months of daily learning. One page. Every day. Discipline compounds.',
    points: 7,
    streakBadge: '180 days',
    reactions: { fire: { n: 9, mine: false }, strength: { n: 14, mine: false }, heart: { n: 22, mine: true }, crown: { n: 19, mine: false } },
    comments: 11,
    topComment: { name: 'Solomon', text: 'Six months of one page is more than six years of speeches. Brilliant.', coach: true },
  },
  {
    id: 'p4', kind: 'achievement',
    name: 'Yaakov L.',
    time: '3h',
    pillar: { name: 'Health', color: '#34D399' },
    headline: '60 days workout streak.',
    caption: 'My kids see me show up. That\'s the whole point.',
    points: 6,
    streakBadge: '60 days',
    reactions: { fire: { n: 27, mine: false }, strength: { n: 31, mine: true }, heart: { n: 14, mine: false }, crown: { n: 9, mine: false } },
    comments: 8,
  },
  {
    id: 'p5', kind: 'achievement',
    name: 'Sarah K.',
    time: '5h',
    pillar: { name: 'Wealth', color: '#D4AF37' },
    headline: 'Hit weekly savings goal — 14 weeks running.',
    caption: 'One more promise kept to herself. Built daily.',
    points: 5,
    streakBadge: '14 weeks',
    reactions: { fire: { n: 11, mine: false }, strength: { n: 8, mine: false }, heart: { n: 16, mine: false }, crown: { n: 13, mine: false } },
    comments: 3,
  },
  {
    id: 'p6', kind: 'achievement',
    name: 'Daniel B.',
    time: '7h',
    pillar: { name: 'Family', color: '#F472B6' },
    headline: 'Protected family dinner. No phones for 90 minutes.',
    caption: 'The work that matters most is the people across the table.',
    points: 4,
    reactions: { fire: { n: 6, mine: false }, strength: { n: 4, mine: false }, heart: { n: 24, mine: false }, crown: { n: 7, mine: false } },
    comments: 5,
    topComment: { name: 'Elijah', text: 'You won today. Nothing on the calendar mattered more than that hour.', coach: true },
  },
  {
    id: 'p7', kind: 'achievement',
    name: 'Jordan M.',
    time: '9h',
    pillar: { name: 'Mindset', color: '#A78BFA' },
    headline: 'Completed all 6 pillars today.',
    caption: 'Built Daily score: 96. The system works when you do.',
    points: 12,
    streakBadge: 'Perfect day',
    reactions: { fire: { n: 33, mine: false }, strength: { n: 28, mine: false }, heart: { n: 19, mine: false }, crown: { n: 41, mine: false } },
    comments: 14,
  },
];

const YOUR_WINS = [
  { label: 'Workout · Push day complete', pillar: 'Health',   color: '#34D399', share: true },
  { label: 'Torah study · 30 min',        pillar: 'Faith',    color: '#D4AF37', share: true },
  { label: '21-day discipline streak',    pillar: 'Mindset',  color: '#A78BFA', share: true },
  { label: '5 sales follow-ups sent',     pillar: 'Business', color: '#60A5FA', share: false },
];

const PRIVACY_OPTIONS = [
  { id: 'public',  label: 'Public to all',          sub: 'Anyone in Built Daily',          icon: 'eye' },
  { id: 'circle',  label: 'Brotherhood Circle',     sub: 'Your accountability group · 4',  icon: 'users' },
  { id: 'family',  label: 'Family Only',            sub: 'Your family group · 5',          icon: 'family' },
  { id: 'private', label: 'Private — no posting',   sub: 'Disable auto-sharing',           icon: 'lock' },
];

const CommunityScreen = ({ goBack, community, setCommunity }) => {
  const [tab, setTab] = React.useState('feed');
  const [posts, setPosts] = React.useState(community?.posts || SEED_POSTS);
  const [wins, setWins] = React.useState(community?.wins || YOUR_WINS);
  const [scope, setScope] = React.useState(community?.scope || 'circle');
  const [showPrivacy, setShowPrivacy] = React.useState(false);

  React.useEffect(() => {
    setCommunity && setCommunity({ posts, wins, scope });
  }, [posts, wins, scope]);

  const react = (postId, reactionId) => {
    setPosts(ps => ps.map(p => {
      if (p.id !== postId) return p;
      const cur = p.reactions[reactionId] || { n: 0, mine: false };
      return {
        ...p,
        reactions: {
          ...p.reactions,
          [reactionId]: { n: cur.mine ? cur.n - 1 : cur.n + 1, mine: !cur.mine },
        },
      };
    }));
  };

  const toggleWin = (i) => {
    setWins(ws => ws.map((w, idx) => idx === i ? { ...w, share: !w.share } : w));
  };

  const shareWins = () => {
    const selected = wins.filter(w => w.share);
    if (!selected.length || scope === 'private') return;
    const headline = selected.map(w => w.label).join(' · ');
    const main = selected[0];
    const post = {
      id: `mine-${Date.now()}`,
      kind: 'achievement',
      name: 'You',
      time: 'now',
      pillar: { name: main.pillar, color: main.color },
      headline,
      caption: `Shared with ${scope === 'circle' ? 'Brotherhood Circle' : scope}. Built Daily.`,
      points: Math.max(4, selected.length * 3),
      streakBadge: selected.length > 2 ? 'strong day' : '',
      reactions: { fire: { n: 0, mine: false }, strength: { n: 0, mine: false }, heart: { n: 0, mine: false }, crown: { n: 0, mine: false } },
      comments: 0,
    };
    setPosts(ps => [post, ...ps]);
  };

  return (
    <div className="fade-in" style={{ paddingBottom: 110 }}>
      <AppBar
        title="Brotherhood"
        sub="Discipline · Accountability · Built Daily"
        onBack={goBack}
        right={
          <div onClick={() => setShowPrivacy(true)} style={{
            width: 34, height: 34, borderRadius: 10,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.06)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
          }}>
            <Icon name="cog" size={15} color="var(--text-mute)"/>
          </div>
        }
      />

      {/* Tab pills */}
      <div style={{ padding: '8px 16px 0' }}>
        <TabRow
          tabs={[
            { id: 'feed', label: 'Feed' },
            { id: 'leaderboard', label: 'Leaderboard' },
            { id: 'groups', label: 'Groups' },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'feed' && (
        <FeedTab
          posts={posts} onReact={react}
          wins={wins} onToggleWin={toggleWin}
          scope={scope} onChangePrivacy={() => setShowPrivacy(true)}
          onShareWins={shareWins}
        />
      )}
      {tab === 'leaderboard' && <LeaderboardTab/>}
      {tab === 'groups' && <GroupsTab/>}

      {showPrivacy && (
        <PrivacyModal
          scope={scope}
          onChange={setScope}
          onClose={() => setShowPrivacy(false)}
        />
      )}
    </div>
  );
};

// Feed tab body
const FeedTab = ({ posts, onReact, wins, onToggleWin, scope, onChangePrivacy, onShareWins }) => (
  <>
    <div style={{ padding: '14px 16px 0' }}>
      <PrivacyBanner scope={scope} onChange={onChangePrivacy}/>
    </div>

    <div style={{ padding: '16px 16px 0' }}>
      <YourWinsCard wins={wins} onToggleShare={onToggleWin}/>
      <div onClick={onShareWins} style={{
        marginTop: 10, padding: 13, borderRadius: 14, textAlign: 'center', cursor: 'pointer',
        background: scope === 'private' ? 'rgba(255,255,255,0.05)' : 'linear-gradient(180deg, #60A5FA, #2563EB)',
        border: scope === 'private' ? '1px solid rgba(255,255,255,0.08)' : 'none',
        fontFamily: 'Sora', fontWeight: 700, fontSize: 13.5,
        color: scope === 'private' ? 'var(--text-mute)' : '#fff',
      }}>{scope === 'private' ? 'Sharing is private' : 'Share selected wins'}</div>
    </div>

    {/* Active challenge */}
    <div style={{ padding: '16px 16px 0' }}>
      <Card style={{
        padding: 16,
        background: 'linear-gradient(135deg, rgba(212,175,55,0.10), rgba(59,130,246,0.04))',
        border: '1px solid rgba(212,175,55,0.22)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
          <Icon name="crown" size={13} color="var(--gold)"/>
          <div style={{
            fontFamily: 'Sora', fontWeight: 700, fontSize: 11, letterSpacing: 1.4,
            color: 'var(--gold)', textTransform: 'uppercase',
          }}>Active Challenge</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 17, color: '#fff' }}>
              40 Days · Iron Discipline
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-mute)', marginTop: 4 }}>
              Day 21 of 40 · 4 brothers in your circle
            </div>
          </div>
          <div style={{
            padding: '4px 10px', borderRadius: 100,
            background: 'rgba(52,211,153,0.12)',
            border: '1px solid rgba(52,211,153,0.25)',
            fontFamily: 'Sora', fontSize: 10.5, fontWeight: 700,
            color: '#34D399', letterSpacing: 0.5,
          }}>ON TRACK</div>
        </div>
        <div style={{ marginTop: 12 }}><PillBar value={52.5} color="#D4AF37"/></div>
      </Card>
    </div>

    {/* Feed */}
    <div style={{ padding: '20px 16px 0' }}>
      <SectionHeader title="Daily Wins · Live"/>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {posts.map(p => (
          p.kind === 'coach'
            ? <CoachPost key={p.id} post={p} onReact={onReact}/>
            : <AchievementPost key={p.id} post={p} onReact={onReact}/>
        ))}
      </div>
    </div>
  </>
);

// Leaderboard tab
const LeaderboardTab = () => {
  const [range, setRange] = React.useState('week');
  const TABLE = {
    week: [
      { rank: 1, name: 'Mendel R.', score: 92, you: false, change: '+3' },
      { rank: 2, name: 'You',        score: 86, you: true,  change: '+5' },
      { rank: 3, name: 'Avi G.',     score: 84, you: false, change: '−1' },
      { rank: 4, name: 'Yaakov L.',  score: 81, you: false, change: '+2' },
      { rank: 5, name: 'Shmuel B.',  score: 76, you: false, change: '0' },
      { rank: 6, name: 'Daniel B.',  score: 73, you: false, change: '−2' },
    ],
    month: [
      { rank: 1, name: 'You',        score: 84, you: true,  change: '+4' },
      { rank: 2, name: 'Mendel R.', score: 83, you: false, change: '+2' },
      { rank: 3, name: 'Avi G.',     score: 82, you: false, change: '+1' },
      { rank: 4, name: 'Yaakov L.',  score: 79, you: false, change: '0' },
      { rank: 5, name: 'Shmuel B.',  score: 74, you: false, change: '−1' },
      { rank: 6, name: 'Daniel B.',  score: 71, you: false, change: '−3' },
    ],
    all: [
      { rank: 1, name: 'Avi G.',     score: 88, you: false, change: '' },
      { rank: 2, name: 'Mendel R.', score: 86, you: false, change: '' },
      { rank: 3, name: 'You',        score: 82, you: true,  change: '' },
      { rank: 4, name: 'Yaakov L.',  score: 78, you: false, change: '' },
      { rank: 5, name: 'Shmuel B.',  score: 73, you: false, change: '' },
      { rank: 6, name: 'Daniel B.',  score: 70, you: false, change: '' },
    ],
  };
  const data = TABLE[range];

  return (
    <>
      <div style={{ padding: '14px 16px 0' }}>
        <TabRow
          tabs={[
            { id: 'week', label: 'This Week' },
            { id: 'month', label: 'Month' },
            { id: 'all', label: 'All-Time' },
          ]}
          active={range}
          onChange={setRange}
        />
      </div>

      {/* Podium */}
      <div style={{ padding: '20px 16px 0' }}>
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1.15fr 1fr',
          alignItems: 'flex-end', gap: 10,
        }}>
          {[data[1], data[0], data[2]].map((p, i) => {
            const place = i === 1 ? 1 : i === 0 ? 2 : 3;
            const heights = { 1: 130, 2: 100, 3: 84 };
            const colors = {
              1: 'linear-gradient(180deg, #E8C570, #B8860B)',
              2: 'linear-gradient(180deg, #C0C0C0, #888)',
              3: 'linear-gradient(180deg, #CD7F32, #8B4513)',
            };
            return (
              <div key={place} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: '50%',
                  background: colors[place],
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: 'Sora', fontWeight: 700, fontSize: 16, color: '#000',
                  border: p.you ? '2px solid var(--blue-2)' : 'none',
                  boxShadow: place === 1 ? '0 0 24px rgba(212,175,55,0.4)' : 'none',
                }}>{p.name[0]}</div>
                <div style={{
                  width: '100%', height: heights[place], borderRadius: '12px 12px 6px 6px',
                  background: 'linear-gradient(180deg, rgba(255,255,255,0.05), rgba(255,255,255,0.01))',
                  border: '1px solid rgba(255,255,255,0.06)',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start',
                  paddingTop: 12, gap: 4,
                }}>
                  <div style={{
                    fontFamily: 'Sora', fontSize: 22, fontWeight: 800,
                    color: place === 1 ? 'var(--gold)' : place === 2 ? '#C0C0C0' : '#CD7F32',
                  }}>{p.score}</div>
                  <div style={{ fontFamily: 'Sora', fontSize: 11, fontWeight: 600, color: '#fff' }}>
                    {p.name.split(' ')[0]}{p.you && ' · you'}
                  </div>
                  <div style={{
                    marginTop: 6, fontFamily: 'Sora', fontSize: 10, fontWeight: 700,
                    color: place === 1 ? 'var(--gold)' : place === 2 ? '#C0C0C0' : '#CD7F32',
                    letterSpacing: 1,
                  }}>#{place}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full ranked list */}
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Full Ranking"/>
        <Card style={{ padding: '4px 16px' }}>
          {data.map((r, i, arr) => (
            <div key={r.rank} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0',
              borderBottom: i < arr.length-1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
            }}>
              <div style={{
                width: 26, fontFamily: 'Sora', fontWeight: 700, fontSize: 13,
                color: r.rank <= 3 ? 'var(--gold)' : 'var(--text-mute)',
              }}>{r.rank}</div>
              <div style={{
                width: 30, height: 30, borderRadius: '50%',
                background: r.you ? 'rgba(59,130,246,0.2)' : 'rgba(255,255,255,0.06)',
                border: r.you ? '1.5px solid var(--blue-2)' : '1px solid rgba(255,255,255,0.08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 700, color: r.you ? 'var(--blue-2)' : '#fff',
              }}>{r.name[0]}</div>
              <div style={{
                flex: 1, fontFamily: 'Sora', fontWeight: r.you ? 700 : 500, fontSize: 13.5,
                color: r.you ? 'var(--blue-2)' : '#fff',
              }}>{r.name}{r.you && ' · you'}</div>
              {r.change && (
                <div style={{
                  fontSize: 10.5, fontFamily: 'Sora', fontWeight: 600,
                  color: r.change.startsWith('+') ? '#34D399'
                    : r.change.startsWith('−') ? '#F87171'
                    : 'var(--text-dim)',
                }}>{r.change}</div>
              )}
              <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 14, color: '#fff', minWidth: 28, textAlign: 'right' }}>
                {r.score}
              </div>
            </div>
          ))}
        </Card>
      </div>
    </>
  );
};

// Groups tab
const GroupsTab = () => {
  const GROUPS = [
    {
      name: 'Brotherhood Circle',
      sub: 'Your accountability group',
      members: 4,
      avatars: ['M', 'A', 'Y', 'D'],
      streak: '21 days',
      icon: 'users', color: '#3B82F6',
      score: 86,
    },
    {
      name: 'Cohen Family',
      sub: 'Family Mode · shared goals',
      members: 5,
      avatars: ['D', 'S', 'A', 'L', 'N'],
      streak: '12 days',
      icon: 'family', color: '#F472B6',
      score: 78,
    },
    {
      name: '40-Day Iron Discipline',
      sub: 'Challenge cohort',
      members: 12,
      avatars: ['M', 'A', 'Y', 'D', 'S', 'J'],
      streak: 'Day 21 / 40',
      icon: 'crown', color: '#D4AF37',
      score: 82,
    },
    {
      name: 'Morning Builders',
      sub: '5 AM club · daily check-ins',
      members: 8,
      avatars: ['R', 'J', 'A', 'M'],
      streak: '40 days',
      icon: 'sparkles', color: '#A78BFA',
      score: 91,
    },
  ];

  return (
    <>
      <div style={{ padding: '20px 16px 0' }}>
        <SectionHeader title="Your Groups"/>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {GROUPS.map((g, i) => (
            <Card key={i} style={{ padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 12,
                  background: `${g.color}15`,
                  border: `1px solid ${g.color}33`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Icon name={g.icon} size={18} color={g.color}/>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 14, color: '#fff' }}>
                    {g.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-mute)' }}>{g.sub}</div>
                </div>
                <Icon name="chevron-right" size={14} color="var(--text-dim)"/>
              </div>
              <div style={{
                marginTop: 12, paddingTop: 12,
                borderTop: '1px solid rgba(255,255,255,0.05)',
                display: 'flex', alignItems: 'center', gap: 12,
              }}>
                <div style={{ display: 'flex', marginRight: 4 }}>
                  {g.avatars.slice(0, 4).map((a, j) => (
                    <div key={j} style={{
                      width: 22, height: 22, borderRadius: '50%',
                      background: `linear-gradient(135deg, ${g.color}, ${g.color}77)`,
                      border: '2px solid #0B1220',
                      marginLeft: j === 0 ? 0 : -8,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 9.5, fontWeight: 700, color: '#fff',
                    }}>{a}</div>
                  ))}
                  {g.members > 4 && (
                    <div style={{
                      width: 22, height: 22, borderRadius: '50%',
                      background: 'rgba(255,255,255,0.08)',
                      border: '2px solid #0B1220', marginLeft: -8,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 9, fontWeight: 700, color: 'var(--text-mute)',
                    }}>+{g.members - 4}</div>
                  )}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-mute)' }}>{g.members} members</div>
                <div style={{ flex: 1 }}/>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  padding: '3px 8px', borderRadius: 100,
                  background: 'rgba(245,158,11,0.10)',
                  border: '1px solid rgba(245,158,11,0.20)',
                }}>
                  <Icon name="flame" size={10} color="#F59E0B"/>
                  <div style={{ fontSize: 10, fontFamily: 'Sora', fontWeight: 700, color: '#F59E0B' }}>{g.streak}</div>
                </div>
                <div style={{ fontFamily: 'Sora', fontWeight: 700, fontSize: 14, color: g.color }}>{g.score}</div>
              </div>
            </Card>
          ))}
        </div>

        {/* Discover */}
        <div style={{ marginTop: 20 }}>
          <SectionHeader title="Discover"/>
          <Card onClick={() => {}} style={{
            padding: 14, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer',
            border: '1px dashed rgba(255,255,255,0.12)',
          }}>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: 'rgba(59,130,246,0.10)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Icon name="plus" size={16} color="var(--blue-2)"/>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'Sora', fontWeight: 600, fontSize: 13.5, color: '#fff' }}>
                Join an accountability group
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-mute)' }}>
                Built Daily matches you with brothers on the same path
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
};

// Privacy modal — bottom sheet
const PrivacyModal = ({ scope, onChange, onClose }) => {
  const [autoPost, setAutoPost] = React.useState(true);
  const [shareFaith, setShareFaith] = React.useState(true);
  const [shareWealth, setShareWealth] = React.useState(false);

  return (
    <div onClick={onClose} style={{
      position: 'absolute', inset: 0, zIndex: 60,
      background: 'rgba(0,0,0,0.6)',
      backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'flex-end',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: '100%', maxHeight: '85%', overflowY: 'auto',
        background: 'linear-gradient(180deg, #0F1626, #0A1020)',
        borderTopLeftRadius: 24, borderTopRightRadius: 24,
        border: '1px solid rgba(255,255,255,0.06)',
        borderBottom: 'none',
        padding: '8px 0 32px',
      }}>
        {/* Drag handle */}
        <div style={{
          width: 40, height: 4, borderRadius: 100,
          background: 'rgba(255,255,255,0.15)',
          margin: '8px auto 16px',
        }}/>
        <div style={{ padding: '0 18px' }}>
          <div style={{ fontFamily: 'Sora', fontWeight: 800, fontSize: 22, color: '#fff' }}>
            Sharing & Privacy
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-mute)', marginTop: 4 }}>
            You control what shows up in the feed.
          </div>
        </div>

        {/* Scope */}
        <div style={{ padding: '20px 18px 0' }}>
          <div style={{
            fontFamily: 'Sora', fontSize: 11, fontWeight: 700, letterSpacing: 1.2,
            color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: 10,
          }}>Who sees your wins</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PRIVACY_OPTIONS.map(opt => (
              <div key={opt.id} onClick={() => onChange(opt.id)} style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: 14, borderRadius: 14, cursor: 'pointer',
                background: scope === opt.id ? 'rgba(59,130,246,0.10)' : 'rgba(255,255,255,0.02)',
                border: scope === opt.id
                  ? '1px solid rgba(59,130,246,0.4)'
                  : '1px solid rgba(255,255,255,0.05)',
              }}>
                <div style={{
                  width: 34, height: 34, borderRadius: 10,
                  background: scope === opt.id ? 'rgba(59,130,246,0.18)' : 'rgba(255,255,255,0.04)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Icon name={opt.icon} size={15} color={scope === opt.id ? 'var(--blue-2)' : 'var(--text-mute)'}/>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{
                    fontFamily: 'Sora', fontWeight: 600, fontSize: 13.5,
                    color: scope === opt.id ? 'var(--blue-2)' : '#fff',
                  }}>{opt.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-mute)', marginTop: 2 }}>{opt.sub}</div>
                </div>
                {scope === opt.id && <Icon name="check-circle" size={18} color="var(--blue-2)"/>}
              </div>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div style={{ padding: '20px 18px 0' }}>
          <div style={{
            fontFamily: 'Sora', fontSize: 11, fontWeight: 700, letterSpacing: 1.2,
            color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: 10,
          }}>What gets shared</div>
          <Card style={{ padding: '4px 14px' }}>
            <ToggleRow label="Auto-post my wins" sub="Build accountability automatically" on={autoPost} onToggle={() => setAutoPost(!autoPost)}/>
            <ToggleRow label="Share faith wins" sub="Torah, Tehillim, mitzvot" on={shareFaith} onToggle={() => setShareFaith(!shareFaith)} divider/>
            <ToggleRow label="Share wealth wins" sub="Savings, investing milestones" on={shareWealth} onToggle={() => setShareWealth(!shareWealth)} divider/>
          </Card>
        </div>

        <div style={{ padding: '24px 18px 0' }}>
          <div onClick={onClose} style={{
            padding: 14, borderRadius: 14, textAlign: 'center', cursor: 'pointer',
            background: 'linear-gradient(180deg, #3B82F6, #2563EB)',
            fontFamily: 'Sora', fontWeight: 700, fontSize: 14, color: '#fff',
            boxShadow: '0 6px 24px rgba(59,130,246,0.4)',
          }}>Save</div>
        </div>
      </div>
    </div>
  );
};

const ToggleRow = ({ label, sub, on, onToggle, divider }) => (
  <div onClick={onToggle} style={{
    display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0',
    cursor: 'pointer',
    borderTop: divider ? '1px solid rgba(255,255,255,0.04)' : 'none',
  }}>
    <div style={{ flex: 1 }}>
      <div style={{ fontFamily: 'Sora', fontWeight: 600, fontSize: 13.5, color: '#fff' }}>{label}</div>
      <div style={{ fontSize: 11, color: 'var(--text-mute)', marginTop: 2 }}>{sub}</div>
    </div>
    <div style={{
      width: 40, height: 22, borderRadius: 100, padding: 2,
      background: on ? 'var(--blue-2)' : 'rgba(255,255,255,0.1)',
      transition: 'background .15s ease',
      display: 'flex', alignItems: 'center',
      justifyContent: on ? 'flex-end' : 'flex-start',
    }}>
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        background: '#fff',
        boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
      }}/>
    </div>
  </div>
);

window.CommunityScreen = CommunityScreen;
