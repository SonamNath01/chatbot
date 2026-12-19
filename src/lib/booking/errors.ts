export type BookingErrorCode =
  | "SEAT_UNAVAILABLE"
  | "TOO_MANY_SEATS"
  | "SHOW_NOT_FOUND"
  | "SHOW_STARTED"
  | "NO_SEATS_HELD"
  | "HOLD_EXPIRED"
  | "BOOKING_NOT_FOUND"
  | "INVALID_STATE"
  | "OFFER_INVALID"
  | "PAYMENT_INVALID"
  | "CANCEL_NOT_ALLOWED"
  | "CONTACT_REQUIRED"
  | "LIMIT_REACHED"
  | "OTP_REQUIRED"
  | "CHANGE_NOT_ALLOWED";

export class BookingError extends Error {
  constructor(
    public code: BookingErrorCode,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "BookingError";
  }
}

export const isBookingError = (e: unknown): e is BookingError => e instanceof BookingError;
