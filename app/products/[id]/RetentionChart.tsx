"use client";

import React, { useEffect, useRef, useState } from 'react';
import type { Ui } from '@/app/components/metrics/ColumnPicker';

/**
 * Curva de retenção do vídeo, com leitura no ponto do mouse: em cada momento,
 * quanto % ainda assiste, quantas pessoas são e quantas saíram no último
 * minuto, nesta semana e na anterior.
 *
 * A curva guardada tem um ponto a cada 30 s; a leitura para em cada um deles.
 * Pessoas = % da curva × quem deu play na mesma semana, por isso o "≈".
 */

type Point = [number, number];

const ddmm = (s?: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '');
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const dec = (v: number) => v.toFixed(1).replace('.', ',');
const people = (v: number) => Math.round(v).toLocaleString('pt-BR');

/** % ainda assistindo no segundo `t`; null depois do fim da curva. */
function at(points: Point[], t: number, duration: number): number | null {
  if (t > duration) return null;
  let v = points[0][1];
  for (const [s, p] of points) { if (s > t) break; v = p; }
  return v;
}

export function Retention({ curve, before, plays, history, drops, ui }: { curve: any; before: any; plays: number | null; history: boolean; drops: any[]; ui: Ui }) {
  const { isDark, bgCard, borderCol, textHead, textMuted } = ui;
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(1000);
  const [picked, setPicked] = useState<number | null>(null);

  // O desenho usa a largura real da tela, para o texto não encolher no celular.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => { if (el.clientWidth > 0) setW(el.clientWidth); };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const old: Point[] | null = before?.points?.length ? before.points : null;
  const narrow = W < 640;
  const H = 210, top = 10;
  const x = (t: number) => (t / curve.duration) * W;
  const y = (p: number) => H - (p / 100) * (H - top);
  const pts: Point[] = curve.points;
  const line = pts.map(([t, p]) => `${x(t).toFixed(1)},${y(p).toFixed(1)}`).join(' ');
  const area = `M0,${H} L${line.split(' ').join(' L')} L${x(pts[pts.length - 1][0]).toFixed(1)},${H} Z`;
  // O desenho em SVG pede a cor pronta: os mesmos valores dos tokens do guia (DESIGN.md).
  const stroke = isDark ? '#9aa3ef' : '#4b56be';
  const grid = isDark ? '#23252a' : '#e2e4e8';
  const text = isDark ? '#f7f8f8' : '#16171a';
  const muted = isDark ? '#8a8f98' : '#62666f';
  const pitchColor = isDark ? '#d9913f' : '#c27a28';
  const surface = isDark ? '#0f1011' : '#ffffff';

  const last = pts.length - 1;
  const index = picked === null ? null : Math.min(picked, last);
  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r?.width) return;
    const t = ((clientX - r.left) / r.width) * curve.duration;
    let best = 0;
    pts.forEach(([s], i) => { if (Math.abs(s - t) < Math.abs(pts[best][0] - t)) best = i; });
    setPicked(best);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const i = index ?? 0;
    const next: Record<string, number | null> = {
      ArrowRight: index === null ? 0 : i + 1, ArrowUp: index === null ? 0 : i + 1, ArrowLeft: i - 1, ArrowDown: i - 1,
      PageUp: i + 10, PageDown: i - 10, Home: 0, End: last, Escape: null,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    const to = next[e.key];
    setPicked(to === null ? null : Math.max(0, Math.min(last, to)));
  };

  const read = (points: Point[] | null, duration: number, total: number | null, t: number) => {
    const p = points ? at(points, t, duration) : null;
    if (!points || p === null) return null;
    const left = t > 0 ? Math.max(0, (at(points, Math.max(0, t - 60), duration) ?? p) - p) : null;
    return { pct: p, left, people: total ? (p / 100) * total : null, leftPeople: total && left !== null ? (left / 100) * total : null };
  };
  const t = index === null ? null : pts[index][0];
  const now = t === null ? null : read(pts, curve.duration, plays, t);
  const prev = t === null ? null : read(old, before?.duration || curve.duration, before?.plays ?? null, t);
  const diff = now && prev ? Math.round((now.pct - prev.pct) * 10) / 10 : null;
  const pitchGap = t !== null && curve.pitch_time ? curve.pitch_time - t : null;
  const cx = t === null ? 0 : x(t);

  const cell = `text-right tabular-nums whitespace-nowrap ${narrow ? 'pl-2' : 'pl-4'}`;
  const of = (total: number) => (narrow ? '' : ` de ${people(total)}`); // no celular o total fica só na legenda
  const none = <span className="text-ink-subtle">—</span>;
  const readout = t !== null && now && (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-sm font-semibold text-ink tabular-nums">{fmt(t)}</span>
        {pitchGap !== null && (
          <span className="text-[11px] text-ink-subtle whitespace-nowrap">
            {Math.abs(pitchGap) < 15 ? 'no pitch' : `${fmt(Math.abs(pitchGap))} ${pitchGap > 0 ? 'antes' : 'depois'} do pitch`}
          </span>
        )}
      </div>
      <table className="w-full mt-1.5 text-xs text-ink-subtle">
        <thead>
          <tr className="text-[11px]">
            <td />
            <th scope="col" className={`${cell} font-normal`}><span className="inline-block w-3.5 mr-1 align-middle" style={{ borderTop: `2.5px solid ${stroke}` }} />esta semana</th>
            {old && <th scope="col" className={`${cell} font-normal`}><span className="inline-block w-3.5 mr-1 align-middle" style={{ borderTop: `2px dashed ${muted}` }} />anterior</th>}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className="text-left font-normal whitespace-nowrap">Ainda assistem</th>
            <td className={`${cell} font-semibold text-ink`}>{dec(now.pct)}%</td>
            {old && <td className={`${cell} text-ink-muted`}>{prev ? `${dec(prev.pct)}%` : none}</td>}
          </tr>
          <tr>
            <th scope="row" className="text-left font-normal whitespace-nowrap">Pessoas</th>
            <td className={`${cell} font-semibold text-ink`}>{now.people === null ? none : `≈ ${people(now.people)}${of(plays!)}`}</td>
            {old && <td className={`${cell} text-ink-muted`}>{prev && prev.people !== null ? `≈ ${people(prev.people)}${of(before.plays)}` : none}</td>}
          </tr>
          {now.left !== null && (
            <tr>
              <th scope="row" className="text-left font-normal whitespace-nowrap">Saíram desde {fmt(Math.max(0, t - 60))}</th>
              <td className={`${cell} text-ink`}>{dec(now.left)}%{now.leftPeople !== null && ` · ≈ ${people(now.leftPeople)}`}</td>
              {old && <td className={`${cell} text-ink-muted`}>{prev && prev.left !== null ? `${dec(prev.left)}%${prev.leftPeople !== null ? ` · ≈ ${people(prev.leftPeople)}` : ''}` : none}</td>}
            </tr>
          )}
        </tbody>
      </table>
      {diff !== null && (
        <div className={`mt-1.5 pt-1.5 border-t border-line text-xs ${diff > 0 ? 'text-pos' : diff < 0 ? 'text-neg' : 'text-ink-subtle'}`}>
          {diff === 0 ? 'Igual à semana anterior' : `${diff > 0 ? '▲' : '▼'} ${dec(Math.abs(diff))} ${Math.abs(diff) === 1 ? 'ponto' : 'pontos'} ${diff > 0 ? 'acima' : 'abaixo'} da semana anterior`}
        </div>
      )}
    </>
  );
  const spoken = t !== null && now
    ? `${fmt(t)}: ${dec(now.pct)}% ainda assistem${now.people !== null ? `, cerca de ${people(now.people)} pessoas` : ''}${prev ? `; semana anterior ${dec(prev.pct)}%` : ''}`
    : 'Nenhum momento escolhido';

  return (
    <div className={`${bgCard} border rounded-xl px-5 py-4 space-y-3`}>
      <div className="flex justify-between items-baseline gap-3 flex-wrap">
        <div className={`text-sm font-semibold ${textHead}`}>Retenção do vídeo · 7 dias ({ddmm(curve.period[0])}–{ddmm(curve.period[1])})</div>
        <div className={`text-xs ${textMuted}`}>% de quem deu play que ainda está assistindo · semana fechada, atualizada 1 vez por dia (não segue o período da tela)</div>
      </div>
      <div ref={box} className="relative cursor-crosshair rounded outline-none focus-visible:ring-2 focus-visible:ring-brand" style={{ touchAction: 'pan-y' }}
        role="slider" tabIndex={0} aria-label={`Curva de retenção. ${curve.notes.join('. ')}. Use as setas para ver cada momento.`}
        aria-valuemin={0} aria-valuemax={pts[last][0]} aria-valuenow={t ?? 0} aria-valuetext={spoken}
        onPointerDown={e => pick(e.clientX)} onPointerMove={e => pick(e.clientX)}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setPicked(null); }}
        onKeyDown={onKey} onBlur={() => setPicked(null)}>
        <svg viewBox={`0 0 ${W} ${H + 20}`} className="w-full h-auto block select-none" aria-hidden="true">
          {[top, (H + top) / 2, H].map(v => <line key={v} x1={0} y1={v} x2={W} y2={v} stroke={grid} strokeWidth={1} />)}
          <path d={area} fill={stroke} fillOpacity={0.15} />
          {old && <polyline points={old.filter(([s]) => s <= curve.duration).map(([s, p]) => `${x(s).toFixed(1)},${y(p).toFixed(1)}`).join(' ')} fill="none" stroke={muted} strokeWidth={2} strokeDasharray="6 5" />}
          <polyline points={line} fill="none" stroke={stroke} strokeWidth={2.5} />
          {curve.pitch_time && (
            <>
              <line x1={x(curve.pitch_time)} y1={0} x2={x(curve.pitch_time)} y2={H} stroke={pitchColor} strokeWidth={1.5} strokeDasharray="4 4" />
              <text x={x(curve.pitch_time) - 6} y={24} fill={pitchColor} fontSize={13} textAnchor="end" fontWeight={600}>
                pitch {fmt(curve.pitch_time)} · {Math.round(curve.pitch_pct)}%
              </text>
            </>
          )}
          {/* Com a leitura aberta, os rótulos fixos saem da frente; no celular não cabem. */}
          {curve.marks.map((m: any, i: number) => {
            const mx = x(m.t), my = y(m.pct);
            const right = mx < W - 140;
            return (
              <g key={i} opacity={t === null ? 1 : 0.25}>
                <circle cx={mx} cy={my} r={4} fill={stroke} />
                {!narrow && <text x={right ? mx + 8 : mx - 8} y={i % 2 ? my + 18 : my - 8} fill={text} fontSize={12} textAnchor={right ? 'start' : 'end'}>{m.label}</text>}
              </g>
            );
          })}
          {[0, 1 / 3, 2 / 3, 1].map(f => (
            <text key={f} x={f * W} y={H + 16} fill={muted} fontSize={11} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>{fmt(f * curve.duration)}</text>
          ))}
          {t !== null && now && (
            <>
              <line x1={cx} y1={0} x2={cx} y2={H} stroke={text} strokeOpacity={0.6} strokeWidth={1} />
              {prev && <circle cx={cx} cy={y(prev.pct)} r={4.5} fill={muted} stroke={surface} strokeWidth={2} />}
              <circle cx={cx} cy={y(now.pct)} r={5.5} fill={stroke} stroke={surface} strokeWidth={2} />
            </>
          )}
        </svg>
        {/* Sobe um pouco sobre o título para não cobrir as curvas. */}
        {!narrow && readout && (
          <div className="absolute -top-11 z-10 pointer-events-none rounded-lg border border-line-strong bg-surface-2 px-3 py-2.5"
            style={cx < W / 2 ? { left: cx + 14 } : { right: W - cx + 14 }}>
            {readout}
          </div>
        )}
      </div>
      {narrow && (
        <div className="rounded-lg border border-line bg-surface-2 px-3 py-2.5 min-h-[150px]">
          {readout || <div className="text-xs text-ink-subtle">Toque no gráfico ou arraste o dedo para ver cada momento do vídeo.</div>}
        </div>
      )}
      <div className={`flex gap-6 flex-wrap text-xs text-ink-muted`}>
        {curve.notes.map((n: string) => <span key={n}>{n}</span>)}
      </div>
      {old ? (
        <div className={`text-xs ${textMuted} space-y-1`}>
          <div className="flex gap-5 flex-wrap">
            <span><span className="inline-block w-5 align-middle" style={{ borderTop: `2.5px solid ${stroke}` }} /> esta semana ({ddmm(curve.period[0])}–{ddmm(curve.period[1])}){plays ? ` · ${people(plays)} deram play` : ''}</span>
            <span><span className="inline-block w-5 align-middle" style={{ borderTop: `2px dashed ${muted}` }} /> semana anterior ({ddmm(before.period[0])}–{ddmm(before.period[1])}){before.plays ? ` · ${people(before.plays)} deram play` : ''}</span>
          </div>
          {before.changes?.length > 0 && (
            <div>Alterações entre as duas: {before.changes.slice(0, 4).map((c: any) => `${ddmm(c.date)} ${c.text}`).join(' · ')}{before.changes.length > 4 ? ` · e mais ${before.changes.length - 4}` : ''}</div>
          )}
        </div>
      ) : (
        <div className={`text-xs ${textMuted}`}>{history
          ? 'A curva da semana anterior aparece aqui, tracejada, assim que houver uma semana fechada guardada (a primeira leva cerca de 7 dias).'
          : 'Para comparar com a semana anterior, rode migration_vturb_historico.sql no Supabase.'}</div>
      )}
      {drops.some(d => d.vsl) && (
        <div className={`pt-3 border-t ${borderCol} space-y-2`}>
          <div className={`text-[11px] font-semibold ${textMuted}`}>O que o vídeo diz onde mais gente sai (≈ pela posição na transcrição)</div>
          {drops.filter(d => d.vsl).map(d => (
            <div key={d.label} className="grid grid-cols-[150px_1fr] gap-3 text-xs">
              <div className={textHead}>{d.label}<div className={textMuted}>saem {d.left}</div></div>
              <div className={`italic text-ink-muted`}>{d.vsl}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
