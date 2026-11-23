import React from 'react';
import { ConfigStatusPill } from '../atoms/ConfigStatusPill';
import { hiddenByText, type HiddenBy } from '../atoms/hidden-by';
import type { ConfigurationStatus } from '../../engine/pipeline/configuration-status';

export interface AllConfigRowProps {
  id: string;
  /** 1-based evaluation position (`#N`). */
  position: number;
  name: string;
  /** First trigger pattern. */
  pattern: string;
  status: ConfigurationStatus;
  /** Shadowed only: the Applied configuration that hides this one. */
  hiddenBy?: HiddenBy;
  onClick?: (id: string) => void;
}

/**
 * Read-only row of the All Configurations section on the Current Tab View.
 * No delete, reorder or enable controls. Pure.
 */
export const AllConfigRow: React.FC<AllConfigRowProps> = ({
  id,
  position,
  name,
  pattern,
  status,
  hiddenBy,
  onClick,
}) => (
  <button
    type="button"
    className={`all-config-row all-config-row--${status}`}
    onClick={() => onClick?.(id)}
    data-testid={`all-config-row-${id}`}
    data-config-id={id}
  >
    <span className="card-top-row">
      <span className="applied-config-position">#{position}</span>
      <span className="card-name">{name}</span>
      <ConfigStatusPill id={id} status={status} hiddenBy={hiddenBy} />
    </span>
    <span className="card-meta-row">
      <span className="pattern-pill">{pattern}</span>
      {status === 'shadowed' && hiddenBy && <span className="all-config-hidden-by">{hiddenByText(hiddenBy)}</span>}
    </span>
  </button>
);
