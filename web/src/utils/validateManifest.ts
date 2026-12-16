import Ajv, { type ValidateFunction } from 'ajv';
import type { GameManifest } from '../types/game';

const ajv = new Ajv({ allErrors: true, strict: false });

const FALLBACK_SCHEMA = {
  type: 'object',
  required: ['schema', 'template', 'title', 'theme'],
  properties: {
    schema: { type: 'integer', const: 1 },
    template: {
      type: 'string',
      enum: [
        'obby',
        'quest',
        'merge',
        'clicker',
        'runner',
        'match',
        'dressup',
        'builder',
        'construct',
        'clinic',
        'arcade',
        'game3d',
        'custom',
      ],
    },
    title: { type: 'string', minLength: 2, maxLength: 64 },
    theme: {
      type: 'string',
      enum: ['space', 'forest', 'castle', 'winter', 'robots'],
    },
    rules: { type: 'array' },
  },
};

let cachedValidate: ValidateFunction = ajv.compile(FALLBACK_SCHEMA);

export function updateSchemaFromBackend(remoteSchema: Record<string, unknown>) {
  try {
    cachedValidate = ajv.compile(remoteSchema);
  } catch {
    // Оставляем локальную схему, если удалённая не скомпилировалась
  }
}

export function validateManifest(manifest: GameManifest): {
  valid: boolean;
  errors: string[];
} {
  const valid = Boolean(cachedValidate(manifest));
  const errors =
    cachedValidate.errors?.map(
      (err) => `${err.instancePath || 'root'}: ${err.message ?? 'ошибка'}`
    ) ?? [];
  return { valid, errors };
}
