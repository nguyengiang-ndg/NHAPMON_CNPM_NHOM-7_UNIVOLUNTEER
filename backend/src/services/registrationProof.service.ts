import { RegistrationProofQuery } from './registrationProof.query';

export {
  CHECKIN_NOT_STARTED,
  CheckInNotStartedError,
  evaluateAttendanceStartTime,
  RegistrationProofCore,
} from './registrationProof.core';

export { RegistrationProofReview } from './registrationProof.review';

export type { DeadlineAlertStatus } from './registrationProof.query';
export {
  evaluateProofDeadlineAlert,
  evaluateCancelCutoffCountdown,
  RegistrationProofQuery,
} from './registrationProof.query';

/**
 * [UP-40] Facade gi? nguy?n to?n b? ch? k? export c?a RegistrationProofService
 * sau khi t?ch th?nh 3 t?p nghi?p v?: core, review, query (< 700 d?ng/t?p, kh?ng import v?ng).
 */
export class RegistrationProofService extends RegistrationProofQuery {}
