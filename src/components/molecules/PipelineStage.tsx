import React from 'react';
import { IconButton } from '../atoms/IconButton';
import { PlusIcon } from '../atoms/Icons';

export type StageBadgeTone = 'neutral' | 'blue';

export interface PipelineStageProps {
  /** Heading, e.g. `Stage 2: Extractions`. */
  title: string;
  /** Short status text next to the title, e.g. `2 Configured`. */
  badge?: React.ReactNode;
  badgeTone?: StageBadgeTone;
  badgeTestId?: string;
  /**
   * Accessible name of the add button, e.g. `Add extraction`.
   * The add button shows only when both `addLabel` and `onAdd` are set.
   */
  addLabel?: string;
  onAdd?: () => void;
  addTestId?: string;
  addDisabled?: boolean;
  testId: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * The frame of one stage of the Add/Edit Configuration form:
 * a card with the stage accent on the left, a header row and an optional `+` button.
 * Every stage (Target, Extractions, Transformations, Actions) uses it, so they look the same.
 */
export const PipelineStage: React.FC<PipelineStageProps> = ({
  title,
  badge,
  badgeTone = 'neutral',
  badgeTestId,
  addLabel,
  onAdd,
  addTestId,
  addDisabled = false,
  testId,
  className = '',
  children,
}) => (
  <section className={`pipeline-spec-box pipeline-stage ${className}`.trim()} data-testid={testId}>
    <div className="pipeline-spec-header">
      <div className="pipeline-stage-heading">
        <h3 className="stage-title">{title}</h3>
        {badge !== undefined && (
          <span className={`stage-badge badge-${badgeTone}`} data-testid={badgeTestId}>
            {badge}
          </span>
        )}
      </div>
      {addLabel && onAdd && (
        <IconButton
          icon={<PlusIcon />}
          label={addLabel}
          variant="add"
          onClick={onAdd}
          disabled={addDisabled}
          testId={addTestId}
        />
      )}
    </div>
    {children}
  </section>
);
