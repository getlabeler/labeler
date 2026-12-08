import React from 'react';
import { ExtractionRow, type ExtractionData } from '../molecules/ExtractionRow';
import { PipelineStage } from '../molecules/PipelineStage';

export interface ExtractionsListProps {
  extractions: readonly ExtractionData[];
  onAdd: () => void;
  onChange: (index: number, updated: ExtractionData) => void;
  onRemove: (index: number) => void;
  /** Save-blocking problems by row index (for example "Storage key is required."). */
  errors?: Readonly<Record<number, string>>;
  disabled?: boolean;
}

/**
 * Stage 2 of the Add/Edit Configuration form (specs/06-user-interface/spec.md).
 * Pure: it changes nothing itself and reports every edit through its callbacks.
 */
export const ExtractionsList: React.FC<ExtractionsListProps> = ({
  extractions,
  onAdd,
  onChange,
  onRemove,
  errors = {},
  disabled = false,
}) => (
  <PipelineStage
    title="Stage 2: Extractions"
    badge={`${extractions.length} Configured`}
    badgeTestId="badge-extractions-count"
    addLabel="Add extraction"
    onAdd={onAdd}
    addTestId="btn-add-extraction"
    addDisabled={disabled}
    testId="section-extractions-summary"
  >
    {extractions.length === 0 ? (
      <p className="stage-desc">No variables extracted from the URL, cookies, local storage, session storage or meta tags.</p>
    ) : (
      <div className="stage-items">
        {extractions.map((ext, idx) => (
          <ExtractionRow
            key={ext.id || `ext-${idx}`}
            index={idx}
            data={ext}
            disabled={disabled}
            error={errors[idx]}
            onChange={(updated) => onChange(idx, updated)}
            onRemove={() => onRemove(idx)}
          />
        ))}
      </div>
    )}
  </PipelineStage>
);
