/** DEMO_MODE=1 relaxes staff two-step and shows customer codes on screen. Any Razorpay key switches it off. */
export const demoMode = () =>
  process.env.DEMO_MODE === "1" &&
  !process.env.RAZORPAY_KEY_ID &&
  !process.env.RAZORPAY_KEY_SECRET &&
  !process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
