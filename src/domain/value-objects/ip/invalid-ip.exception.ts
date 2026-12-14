import { DomainException } from '../domain.exception.js';

export class InvalidIpException extends DomainException<typeof InvalidIpException.CODE> {
  static readonly CODE = 'INVALID_IP';

  constructor(reason: string) {
    super(InvalidIpException.CODE, `Invalid IP: ${reason}`);
  }
}