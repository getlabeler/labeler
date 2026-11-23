import type React from 'react';
import type { TransformationOperation } from '../../schema/configuration';
import {
  Base64DecodeNote,
  LookupForm,
  RegexReplaceForm,
  ReplaceForm,
  SliceForm,
  SplitTakeForm,
  TruncateForm,
  UrlDecodeForm,
  type ParameterFormProps,
} from './TransformationParameterForms';

export type { ParameterFormProps } from './TransformationParameterForms';

/**
 * One parameter form per operation (specs/06-user-interface/spec.md "Stage 3").
 * An operation with no parameters (casing, trim, decoding without options) has no
 * entry. A later ticket adds an operation's form here and its option to
 * EDITABLE_OPERATIONS.
 */
export const PARAMETER_FORMS: Partial<Record<TransformationOperation, React.FC<ParameterFormProps>>> = {
  'split-take': SplitTakeForm,
  slice: SliceForm,
  truncate: TruncateForm,
  replace: ReplaceForm,
  'replace-all': ReplaceForm,
  'regex-replace': RegexReplaceForm,
  'url-decode': UrlDecodeForm,
  'base64-decode': Base64DecodeNote,
  lookup: LookupForm,
};
