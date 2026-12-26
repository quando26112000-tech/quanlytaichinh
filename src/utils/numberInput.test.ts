import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatNumericInput, numberToInputString, parseNumericInput } from './numberInput';

describe('numberInput helpers', () => {
  it('formats integers with comma thousand separators', () => {
    assert.equal(formatNumericInput(''), '');
    assert.equal(formatNumericInput('500'), '500');
    assert.equal(formatNumericInput('1500000'), '1,500,000');
    assert.equal(formatNumericInput('00025000'), '25,000');
    assert.equal(formatNumericInput('1,234,567abc'), '1,234,567');
  });

  it('supports optional negative sign and decimals', () => {
    assert.equal(formatNumericInput('-500000', { allowNegative: true }), '-500,000');
    assert.equal(formatNumericInput('-500000', { allowNegative: false }), '500,000');
    assert.equal(formatNumericInput('12500.75', { allowDecimal: true }), '12,500.75');
    assert.equal(formatNumericInput('12500.7.5', { allowDecimal: true }), '12,500.75');
    assert.equal(formatNumericInput('-', { allowNegative: true }), '-');
  });

  it('parses formatted strings back to finite numbers safely', () => {
    assert.equal(parseNumericInput(''), 0);
    assert.equal(parseNumericInput('-'), 0);
    assert.equal(parseNumericInput('1,500,000'), 1500000);
    assert.equal(parseNumericInput('-250,000'), -250000);
    assert.equal(parseNumericInput('12,345.67'), 12345.67);
    assert.equal(numberToInputString(10000000), '10,000,000');
  });
});
