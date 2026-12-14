import { ValueObject } from '../value-object.js';
import { InvalidPhoneCodeException } from './invalid-phone-code.exception.js';

/** Phone country code (dialing prefix): normalized before validation, with nestjs-kit's rules. */
export class PhoneCodeValueObject extends ValueObject<string> {
  private static readonly PHONE_CODE_PATTERN = /^\+[1-9]\d{0,3}$/;
  private static readonly MIN_LENGTH = 2; // Minimum: +1
  private static readonly MAX_LENGTH = 5; // Maximum: +1234

  // Common phone codes for validation, verbatim from the reference.
  private static readonly COMMON_PHONE_CODES = new Set([
    '+1',
    '+7',
    '+20',
    '+27',
    '+30',
    '+31',
    '+32',
    '+33',
    '+34',
    '+36',
    '+39',
    '+40',
    '+41',
    '+43',
    '+44',
    '+45',
    '+46',
    '+47',
    '+48',
    '+49',
    '+51',
    '+52',
    '+53',
    '+54',
    '+55',
    '+56',
    '+57',
    '+58',
    '+60',
    '+61',
    '+62',
    '+63',
    '+64',
    '+65',
    '+66',
    '+81',
    '+82',
    '+84',
    '+86',
    '+90',
    '+91',
    '+92',
    '+93',
    '+94',
    '+95',
    '+98',
    '+212',
    '+213',
    '+216',
    '+218',
    '+220',
    '+221',
    '+222',
    '+223',
    '+224',
    '+225',
    '+226',
    '+227',
    '+228',
    '+229',
    '+230',
    '+231',
    '+232',
    '+233',
    '+234',
    '+235',
    '+236',
    '+237',
    '+238',
    '+239',
    '+240',
    '+241',
    '+242',
    '+243',
    '+244',
    '+245',
    '+246',
    '+247',
    '+248',
    '+249',
    '+250',
    '+251',
    '+252',
    '+253',
    '+254',
    '+255',
    '+256',
    '+257',
    '+258',
    '+260',
    '+261',
    '+262',
    '+263',
    '+264',
    '+265',
    '+266',
    '+267',
    '+268',
    '+269',
    '+290',
    '+291',
    '+297',
    '+298',
    '+299',
    '+350',
    '+351',
    '+352',
    '+353',
    '+354',
    '+355',
    '+356',
    '+357',
    '+358',
    '+359',
    '+370',
    '+371',
    '+372',
    '+373',
    '+374',
    '+375',
    '+376',
    '+377',
    '+378',
    '+380',
    '+381',
    '+382',
    '+383',
    '+385',
    '+386',
    '+387',
    '+389',
    '+420',
    '+421',
    '+423',
    '+500',
    '+501',
    '+502',
    '+503',
    '+504',
    '+505',
    '+506',
    '+507',
    '+508',
    '+509',
    '+590',
    '+591',
    '+592',
    '+593',
    '+594',
    '+595',
    '+596',
    '+597',
    '+598',
    '+599',
    '+670',
    '+672',
    '+673',
    '+674',
    '+675',
    '+676',
    '+677',
    '+678',
    '+679',
    '+680',
    '+681',
    '+682',
    '+683',
    '+684',
    '+685',
    '+686',
    '+687',
    '+688',
    '+689',
    '+690',
    '+691',
    '+692',
    '+850',
    '+852',
    '+853',
    '+855',
    '+856',
    '+880',
    '+886',
    '+960',
    '+961',
    '+962',
    '+963',
    '+964',
    '+965',
    '+966',
    '+967',
    '+968',
    '+970',
    '+971',
    '+972',
    '+973',
    '+974',
    '+975',
    '+976',
    '+977',
    '+992',
    '+993',
    '+994',
    '+995',
    '+996',
    '+998',
  ]);

  constructor(value: string) {
    // Nullish or non-string input normalizes to '' so validation fails with the length error instead of a TypeError.
    super(PhoneCodeValueObject.normalize(value));
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (this._value.length < PhoneCodeValueObject.MIN_LENGTH)
      throw new InvalidPhoneCodeException(`length must be at least ${PhoneCodeValueObject.MIN_LENGTH}`);
    if (this._value.length > PhoneCodeValueObject.MAX_LENGTH)
      throw new InvalidPhoneCodeException(`length must be at most ${PhoneCodeValueObject.MAX_LENGTH}`);
    if (!PhoneCodeValueObject.PHONE_CODE_PATTERN.test(this._value))
      throw new InvalidPhoneCodeException(`value does not match ${PhoneCodeValueObject.PHONE_CODE_PATTERN}`);
    if (!PhoneCodeValueObject.COMMON_PHONE_CODES.has(this._value))
      throw new InvalidPhoneCodeException(`Phone code ${this._value} is not recognized as a valid country code`);
  }

  private static normalize(code: string): string {
    if (!code || typeof code !== 'string') {
      return '';
    }

    let normalized = code.trim();

    if (!normalized.startsWith('+')) {
      normalized = '+' + normalized;
    }

    normalized = normalized.replace(/[^\d+]/g, '');

    return normalized;
  }

  toPrimitives(): string {
    return this._value;
  }
}