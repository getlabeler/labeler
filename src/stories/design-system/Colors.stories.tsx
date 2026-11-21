import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';

interface ColorSwatchProps {
  name: string;
  variable: string;
  hex: string;
  description: string;
  textColor?: string;
  glow?: string;
}

const ColorSwatch: React.FC<ColorSwatchProps> = ({
  name,
  variable,
  hex,
  description,
  textColor = '#0f172a',
  glow,
}) => (
  <div
    style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-card)',
      borderRadius: '8px',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      boxShadow: glow ? `0 0 12px ${glow}` : undefined,
    }}
  >
    <div
      style={{
        height: '64px',
        background: `var(${variable}, ${hex})`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: textColor,
        fontWeight: 700,
        fontSize: '11px',
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      {hex}
    </div>
    <div style={{ padding: '8px 10px', fontSize: '11px' }}>
      <div style={{ fontWeight: 700, color: 'var(--text-main)', marginBottom: '2px' }}>{name}</div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--green-text)', marginBottom: '4px' }}>
        {variable}
      </div>
      <div style={{ color: 'var(--text-muted)', fontSize: '10px', lineHeight: 1.3 }}>{description}</div>
    </div>
  </div>
);

const ColorPaletteBoard: React.FC = () => {
  const [isDark, setIsDark] = useState(false);

  return (
    <div
      data-theme={isDark ? 'dark' : 'light'}
      style={{
        padding: '24px',
        background: 'var(--bg-root)',
        color: 'var(--text-main)',
        minHeight: '100vh',
        fontFamily: 'var(--font-sans)',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--text-main)' }}>
            Design System: 60-30-10 Color Architecture
          </h1>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
            Proportional color harmony optimized for Chromium sidepanel clarity and high-voltage alerts.
          </p>
        </div>
        <button
          onClick={() => setIsDark(!isDark)}
          style={{
            background: isDark ? 'var(--orange-accent)' : 'var(--bg-panel)',
            color: isDark ? '#ffffff' : 'var(--text-main)',
            border: '1px solid var(--border-card)',
            borderRadius: '6px',
            padding: '6px 12px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {isDark ? '🌙 Dark Mode Active' : '☀️ Light Mode Active'} (Toggle)
        </button>
      </div>

      {/* 60% Dominant Neutrals */}
      <section style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-dim)', marginBottom: '10px' }}>
          60% Dominant Surfaces & Neutrals
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
          <ColorSwatch name="Root Background" variable="--bg-root" hex="#f8fafc" description="Base viewport canvas background" />
          <ColorSwatch name="Panel Background" variable="--bg-panel" hex="#ffffff" description="Sidepanel header and interactive controls" />
          <ColorSwatch name="Card Background" variable="--bg-card" hex="#f8fafc" description="Sub-cards, repeater items, tree groups" />
          <ColorSwatch name="Text Primary" variable="--text-main" hex="#0f172a" description="High-contrast primary UI text" textColor="#ffffff" />
          <ColorSwatch name="Text Muted" variable="--text-muted" hex="#475569" description="Secondary labels and instructions" textColor="#ffffff" />
          <ColorSwatch name="Card Border" variable="--border-card" hex="#cbd5e1" description="Containers and structural dividers" />
        </div>
      </section>

      {/* 30% Secondary Greens */}
      <section style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--green-text)', marginBottom: '10px' }}>
          30% Secondary: Emerald & Forest Green
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
          <ColorSwatch name="Green Primary" variable="--green-primary" hex="#059669" description="Active tab matches, save CTAs, Depth-0 root" textColor="#ffffff" />
          <ColorSwatch name="Green Dark" variable="--green-dark" hex="#047857" description="Hover states on primary buttons" textColor="#ffffff" />
          <ColorSwatch name="Green Light" variable="--green-light" hex="#ecfdf5" description="Background tint for true evaluation" />
          <ColorSwatch name="Green Badge BG" variable="--green-badge-bg" hex="#d1fae5" description="#1 WINNING ACTIVE badge pill background" />
          <ColorSwatch name="Green Text" variable="--green-text" hex="#065f46" description="High-contrast typography for green elements" textColor="#ffffff" />
        </div>
      </section>

      {/* 10% Accent High-Voltage Orange */}
      <section style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--orange-accent)', marginBottom: '10px' }}>
          10% Accent: Electric High-Voltage Orange
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
          <ColorSwatch name="Orange Accent" variable="--orange-accent" hex="#ff6600" description="Primary action buttons, active [NOT] toggle, ribbon" textColor="#ffffff" glow="rgba(255, 102, 0, 0.35)" />
          <ColorSwatch name="Orange Hover" variable="--orange-hover" hex="#ea580c" description="Hover state for orange primary CTA" textColor="#ffffff" />
          <ColorSwatch name="Orange Light" variable="--orange-light" hex="#fff7ed" description="Tinted background for corner ribbon badges" />
          <ColorSwatch name="Orange Border" variable="--orange-border" hex="#fed7aa" description="Delicate border on orange chips" />
        </div>
      </section>

      {/* Functional Action & Logic Semantics */}
      <section>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-dim)', marginBottom: '10px' }}>
          Action Types & Logic Operator Semantics
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
          <ColorSwatch name="Banner Blue" variable="--blue-color" hex="#2563eb" description="Top/Bottom Banner action & Depth-2" textColor="#ffffff" />
          <ColorSwatch name="Border Purple" variable="--purple-color" hex="#8b5cf6" description="Outline border action & Depth-1 / OR operator" textColor="#ffffff" />
          <ColorSwatch name="Tab Title Cyan" variable="--cyan-color" hex="#06b6d4" description="Tab title prefix/suffix action" textColor="#ffffff" />
          <ColorSwatch name="XOR Indigo" variable="--indigo-color" hex="#6366f1" description="XOR logic operator badges" textColor="#ffffff" />
          <ColorSwatch name="Warning Amber" variable="--amber-color" hex="#d97706" description="⚠️ SHADOWED precedence alert & FALSE eval" textColor="#ffffff" />
          <ColorSwatch name="Danger Red" variable="--danger-color" hex="#ef4444" description="Destructive delete & inline form validation error" textColor="#ffffff" />
        </div>
      </section>
    </div>
  );
};

const meta: Meta = {
  title: 'Design System/Colors (60-30-10)',
  component: ColorPaletteBoard,
  parameters: {
    layout: 'fullscreen',
  },
};

export default meta;
export const Palette: StoryObj = {};
