import "dotenv/config";

if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.TICKET_SIGNING_SECRET ||= "test-secret-test-secret-test-secret";
process.env.RAZORPAY_KEY_ID = "";
process.env.RAZORPAY_KEY_SECRET = "";
process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test";
process.env.RESEND_API_KEY = "";
process.env.GEMINI_API_KEY = "";
process.env.REALTIME_DISABLED = "1";
