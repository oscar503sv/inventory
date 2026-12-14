import { describe, expect, it } from 'vitest';

import { movementPayload } from '../api/movement-write';
import { movementDefaults, movementFormSchema } from './movement-form';

const A = 'b9049c2b-c557-4982-9a48-0eeb089b7483';
const B = '954d2a8a-b4e1-46cf-864b-a55f44d15820';
const line = { productId: A, quantity: '1,25000', unitCost: '9.5000' };
const values = { ...movementDefaults(A), destinationWarehouseId: B, lines: [line] };
const canOperate = (id: string) => [A, B].includes(id);

describe('movement contract validation', () => {
  it.each(['Entry', 'Exit', 'Transfer', 'Adjustment'] as const)(
    'validates decimals and duplicate products for %s',
    (kind) => {
      const schema = movementFormSchema(kind, canOperate);
      const input = { ...values, notes: 'Conteo de prueba' };
      const parsed = schema.parse(input);
      expect(movementPayload(kind, parsed).lines[0]?.quantity).toBe('1.25');
      expect(
        schema.safeParse({ ...input, lines: [line, { ...line, productId: A.toUpperCase() }] }).error
          ?.issues,
      ).toContainEqual(
        expect.objectContaining({ message: 'duplicate', path: ['lines', 1, 'productId'] }),
      );
      for (const quantity of ['0', '-1', '1e2', '1.00001', '100000000000000']) {
        expect(schema.safeParse({ ...input, lines: [{ ...line, quantity }] }).success).toBe(false);
      }
    },
  );

  it('preserves decimal precision and validates unit cost and the 500-line boundary', () => {
    const schema = movementFormSchema('Entry', canOperate);
    const lines = Array.from({ length: 500 }, (_, i) => ({
      ...line,
      productId: '4e6aaeda-c2bc-4a37-b465-' + String(i).padStart(12, '0'),
    }));
    expect(schema.safeParse({ ...values, lines }).success).toBe(true);
    expect(schema.safeParse({ ...values, lines: [...lines, line] }).success).toBe(false);
    expect(schema.safeParse({ ...values, lines: [{ ...line, unitCost: '-1' }] }).success).toBe(
      false,
    );
    const exact = schema.parse({
      ...values,
      lines: [{ ...line, quantity: '99999999999999.9999' }],
    });
    expect(movementPayload('Entry', exact).lines).toEqual([
      { productId: A, quantity: '99999999999999.9999', unitCost: '9.5' },
    ]);
  });

  it('checks both transfer scopes and sends the source warehouse under its contract name', () => {
    const schema = movementFormSchema('Transfer', canOperate);
    expect(
      schema.safeParse({ ...values, destinationWarehouseId: A }).error?.issues[0]?.message,
    ).toBe('sameWarehouse');
    expect(movementFormSchema('Transfer', (id) => id === A).safeParse(values).success).toBe(false);
    expect(movementPayload('Transfer', schema.parse(values))).toMatchObject({
      sourceWarehouseId: A,
      destinationWarehouseId: B,
    });
  });

  it('requires a trimmed ten-character adjustment justification and caps notes', () => {
    const schema = movementFormSchema('Adjustment', canOperate);
    expect(schema.safeParse({ ...values, notes: ' 123456789 ' }).success).toBe(false);
    expect(schema.safeParse({ ...values, notes: 'x'.repeat(1025) }).success).toBe(false);
    expect(
      movementPayload('Adjustment', schema.parse({ ...values, notes: ' 1234567890 ' })),
    ).toMatchObject({
      warehouseId: A,
      justification: ' 1234567890 ',
      lines: [{ productId: A, quantity: '1.25' }],
    });
  });
});
