import { randomInt } from 'node:crypto';
import { HttpError } from '../utils/http-error.js';

export function secretRateBasisPoints(value) {
  const [whole, fraction = ''] = value.toString().split('.');
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) {
    throw new HttpError(409, 'Blind box Secret rate is invalid');
  }
  const basisPoints = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (basisPoints > 10000n) {
    throw new HttpError(409, 'Blind box Secret rate is invalid');
  }
  return Number(basisPoints);
}

export function rollSecret(secretRate, roll = randomInt(10000)) {
  if (!Number.isInteger(roll) || roll < 0 || roll >= 10000) {
    throw new RangeError('Secret roll must be an integer from 0 to 9999');
  }
  return roll < secretRateBasisPoints(secretRate);
}
