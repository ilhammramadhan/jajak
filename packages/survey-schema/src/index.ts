import { z } from 'zod';

export * from './types';
export * from './engine';
export * from './validate';

export const answersSchema = z.record(z.string(), z.union([z.string(), z.number(), z.array(z.string())]));
