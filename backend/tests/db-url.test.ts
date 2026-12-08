import { expect, test } from 'vitest';
import { strictSsl } from '../src/db.js';

test('sslmode=require becomes verify-full; other settings are kept', () => {
  expect(strictSsl('postgresql://u:p@host/db?sslmode=require&channel_binding=require')).toBe(
    'postgresql://u:p@host/db?sslmode=verify-full&channel_binding=require',
  );
  expect(strictSsl('postgresql://u:p@host/db?channel_binding=require&sslmode=require')).toBe(
    'postgresql://u:p@host/db?channel_binding=require&sslmode=verify-full',
  );
  expect(strictSsl('postgresql://u:p@localhost/db')).toBe('postgresql://u:p@localhost/db');
  expect(strictSsl(undefined)).toBeUndefined();
});
