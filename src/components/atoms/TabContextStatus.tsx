import React from "react";
import type { TabContextState } from "../../engine/tab-context";

export interface TabContextStatusProps {
  state: TabContextState;
  reason?: string;
  onRefresh?: () => void;
}

/**
 * Tab Context status line and refresh button.
 * (specs/06-user-interface/tab-context/spec.md rules 4 and 9).
 */
export const TabContextStatus: React.FC<TabContextStatusProps> = ({ state, reason, onRefresh }) => {
  let label = "";
  switch (state) {
    case "loading":
      label = "Reading this tab…";
      break;
    case "ready":
      label = "Current tab values loaded.";
      break;
    case "no-match":
      label = "This configuration does not match this tab.";
      break;
    case "unavailable":
      label = `Labeler cannot read this tab.${reason ? ` ${reason}` : ""}`;
      break;
  }

  return (
    <div className="tab-context-status-row" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <span data-testid="tab-context-status" data-state={state}>
        {label}
      </span>
      {onRefresh && (
        <button
          type="button"
          data-testid="btn-refresh-tab-context"
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', color: 'inherit' }}
          title="Refresh tab context"
          aria-label="Refresh tab context"
          onClick={onRefresh}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
        </button>
      )}
    </div>
  );
};
