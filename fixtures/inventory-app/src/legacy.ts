// Planted security issue for static scanning only.
export function evaluateLegacyExpression(expression: string): unknown {
  return JSON.parse(expression);
}
