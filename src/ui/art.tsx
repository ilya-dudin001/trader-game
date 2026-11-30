import React from 'react';
import type { CoinId } from '../game/market';

type P = { size?: number; className?: string };

export const Icon = {
  home: ({ size = 24 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"><path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
  ),
  chart: ({ size = 24 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="4" y="9" width="3.4" height="8" rx="1.2" fill="currentColor" /><path d="M5.7 6.5v15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="10.3" y="5" width="3.4" height="9" rx="1.2" fill="currentColor" /><path d="M12 3v14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="16.6" y="8" width="3.4" height="6" rx="1.2" fill="currentColor" /><path d="M18.3 5.5v11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  bot: ({ size = 24 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="4" y="7.5" width="16" height="12" rx="4" fill="currentColor" />
      <circle cx="9.3" cy="13.3" r="1.7" fill="var(--panel)" /><circle cx="14.7" cy="13.3" r="1.7" fill="var(--panel)" />
      <path d="M12 7.5V4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="12" cy="3.6" r="1.5" fill="currentColor" />
    </svg>
  ),
  book: ({ size = 24 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M3.5 6.2C6 5 9 5 11.3 6.6V20C9 18.6 6 18.6 3.5 19.6z" fill="currentColor" />
      <path d="M20.5 6.2C18 5 15 5 12.7 6.6V20c2.3-1.4 5.3-1.4 7.8-.4z" fill="currentColor" opacity=".7" />
    </svg>
  ),
  lock: ({ size = 16 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"><rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke="currentColor" strokeWidth="2.2" /></svg>
  ),
  gear: ({ size = 22 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 2.8l1.6 2.3 2.7-.6.7 2.7 2.6 1-.9 2.6 1.6 2.3-2.3 1.6.1 2.8-2.8.2-1.3 2.4-2.4-1.3-2.4 1.3-1.3-2.4-2.8-.2.1-2.8L3.7 14l1.6-2.3-.9-2.6 2.6-1 .7-2.7 2.7.6z" fill="currentColor" />
      <circle cx="12" cy="12" r="3.2" fill="var(--panel)" />
    </svg>
  ),
  brain: ({ size = 18 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 4.5 2.5 9 12 13.5 21.5 9z" fill="currentColor" /><path d="M6 11v4.2c2.2 2.4 9.8 2.4 12 0V11l-6 2.9z" fill="currentColor" opacity=".75" />
      <path d="M20.5 9.5v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  ),
  flag: ({ size = 24 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"><path d="M6 21V4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><path d="M7 4.5h11l-2.5 4 2.5 4H7z" fill="currentColor" /></svg>
  ),
  close: ({ size = 20 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
  ),
  check: ({ size = 16 }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ),
};

const COIN_COLORS: Record<CoinId, [string, string]> = {
  BTC: ['#F7B267', '#E8913A'],
  ETH: ['#A8B4FF', '#7F8CF0'],
  SOL: ['#8EE3C8', '#4FC4A1'],
  DOGE: ['#F4D58D', '#D9B04F'],
};

/** Свои рисованные значки монет (не официальные логотипы). */
export function CoinIcon({ id, size = 28 }: { id: CoinId; size?: number }) {
  const [a, b] = COIN_COLORS[id];
  const glyph: Record<CoinId, React.ReactNode> = {
    BTC: <text x="16" y="21.5" textAnchor="middle" fontSize="15" fontWeight="700" fontFamily="Inter, sans-serif" fill="#fff">₿</text>,
    ETH: <path d="M16 7l5 8.6-5 3-5-3zM16 20l5-3-5 7-5-7z" fill="#fff" />,
    SOL: <g fill="#fff"><path d="M11 10.5h11l-2 2.2H9z" /><path d="M9 15h11l2 2.2H11z" opacity=".85" /><path d="M11 19.5h11l-2 2.2H9z" /></g>,
    DOGE: <text x="16" y="21.5" textAnchor="middle" fontSize="15" fontWeight="700" fontFamily="Inter, sans-serif" fill="#fff">Ð</text>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill={b} />
      <circle cx="16" cy="15" r="13.5" fill={a} />
      {glyph[id]}
    </svg>
  );
}

/** Сова-наставница. */
export function Owl({ size = 84, blink = true }: { size?: number; blink?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="owl">
      <ellipse cx="50" cy="94" rx="26" ry="4" fill="var(--shadow)" />
      <path d="M22 40c0-18 12-28 28-28s28 10 28 28v26c0 16-12 26-28 26S22 82 22 66z" fill="#B89AE0" />
      <path d="M22 30 28 14l10 10zM78 30 72 14 62 24z" fill="#9C7CCB" />
      <ellipse cx="50" cy="70" rx="19" ry="20" fill="#EADCF8" />
      <path d="M40 64q3 3 6 0M48 70q3 3 6 0M56 64q3 3 6 0M44 77q3 3 6 0M52 77q3 3 6 0" stroke="#C9B3E6" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="38" cy="42" r="13" fill="#fff" /><circle cx="62" cy="42" r="13" fill="#fff" />
      <g className={blink ? 'owl-eyes' : ''}>
        <circle cx="39" cy="43" r="6" fill="#2B2D42" /><circle cx="61" cy="43" r="6" fill="#2B2D42" />
        <circle cx="41" cy="41" r="2" fill="#fff" /><circle cx="63" cy="41" r="2" fill="#fff" />
      </g>
      <circle cx="38" cy="42" r="15" fill="none" stroke="#5B5F7A" strokeWidth="2.2" />
      <circle cx="62" cy="42" r="15" fill="none" stroke="#5B5F7A" strokeWidth="2.2" />
      <path d="M53 42h-6" stroke="#5B5F7A" strokeWidth="2.2" />
      <path d="M46 52l4 6 4-6z" fill="#F5B455" />
      <path d="M24 58q-8 10-2 22 6-6 8-14zM76 58q8 10 2 22-6-6-8-14z" fill="#9C7CCB" />
    </svg>
  );
}

/** Хомяк — сам игрок. Используется в сцене. */
export function Hamster({ x, y, typing }: { x: number; y: number; typing: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`} className="hamster">
      <ellipse cx="0" cy="34" rx="30" ry="5" fill="var(--shadow)" />
      <g className="hamster-body">
        <path d="M-28 10c0-22 12-34 28-34s28 12 28 34c0 16-12 24-28 24S-28 26-28 10z" fill="#EDB98A" />
        <ellipse cx="0" cy="14" rx="18" ry="16" fill="#FBE6CF" />
        <circle cx="-17" cy="-22" r="8" fill="#EDB98A" /><circle cx="-17" cy="-22" r="4.5" fill="#F4A6A6" />
        <circle cx="17" cy="-22" r="8" fill="#EDB98A" /><circle cx="17" cy="-22" r="4.5" fill="#F4A6A6" />
        <circle cx="-9" cy="-6" r="3.6" fill="#2B2D42" /><circle cx="9" cy="-6" r="3.6" fill="#2B2D42" />
        <circle cx="-8" cy="-7.4" r="1.2" fill="#fff" /><circle cx="10" cy="-7.4" r="1.2" fill="#fff" />
        <ellipse cx="-17" cy="2" rx="5.5" ry="3.6" fill="#F7A9A0" opacity=".75" />
        <ellipse cx="17" cy="2" rx="5.5" ry="3.6" fill="#F7A9A0" opacity=".75" />
        <ellipse cx="0" cy="0" rx="3" ry="2.2" fill="#C97B63" />
        <path d="M-3 4q3 3 6 0" stroke="#8A5A48" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <g className={typing ? 'paws typing' : 'paws'}>
          <ellipse cx="-12" cy="22" rx="6" ry="4.5" fill="#F4CFA9" />
          <ellipse cx="12" cy="22" rx="6" ry="4.5" fill="#F4CFA9" />
        </g>
      </g>
    </g>
  );
}

const ANIMAL_LOOKS = [
  { fur: '#9AA3B5', inner: '#E9ECF2', ear: 'round', mark: 'stripe' }, // барсук
  { fur: '#F08A4B', inner: '#FFE3CC', ear: 'pointy', mark: 'none' }, // лиса
  { fur: '#A77B5A', inner: '#F2DCC4', ear: 'spikes', mark: 'none' }, // ёж
  { fur: '#8E95A6', inner: '#E4E7EE', ear: 'round', mark: 'mask' }, // енот
  { fur: '#D9733F', inner: '#FBD9B9', ear: 'tuft', mark: 'none' }, // белка
  { fur: '#F2C98A', inner: '#FFF1DA', ear: 'pointy', mark: 'none' }, // кот
];

/** Мордочка трейдера команды. */
export function Animal({ kind, size = 40 }: { kind: number; size?: number }) {
  const a = ANIMAL_LOOKS[kind % ANIMAL_LOOKS.length];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="9" fill="#171D29" />
      {a.ear === 'round' && <g fill={a.fur}><circle cx="10" cy="11" r="5" /><circle cx="30" cy="11" r="5" /></g>}
      {a.ear === 'pointy' && <g fill={a.fur}><path d="M6 17 9 4l9 8z" /><path d="M34 17 31 4l-9 8z" /></g>}
      {a.ear === 'tuft' && <g fill={a.fur}><path d="M7 16 8 3l9 9z" /><path d="M33 16 32 3l-9 9z" /></g>}
      {a.ear === 'spikes' && <path d="M5 22 7 9l4 5 3-8 4 6 2-8 2 8 4-6 3 8 4-5 2 13z" fill="#6B4C36" />}
      <ellipse cx="20" cy="23" rx="13" ry="12" fill={a.fur} />
      <ellipse cx="20" cy="27" rx="8" ry="6.5" fill={a.inner} />
      {a.mark === 'stripe' && <path d="M18 11h4v12h-4z" fill="#F3F5F9" />}
      {a.mark === 'mask' && <path d="M8 20q12-6 24 0v4q-12-4-24 0z" fill="#2B2D42" />}
      <circle cx="15" cy="21" r="2" fill={a.mark === 'mask' ? '#fff' : '#2B2D42'} />
      <circle cx="25" cy="21" r="2" fill={a.mark === 'mask' ? '#fff' : '#2B2D42'} />
      <ellipse cx="20" cy="25.5" rx="2" ry="1.4" fill="#2B2D42" />
    </svg>
  );
}

/** Алмаз — внутриигровая валюта для бустов. */
export function Gem({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 3h12l4 6-10 12L2 9z" fill="#5EC8F2" />
      <path d="M2 9h20L12 21z" fill="#3BA6D9" />
      <path d="M9 3l3 6 3-6" fill="#A6E4FA" />
    </svg>
  );
}
