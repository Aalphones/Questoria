import {
  applyRecipe,
  previewRecipe,
  type RecipeAmount,
  type RecipeItem,
  type RecipeSpec,
} from '../../../models/learning/recipe-rules';
import type { GridMove, GridPuzzleConfig, GridRecipe, GridState } from './grid-puzzle.types';
import { openCell, type GridTransaction } from './grid-puzzle.rules';

const amount = (c: GridPuzzleConfig, kind: string, count = 1): RecipeAmount => ({
  kind,
  count,
  value: c.palette.find((k) => k.id === kind)?.value,
});
/** Adapter only: common recipe core owns exact matching, conservation and revalidation. */
export function recipeSpec(c: GridPuzzleConfig, r: GridRecipe): RecipeSpec {
  const inputs = r.ordered
    ? r.inputs.map((k) => amount(c, k))
    : [...new Set(r.inputs)].map((k) => amount(c, k, r.inputs.filter((v) => v === k).length));
  return {
    id: r.id,
    match: r.ordered ? 'ordered' : 'multiset',
    inputs,
    outputs: r.outputs.map((k) => amount(c, k)),
    conserve_value: r.conserve_value,
  };
}
function stock(c: GridPuzzleConfig, s: GridState): RecipeItem[] {
  return s.board.flatMap((t) => (t ? [{ id: 't' + t.id, ...amount(c, t.kind) }] : []));
}
function checked(
  c: GridPuzzleConfig,
  s: GridState,
  r: GridRecipe,
  inputs: readonly number[],
  outputs: readonly number[],
) {
  if (
    inputs.length !== r.inputs.length ||
    outputs.length !== r.outputs.length ||
    new Set(inputs).size !== inputs.length ||
    new Set(outputs).size !== outputs.length ||
    inputs.some((i) => !openCell(c, i) || !s.board[i]) ||
    outputs.some((i) => !openCell(c, i) || (!!s.board[i] && !inputs.includes(i)))
  )
    return null;
  const spec = recipeSpec(c, r),
    items = stock(c, s),
    selection = inputs.map((i) => ({ id: 't' + s.board[i]!.id, count: 1 })),
    ids = outputs.map((_, i) => 't' + (s.nextId + i));
  const p = previewRecipe(spec, items, selection, ids, 0, c.width * c.height);
  return p && applyRecipe(spec, items, p, c.width * c.height);
}
export function recipeMove(t: GridTransaction, m: GridMove): boolean {
  if (m.type !== 'recipe') return false;
  const r = t.config.recipes?.find((x) => x.id === m.recipe);
  if (!r || (r.id === t.config.assessment?.recipe_id && m.confirmed !== true)) return false;
  const next = checked(t.config, t.before, r, m.input, m.output);
  if (!next) return false;
  t.remove(m.input);
  const ids: number[] = [];
  for (const cell of m.output) {
    const kind = next.find((item) => item.id === 't' + t.nextId)?.kind;
    if (!kind) throw new Error('Recipe adapter output mismatch');
    const out = t.create(kind);
    t.board[cell] = out;
    ids.push(out.id);
  }
  t.effects.push({ type: 'merge', cells: [...m.output], ids });
  t.capture('merge');
  t.score++;
  return true;
}
export function recipeCandidate(
  c: GridPuzzleConfig,
  s: GridState,
  r: GridRecipe,
): Extract<GridMove, { type: 'recipe' }> | null {
  const input: number[] = [];
  for (const kind of r.inputs) {
    const i = s.board.findIndex((t, i) => t?.kind === kind && !input.includes(i));
    if (i < 0) return null;
    input.push(i);
  }
  return recipeForSelection(c, s, r, input);
}
export function recipeForSelection(
  c: GridPuzzleConfig,
  s: GridState,
  r: GridRecipe,
  input: readonly number[],
  anchor?: number,
): Extract<GridMove, { type: 'recipe' }> | null {
  if (input.length !== r.inputs.length) return null;
  const available = (i: number) => openCell(c, i) && (!s.board[i] || input.includes(i));
  const all = [
    ...(anchor !== undefined ? [anchor] : []),
    ...input,
    ...s.board.map((_, i) => i),
  ].filter(available);
  const output = [...new Set(all)].slice(0, r.outputs.length);
  if (output.length !== r.outputs.length || !checked(c, s, r, input, output)) return null;
  return { type: 'recipe', recipe: r.id, input: [...input], output };
}
/** A partially assembled casual recipe remains selected only if it can grow into a real recipe. */
export function recipeSelectionCanContinue(c:GridPuzzleConfig,s:GridState,input:readonly number[]):boolean {
  const kinds=input.map(i=>s.board[i]?.kind);
  if(kinds.some(k=>!k)||new Set(input).size!==input.length)return false;
  return (c.recipes??[]).some(r=>{
    if(r.id===c.assessment?.recipe_id||r.inputs.length<=kinds.length)return false;
    if(r.ordered)return kinds.every((kind,i)=>kind===r.inputs[i]);
    const remaining=[...r.inputs];
    return kinds.every(kind=>{const i=remaining.indexOf(kind!);if(i<0)return false;remaining.splice(i,1);return true;});
  });
}
export function recipeLegal(c: GridPuzzleConfig, s: GridState): boolean {
  return c.recipes?.some((r) => recipeCandidate(c, s, r) !== null) ?? false;
}

/** Only this authored final recipe may be assessed. A valid selection is not evidence
 * until the player explicitly submits it; casual recipes never use this path. */
export function assessedRecipe(c: GridPuzzleConfig) {
  return c.assessment ? c.recipes?.find((r) => r.id === c.assessment!.recipe_id) : undefined;
}
export function assessedSubmission(
  c: GridPuzzleConfig,
  s: GridState,
  selection: readonly number[],
): Extract<GridMove, { type: 'recipe' }> | null {
  const recipe = assessedRecipe(c),
    move = recipe ? recipeForSelection(c, s, recipe, selection, selection.at(-1)) : null;
  return move ? { ...move, confirmed: true } : null;
}
