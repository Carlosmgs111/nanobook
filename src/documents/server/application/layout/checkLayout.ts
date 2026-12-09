import { Result } from "../../../../shared/domain/Result";
import { InvalidDocumentLayoutError } from "../../domain/errors";
import { DocumentLayout, type LayoutDeclaration } from "../../domain/layout/DocumentLayout";
import type { LayoutValidator } from "../../domain/ports/LayoutValidator";

/** Estricto, para escribir: la forma primero y luego las piezas contra el registro. */
export function checkLayout(
  value: unknown,
  validate: LayoutValidator,
): Result<InvalidDocumentLayoutError, LayoutDeclaration> {
  const parsed = DocumentLayout.parse(value);
  if (!parsed.isSuccess) return Result.fail(parsed.getError());
  const issues = validate(parsed.getValue().placements());
  if (issues.length > 0) return Result.fail(new InvalidDocumentLayoutError(issues));
  return Result.ok(parsed.getValue().toDeclaration());
}
