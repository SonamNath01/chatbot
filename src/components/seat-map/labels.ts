export interface SeatMapLabels {
  screen: string;
  bestAvailable: string;
  seatsFor: string;
  bestIn: string;
  less: string;
  more: string;
  hint: string;
  anyCategory: string;
  zoomIn: string;
  zoomOut: string;
  resetView: string;
  justBooked: string;
  justHeld: string;
  maxSeats: string;
  holdFailed: string;
  noBlock: string;
  strandedWarning: string;
  loading: string;
  error: string;
  retry: string;
  legendAvailable: string;
  legendSelected: string;
  legendTaken: string;
  legendWheelchair: string;
  categories: Record<"classic" | "prime" | "recliner" | "wheelchair" | "companion", string>;
  seatMapLabel: string;
  seatAria: string;
  seatStates: Record<"available" | "selected" | "held" | "booked" | "blocked", string>;
  legendRecliner: string;
  legendCouple: string;
  legendCompanion: string;
  rowBest: string;
  undo: string;
  clear: string;
  undone: string;
  cleared: string;
  priceFilter: string;
  priceAny: string;
  priceUpTo: string;
  overview: string;
  deal: Record<string, string>;
  details: string;
  hints: Record<string, string>;
  viewFromSeat: string;
  viewTitle: string;
  viewNote: string;
  close: string;
  sitHere: string;
  standUp: string;
  takeSeat: string;
  leaveSeat: string;
  sitIn: string;
  sitLeft: string;
  sitRight: string;
  sitFront: string;
  sitBehind: string;
  yourSeat: string;
  keys: string;
}

export const DEFAULT_LABELS: SeatMapLabels = {
  screen: "Screen",
  bestAvailable: "Best available",
  seatsFor: "Seats",
  bestIn: "Best available in",
  less: "Decrease {what}",
  more: "Increase {what}",
  hint: "Tap a section to zoom in. Pinch to adjust.",
  anyCategory: "Any",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  resetView: "Reset view",
  justBooked: "Seat {seat} was just booked",
  justHeld: "Someone is picking {seat}",
  maxSeats: "You can pick up to {max} seats",
  holdFailed: "That seat just went. Try another?",
  noBlock: "No {count} seats together there. Try fewer, or another category.",
  strandedWarning: "This leaves {seats} on its own. Shift over a seat so nobody sits alone?",
  loading: "Setting up the hall",
  error: "We couldn't load the seats.",
  retry: "Try again",
  legendAvailable: "Available",
  legendSelected: "Yours",
  legendTaken: "Taken",
  legendWheelchair: "Wheelchair",
  categories: {
    classic: "Classic",
    prime: "Prime",
    recliner: "Recliner",
    wheelchair: "Wheelchair space",
    companion: "Companion",
  },
  seatMapLabel: "Seat map",
  seatAria: "Row {row}, seat {number}, {category}, {price}, {state}",
  seatStates: {
    available: "available",
    selected: "selected",
    held: "held by another guest",
    booked: "booked",
    blocked: "not available",
  },
  legendRecliner: "Recliner",
  legendCouple: "Couple seat",
  legendCompanion: "Companion",
  rowBest: "Best {count} in row {row}",
  undo: "Undo",
  clear: "Clear",
  undone: "Removed {seat}",
  cleared: "Seats cleared",
  priceFilter: "Price",
  priceAny: "Any price",
  priceUpTo: "Up to {price}",
  overview: "Hall overview. Tap to move there.",
  deal: {
    last_minute: "Last-minute deal: {pct}% off every seat",
    quiet: "Quiet show: {pct}% off every seat",
  },
  details: "Seat details",
  hints: {
    great_view: "Great view",
    close_to_screen: "Close to the screen",
    back_row: "Back row",
    aisle: "On the aisle",
    side: "Side view",
  },
  viewFromSeat: "View from seat",
  viewTitle: "The view from {seat}",
  viewNote: "A drawing of the screen from this seat, worked out from where it sits in the hall.",
  close: "Close",
  sitHere: "Sit here",
  standUp: "Back to the hall",
  takeSeat: "Take this seat",
  leaveSeat: "Remove this seat",
  sitIn: "Sitting in {seat}",
  sitLeft: "Next free seat to the left",
  sitRight: "Next free seat to the right",
  sitFront: "Next free row in front",
  sitBehind: "Next free row behind",
  yourSeat: "Your seat",
  keys: "Arrows move · Space picks · V shows the view · Enter continues",
};

export const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
