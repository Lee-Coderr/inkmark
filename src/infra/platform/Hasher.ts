import { createHash } from 'node:crypto';
import type { HashPort } from '../../core/contracts/ports';

export class Hasher implements HashPort {
  hash(text: string): string {
    return createHash('sha256').update(text, 'utf8').digest('hex');
  }
}
