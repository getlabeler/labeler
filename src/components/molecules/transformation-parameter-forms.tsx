import type React from 'react';
import type { Transformation, TransformationOperation } from '../../schema/configuration';

export interface ParameterFormProps {
  step: Transformation;
  onChange: (updated: Transformation) => void;
  disabled?: boolean;
}

/**
 * One parameter form per operation (specs/06-user-interface/spec.md "Stage 3").
 * An operation with no parameters (casing, trim) has no entry. A later ticket adds
 * an operation's form here and its option to EDITABLE_OPERATIONS.
 */
export const PARAMETER_FORMS: Partial<Record<TransformationOperation, React.FC<ParameterFormProps>>> = {};
