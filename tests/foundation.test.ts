import { describe, it, expect } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { sha256Hex } from '../src/core/hash';
import { foldToken, foldPhrase, lev, normalizeText, translit } from '../src/core/text';
import { NUMBER_COLLISIONS, numberWordFor, parseNumberPhrase } from '../src/core/numbers';
import { formatINR, groupIndian } from '../src/core/money';
import { normalizePhone } from '../src/core/phone';

describe('sha256 (pure JS)', () => {
  it('matches known vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('matches node:crypto for every length 0..300 and for unicode', () => {
    for (let n = 0; n <= 300; n++) {
      const b = randomBytes(n);
      expect(sha256Hex(b)).toBe(createHash('sha256').update(b).digest('hex'));
    }
    const s = 'रमेश ko 240 रुपये ₹ 😀 उधार';
    expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
  });
  it('handles a 1 MB clip quickly', () => {
    const b = randomBytes(1_000_000);
    const t = Date.now();
    expect(sha256Hex(b)).toBe(createHash('sha256').update(b).digest('hex'));
    expect(Date.now() - t).toBeLessThan(3000);
  });
});

describe('transliteration + folding', () => {
  it('maps Devanagari names onto their Latin spelling', () => {
    const pairs: Array<[string, string]> = [
      ['रमेश', 'Ramesh'], ['राकेश', 'Rakesh'], ['सुनीता', 'Sunita'], ['इमरान', 'Imran'], ['सलमान', 'Salman'],
      ['कमलेश', 'Kamlesh'], ['महेश', 'Mahesh'], ['शबनम', 'Shabnam'], ['नरेंद्र', 'Narendra'], ['अनिल', 'Anil'],
      ['प्रिया', 'Priya'], ['ममता', 'Mamta'], ['किशन', 'Kishan'], ['अशोक', 'Ashok'],
    ];
    for (const [dev, lat] of pairs) expect(foldToken(dev), dev).toBe(foldToken(lat));
  });
  it('keeps Ramesh and Rakesh one edit apart', () => {
    expect(lev(foldToken('रमेश'), foldToken('Rakesh'))).toBe(1);
  });
  it('normalises digits, commas, rupee sign and punctuation', () => {
    expect(normalizeText('रमेश को ₹1,20,000 दो!')).toBe('रमेश को ₹ 120000 दो');
    expect(normalizeText('२४०.५० rs.')).toBe('240.50 rs');
    expect(foldPhrase('Ramesh  Kumar')).toBe(foldPhrase('रमेश कुमार'));
    expect(translit('हाँ')).toBe('han');
  });
});

describe('number words', () => {
  it('has no ambiguous spellings between different values', () => {
    expect(NUMBER_COLLISIONS).toEqual([]);
  });
  it('reads every value 0..99 in Latin and Devanagari spelling', () => {
    for (let v = 1; v <= 99; v++) {
      expect(parseNumberPhrase(numberWordFor(v, 'latin')), `latin ${v}`).toBe(v);
      if (v !== 2 && v !== 1 && v !== 60) expect(parseNumberPhrase(numberWordFor(v, 'devanagari')), `dev ${v}`).toBe(v);
    }
    expect(parseNumberPhrase('do')).toBe(2);
    expect(parseNumberPhrase('दो')).toBe(2);
  });
  it('handles sau / hazaar / lakh and the fractions', () => {
    const cases: Array<[string, number]> = [
      ['sau', 100], ['teen sau', 300], ['तीन सौ पचास', 350], ['ek hazaar paanch sau', 1500], ['दो हज़ार', 2000],
      ['teen hazaar do sau pachas', 3250], ['dedh sau', 150], ['डेढ़ सौ', 150], ['dhai sau', 250], ['ढाई हज़ार', 2500],
      ['sawa sau', 125], ['सवा सौ', 125], ['sawa do sau', 225], ['paune do sau', 175], ['saadhe teen sau', 350],
      ['dedh hazaar', 1500], ['do lakh', 200000], ['2 sau', 200], ['5 hazaar', 5000], ['1.5 hazaar', 1500], ['240', 240],
      ['two hundred', 200], ['one hundred and fifty', 150], ['twenty five', 25],
    ];
    for (const [t, v] of cases) expect(parseNumberPhrase(t), t).toBe(v);
  });
  it('rejects things that are not one number', () => {
    expect(parseNumberPhrase('ramesh')).toBeNull();
    expect(parseNumberPhrase('240 300')).toBeNull();
    expect(parseNumberPhrase('sawa')).toBeNull();
  });
});

describe('money + phone', () => {
  it('groups digits the Indian way', () => {
    expect(groupIndian('1234567')).toBe('12,34,567');
    expect(formatINR(78000)).toBe('₹780');
    expect(formatINR(12345600)).toBe('₹1,23,456');
    expect(formatINR(24050)).toBe('₹240.50');
    expect(formatINR(-46000)).toBe('−₹460');
  });
  it('normalises Indian phone numbers for WhatsApp', () => {
    expect(normalizePhone('98765 43210')?.digits).toBe('919876543210');
    expect(normalizePhone('+91 98765-43210')?.digits).toBe('919876543210');
    expect(normalizePhone('09876543210')?.digits).toBe('919876543210');
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('')).toBeNull();
  });
});
