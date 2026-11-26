export {
  parsePredicate,
  evaluatePredicateAst,
  undeclaredVariables,
  type ErrorSpan,
  type ParseResult,
  type PredicateNode,
  type VariableOccurrence,
  type Variables,
} from "./predicate";
export { actionPredicatePasses, declaredVariables } from "./action-gate";
export { validatePredicate, type PredicateProblem } from "./validate";
export {
  computeActionOutcome,
  explainPredicate,
  type ActionOutcomeResult,
  type ActionOutcomeType,
  type DecidingClause,
  type ExplanationTraceNode,
  type PredicateExplanation,
  type ValueState,
  type VariableValueInfo,
} from "./outcome";
export {
  formatVisualSentence,
  predicateToVisualModel,
  recognizeVisualModel,
  serializeRowCanonical,
  serializeVisualModel,
  type VisualJoin,
  type VisualModel,
  type VisualRow,
  type VisualTest,
} from "./visual-model";
