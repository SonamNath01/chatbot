import { defineMessages } from "@/lib/i18n";
import type { CommonMessages } from "./en";

export const getCommonMessages = defineMessages<CommonMessages>({ en: () => import("./en"), gu: () => import("./gu"), hi: () => import("./hi") });
