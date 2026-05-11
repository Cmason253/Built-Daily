// Custom icon set — minimal, line-based, scales via size prop
const Icon = ({ name, size = 20, color = 'currentColor', strokeWidth = 1.8, style }) => {
  const s = { width: size, height: size, display: 'inline-block', flexShrink: 0, ...style };
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };
  switch (name) {
    case 'home':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M3 11l9-8 9 8v9a2 2 0 01-2 2h-4v-7h-6v7H5a2 2 0 01-2-2v-9z"/></svg>;
    case 'check-circle':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="9" {...p}/><path {...p} d="M8 12l3 3 5-6"/></svg>;
    case 'circle':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="9" {...p}/></svg>;
    case 'chart':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>;
    case 'sparkles':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5zM19 14l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2zM5 14l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z"/></svg>;
    case 'users':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="9" cy="8" r="3.5" {...p}/><path {...p} d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><circle cx="17" cy="7" r="2.8" {...p}/><path {...p} d="M16 13.2c2.8.4 5 2.8 5 5.8"/></svg>;
    case 'plus':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 5v14M5 12h14"/></svg>;
    case 'menu':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M4 7h16M4 12h16M4 17h16"/></svg>;
    case 'bell':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 004 0"/></svg>;
    case 'chevron-right':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M9 5l7 7-7 7"/></svg>;
    case 'chevron-left':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M15 5l-7 7 7 7"/></svg>;
    case 'flame':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 3s5 4 5 9a5 5 0 11-10 0c0-2 1-3 1-3s1 2 3 2c0-3-1-5 1-8z"/></svg>;
    case 'bolt':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>;
    case 'heart':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z"/></svg>;
    case 'briefcase':
      return <svg viewBox="0 0 24 24" style={s}><rect x="3" y="7" width="18" height="13" rx="2" {...p}/><path {...p} d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/></svg>;
    case 'family':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="7" cy="6" r="2.5" {...p}/><circle cx="17" cy="6" r="2.5" {...p}/><circle cx="12" cy="14" r="2" {...p}/><path {...p} d="M3 18c0-2 1.8-4 4-4M21 18c0-2-1.8-4-4-4M9 21c0-1.5 1.3-3 3-3s3 1.5 3 3"/></svg>;
    case 'brain':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 003 3v0a2 2 0 002-2V6a2 2 0 00-2-2zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-3 3 2 2 0 01-2-2V6a2 2 0 012-2z"/></svg>;
    case 'trending':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>;
    case 'star-of-david':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 2l4.5 7.5h-9L12 2zM12 22l-4.5-7.5h9L12 22zM3 8l9 .5L21 8M3 16l9-.5L21 16"/></svg>;
    case 'book':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M4 4h7a3 3 0 013 3v13a2 2 0 00-2-2H4V4zM20 4h-7a3 3 0 00-3 3v13a2 2 0 012-2h8V4z"/></svg>;
    case 'candle':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 3c-1 1.5-2 2.5-2 4a2 2 0 004 0c0-1.5-1-2.5-2-4zM8 11h8v9a1 1 0 01-1 1H9a1 1 0 01-1-1v-9z"/></svg>;
    case 'message':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M4 5h16a2 2 0 012 2v9a2 2 0 01-2 2h-9l-5 4v-4H4a2 2 0 01-2-2V7a2 2 0 012-2z"/></svg>;
    case 'send':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>;
    case 'mic':
      return <svg viewBox="0 0 24 24" style={s}><rect x="9" y="3" width="6" height="11" rx="3" {...p}/><path {...p} d="M5 11a7 7 0 0014 0M12 18v3"/></svg>;
    case 'water':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 3s7 7 7 12a7 7 0 11-14 0c0-5 7-12 7-12z"/></svg>;
    case 'moon':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M21 13A9 9 0 1111 3a7 7 0 0010 10z"/></svg>;
    case 'shoe':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M3 16v-3l5-2 3-5 4 1v4l6 3v3a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>;
    case 'dollar':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>;
    case 'phone':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M22 17v3a2 2 0 01-2 2A18 18 0 012 4a2 2 0 012-2h3a2 2 0 012 1.7l1 4a2 2 0 01-.5 2L8 11a16 16 0 005 5l1.4-1.4a2 2 0 012-.5l4 1A2 2 0 0122 17z"/></svg>;
    case 'leaf':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M20 4c0 8-5 13-13 13H4v-3C4 6 9 4 17 4h3zM4 21l8-8"/></svg>;
    case 'target':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="9" {...p}/><circle cx="12" cy="12" r="5" {...p}/><circle cx="12" cy="12" r="1.3" fill={color}/></svg>;
    case 'lock':
      return <svg viewBox="0 0 24 24" style={s}><rect x="4" y="11" width="16" height="10" rx="2" {...p}/><path {...p} d="M8 11V7a4 4 0 018 0v4"/></svg>;
    case 'cog':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="3" {...p}/><path {...p} d="M19 12a7 7 0 00-.1-1l2-1.5-2-3.4-2.4.8A7 7 0 0014 5l-.4-2.5h-3.2L10 5a7 7 0 00-2.5 1.4l-2.4-.8-2 3.4L5 11.4a7 7 0 000 1.2l-2 1.5 2 3.4 2.4-.8A7 7 0 0010 19l.4 2.5h3.2L14 19a7 7 0 002.5-1.4l2.4.8 2-3.4-2-1.5a7 7 0 00.1-1z"/></svg>;
    case 'crown':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8zM5 19h14"/></svg>;
    case 'eye':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" {...p}/></svg>;
    case 'lightning':
      return <svg viewBox="0 0 24 24" style={s}><path {...p} d="M13 2L3 14h7v8l10-12h-7V2z"/></svg>;
    case 'meditate':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="6" r="2.5" {...p}/><path {...p} d="M5 20c0-2 2-4 4-4l3-3 3 3c2 0 4 2 4 4M3 20h18"/></svg>;
    case 'clock':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="9" {...p}/><path {...p} d="M12 7v5l3 2"/></svg>;
    default:
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="9" {...p}/></svg>;
  }
};
window.Icon = Icon;
