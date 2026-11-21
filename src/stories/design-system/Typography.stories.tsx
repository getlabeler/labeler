import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';

const TypographyBoard: React.FC = () => {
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
            Design System: Typography & Type Hierarchy
          </h1>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
            Dual-font typography pairing: Plus Jakarta Sans for UI + JetBrains Mono for code & variables.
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

      {/* Font Family 1: Plus Jakarta Sans */}
      <section style={{ marginBottom: '28px', background: 'var(--bg-panel)', border: '1px solid var(--border-card)', borderRadius: '8px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px', marginBottom: '12px' }}>
          <div>
            <span style={{ fontSize: '14px', fontWeight: 800 }}>Plus Jakarta Sans</span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>--font-sans (UI & Chrome Extension Panels)</span>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--green-text)' }}>@import Google Fonts</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Weight 800 (Extra-Bold)</span>
            <span style={{ fontSize: '15px', fontWeight: 800 }}>PROD Kubernetes Cluster Labeler #1 WINNING</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Weight 700 (Bold)</span>
            <span style={{ fontSize: '13px', fontWeight: 700 }}>Stage 4: Actions & Conditional Rule Tree</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Weight 600 (Semi-Bold)</span>
            <span style={{ fontSize: '12px', fontWeight: 600 }}>Apply banner when hostname matches production cluster</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Weight 500 (Medium)</span>
            <span style={{ fontSize: '12px', fontWeight: 500 }}>Fallback value applied if query parameter is absent</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Weight 400 (Regular)</span>
            <span style={{ fontSize: '12px', fontWeight: 400 }}>Configurations execute in strict top-down order. First match wins.</span>
          </div>
        </div>
      </section>

      {/* Font Family 2: JetBrains Mono */}
      <section style={{ marginBottom: '28px', background: 'var(--bg-panel)', border: '1px solid var(--border-card)', borderRadius: '8px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px', marginBottom: '12px' }}>
          <div>
            <span style={{ fontSize: '14px', fontWeight: 800, fontFamily: 'var(--font-mono)' }}>JetBrains Mono</span>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>--font-mono (Variables, Regex, Operators, JSON)</span>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--green-text)' }}>@import Google Fonts</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Variables ($VAR)</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 600, color: 'var(--green-text)' }}>
              $ENV &bull; $CLUSTER_NAME &bull; $REGION_ID &bull; $NAMESPACE
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>URL Regex Pattern</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-main)', background: 'var(--bg-card)', padding: '3px 6px', borderRadius: '4px', border: '1px solid var(--border-subtle)' }}>
              ^https?://([a-z0-9-]+)\.internal\.k8s\.io/cluster/([^/?#]+)
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Logic Formula</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: 'var(--purple-color)' }}>
              ($ENV == &quot;prod&quot;) AND NOT ($CLUSTER == &quot;sandbox&quot;)
            </span>
          </div>
        </div>
      </section>

      {/* Type Scale Hierarchy Table */}
      <section style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-card)', borderRadius: '8px', padding: '16px' }}>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-dim)', margin: '0 0 12px 0' }}>
          Sidepanel Hierarchy Specimen Table
        </h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-card)', textAlign: 'left', color: 'var(--text-muted)' }}>
              <th style={{ padding: '6px' }}>Role</th>
              <th style={{ padding: '6px' }}>Font Size</th>
              <th style={{ padding: '6px' }}>Weight</th>
              <th style={{ padding: '6px' }}>Usage</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <td style={{ padding: '6px', fontWeight: 800 }}>Modal / Main Header</td>
              <td style={{ padding: '6px', fontFamily: 'var(--font-mono)' }}>14px</td>
              <td style={{ padding: '6px' }}>800 (Extra-Bold)</td>
              <td style={{ padding: '6px' }}>Manage Configurations, Export Modal, App Title</td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <td style={{ padding: '6px', fontWeight: 700 }}>Section / Stage Header</td>
              <td style={{ padding: '6px', fontFamily: 'var(--font-mono)' }}>12px</td>
              <td style={{ padding: '6px' }}>700 (Bold)</td>
              <td style={{ padding: '6px' }}>Stage 1: Trigger, Stage 4: Actions & Predicates</td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <td style={{ padding: '6px', fontWeight: 600 }}>Form Input / Select</td>
              <td style={{ padding: '6px', fontFamily: 'var(--font-mono)' }}>12px</td>
              <td style={{ padding: '6px' }}>400 / 600</td>
              <td style={{ padding: '6px' }}>URL pattern input, fallback value, search bar</td>
            </tr>
            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <td style={{ padding: '6px', fontWeight: 700 }}>Sub-label / Section Tag</td>
              <td style={{ padding: '6px', fontFamily: 'var(--font-mono)' }}>11px</td>
              <td style={{ padding: '6px' }}>700 (Bold, Uppercase)</td>
              <td style={{ padding: '6px' }}>ACTIVE ON THIS TAB, OTHER CONFIGURATIONS</td>
            </tr>
            <tr>
              <td style={{ padding: '6px', fontWeight: 800 }}>Badges / Micro Chips</td>
              <td style={{ padding: '6px', fontFamily: 'var(--font-mono)' }}>10px</td>
              <td style={{ padding: '6px' }}>700 / 800</td>
              <td style={{ padding: '6px' }}>#1 WINNING, [NOT], AND/OR/XOR, Status Pills</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
};

const meta: Meta = {
  title: 'Design System/Typography',
  component: TypographyBoard,
  parameters: {
    layout: 'fullscreen',
  },
};

export default meta;
export const Typography: StoryObj = {};
