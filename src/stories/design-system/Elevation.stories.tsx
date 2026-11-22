import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { EllipsisMenu } from '../../components/EllipsisMenu';

const ElevationBoard: React.FC = () => {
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
            Design System: Elevation, Radii & Rule Tree Depths
          </h1>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
            Structural tokens for card nesting, visual rule tree depth cues, and button radii.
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

      {/* Border Radii Tokens */}
      <section style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-dim)', marginBottom: '10px' }}>
          Border Radii Hierarchy
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
          <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-card)', borderRadius: '4px', padding: '12px' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '4px' }}>4px (Micro / Sharp)</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>Status Badges, Mono Inputs, Operator Selects, [NOT] Toggle</div>
            <span className="status-badge status-badge--winning">4px Radius Example</span>
          </div>

          <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-card)', borderRadius: '6px', padding: '12px' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '4px' }}>6px (Standard Interactive)</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>Search Inputs, Segmented Toggles, Buttons, Tree Group Boxes</div>
            <button className="btn-not-toggle active" style={{ borderRadius: '6px', padding: '4px 10px' }}>6px Radius Example</button>
          </div>

          <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-card)', borderRadius: '8px', padding: '12px' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '4px' }}>8px (Container / Surface)</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>Repeater Subcards, Modal Cards, Configuration Cards</div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-card)', borderRadius: '8px', padding: '6px 10px', fontSize: '10px' }}>
              8px Container Surface
            </div>
          </div>
        </div>
      </section>

      {/* Rule Tree Visual Depth System */}
      <section style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--green-text)', marginBottom: '10px' }}>
          Visual Rule Tree: Depth-Coded Hierarchy
        </h2>
        <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '12px' }}>
          Nested predicate logic uses color-coded left borders and progressive indentation to prevent cognitive overload:
        </p>

        {/* Depth 0: Root */}
        <div className="tree-group-box tree-depth-0" style={{ marginBottom: '12px' }}>
          <div className="tree-group-header">
            <span className="tree-group-title tree-group-title--0">ROOT GROUP (DEPTH 0 &bull; 4px EMERALD BORDER)</span>
            <span className="ast-eval-badge is-true">✅ TRUE</span>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
            Evaluates first-tier conditions (e.g. <code>$ENV == &quot;production&quot;</code>)
          </div>

          {/* Depth 1: Nested Child */}
          <div className="tree-group-box tree-depth-1" style={{ marginBottom: '10px' }}>
            <div className="tree-group-header">
              <span className="tree-group-title tree-group-title--1">SUB-GROUP (DEPTH 1 &bull; 4px PURPLE BORDER + 10px INDENT)</span>
              <span className="ast-eval-badge is-true">✅ TRUE</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
              Secondary condition grouping with OR / XOR operator
            </div>

            {/* Depth 2: Max Depth */}
            <div className="tree-group-box tree-depth-2">
              <div className="tree-group-header">
                <span className="tree-group-title tree-group-title--2">MAX SUB-GROUP (DEPTH 2 &bull; 4px BLUE BORDER + 18px INDENT)</span>
                <span className="ast-eval-badge is-false">⛔ FALSE</span>
              </div>
              <div style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
                Max depth limit reached — nested group creation disabled to prevent overflow.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Floating Surfaces: Action Dropdowns & Popovers */}
      <section style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--green-text)', marginBottom: '10px' }}>
          Floating Surfaces: Dropdown Elevation & Context Menus
        </h2>
        <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '12px' }}>
          Action popover menus float above cards and list items using high elevation (<code>box-shadow</code>), panel background (<code>--bg-panel</code>), 6px dropdown radius, and 4px option radii.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-card)', borderRadius: '8px', padding: '14px', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700 }}>Management Card Action Menu</span>
              <EllipsisMenu
                testId="elevation-menu-demo"
                defaultOpen={true}
                options={[
                  { label: 'Edit Configuration', onClick: () => {} },
                  { label: 'Clone Configuration', onClick: () => {} },
                  { label: 'Disable Rule', onClick: () => {} },
                  { label: 'Delete Configuration', onClick: () => {}, variant: 'danger' },
                ]}
              />
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', height: '120px' }}>
              Demonstrates <code>z-index: 100</code> popover with high contrast border and hover states in light and dark modes.
            </div>
          </div>
        </div>
      </section>

      {/* Glow & Elevation Effects */}
      <section>
        <h2 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--orange-accent)', marginBottom: '10px' }}>
          Active Glow & Highlight States
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
          <div
            style={{
              background: 'var(--bg-panel)',
              border: '1px solid var(--orange-accent)',
              borderRadius: '6px',
              padding: '12px',
              boxShadow: '0 0 12px var(--orange-glow)',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--orange-accent)', marginBottom: '4px' }}>
              High-Voltage Orange Glow
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              <code>--orange-glow: rgba(255, 102, 0, 0.25)</code> applied on primary CTA and active focus states.
            </div>
          </div>

          <div
            style={{
              background: 'var(--danger-light)',
              border: '1px solid var(--danger-color)',
              borderRadius: '6px',
              padding: '12px',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--danger-color)', marginBottom: '4px' }}>
              Validation Error State
            </div>
            <div style={{ fontSize: '11px', color: 'var(--danger-color)' }}>
              <code>.is-invalid</code> border and background tint applied when required fields are missing on save.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

const meta: Meta = {
  title: 'Design System/Elevation & Rule Depths',
  component: ElevationBoard,
  parameters: {
    layout: 'fullscreen',
  },
};

export default meta;
export const ElevationAndDepths: StoryObj = {};
