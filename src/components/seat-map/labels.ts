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
};

export const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
