/* Student customization. Saved on this device only (localStorage "sa_prefs"). */
import { get, put } from './storage.js';

export const DEFAULTS = {
  color: 'green', fontScale: 'm', font: 'default', density: 'comfortable', reduceMotion: false,
  examText: 'normal', hideTimer: false, autoNext: false, shortcuts: true, highlight: 'yellow',
  nickname: '', avatar: '🙂', dailyGoal: 20, targetScore: 70, pinned: [], bookmarks: [], notes: {}
};
export const COLORS = { green: '#066b40', blue: '#1d5fd1', purple: '#6d3fc4', orange: '#bf5309', pink: '#c42a73', teal: '#0b7a80' };
export const HL_COLORS = { yellow: '#fde68a', green: '#bbf7d0', pink: '#fbcfe8', blue: '#bfdbfe' };
export const AVATARS = ['🙂', '😎', '🤓', '🦁', '🐆', '🦅', '🌟', '🚀', '📚', '🎯', '🔥', '🌱'];

export const prefs = () => ({ ...DEFAULTS, ...get('sa_prefs', {}) });
export function setPrefs(patch) { const p = { ...prefs(), ...patch }; put('sa_prefs', p); applyPrefs(p); return p; }
export const resetPrefs = () => { put('sa_prefs', {}); applyPrefs(prefs()); };

const setAttr = (n, v, off) => { const d = document.documentElement; v === off || v == null || v === false ? d.removeAttribute(n) : d.setAttribute(n, v === true ? 'reduce' : v); };
export function applyPrefs(p = prefs()) {
  setAttr('data-color', p.color, 'green'); setAttr('data-fs', p.fontScale, 'm'); setAttr('data-font', p.font, 'default');
  setAttr('data-density', p.density, 'comfortable'); setAttr('data-motion', p.reduceMotion, false); setAttr('data-examtext', p.examText, 'normal');
  document.documentElement.style.setProperty('--hl', HL_COLORS[p.highlight] || HL_COLORS.yellow);
  if (p.font === 'readable' && !document.getElementById('font-readable')) {
    const l = document.createElement('link'); l.id = 'font-readable'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap'; document.head.appendChild(l);
  }
}
