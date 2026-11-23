import React from 'react';
import { hiddenByText, type HiddenBy } from '../atoms/hidden-by';

export interface ShadowedConfigItemProps {
  id: string;
  /** 1-based evaluation position (`#N`). */
  position: number;
  name: string;
  /** The Applied configuration that hides this one. */
  hiddenBy: HiddenBy;
  onManageOrder?: (id: string) => void;
}

/** One item of the Shadowed Configurations warning on the Current Tab View. Pure. */
export const ShadowedConfigItem: React.FC<ShadowedConfigItemProps> = ({
  id,
  position,
  name,
  hiddenBy,
  onManageOrder,
}) => (
  <li className="shadowed-item" data-testid={`shadowed-item-${id}`} data-config-id={id}>
    <div className="shadowed-item-text">
      <div className="card-top-row">
        <span className="applied-config-position">#{position}</span>
        <span className="card-name">{name}</span>
      </div>
      <span className="shadowed-item-hidden-by">{hiddenByText(hiddenBy)}</span>
    </div>
    <button
      type="button"
      className="btn-tool shadowed-item-manage"
      onClick={() => onManageOrder?.(id)}
      aria-label={`Manage order for ${name}`}
      data-testid={`btn-shadowed-manage-${id}`}
    >
      Manage order
    </button>
  </li>
);
