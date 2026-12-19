"use client";

import { useState } from "react";
import { useChatCtx } from "../context";
import { Btn } from "./primitives";

export function ConfirmCard({
  action,
  bookingId,
  prompt,
}: {
  action: "pay" | "cancel";
  bookingId: string;
  prompt: string;
}) {
  const { t, chat, live } = useChatCtx();
  const [done, setDone] = useState(false);
  const yes = action === "pay" ? t.confirmPay : t.confirmCancel;
  return (
    <div className="c-card">
      <p className="text-[15px] leading-snug">{prompt}</p>
      {live ? (
        <div className="c-row-btns">
          <Btn
            variant={action === "cancel" ? "danger" : "primary"}
            className="flex-1"
            disabled={chat.busy || done}
            onClick={() => {
              setDone(true);
              chat.send({
                message: yes,
                display: yes,
                action: {
                  type: action === "pay" ? "confirm_payment" : "confirm_cancel",
                  payload: { bookingId },
                },
              });
            }}
          >
            {yes}
          </Btn>
          <Btn
            variant="ghost"
            disabled={chat.busy || done}
            onClick={() => {
              setDone(true);
              chat.send({
                message: t.confirmNo,
                display: t.confirmNo,
                action: { type: "decline", payload: { bookingId, of: action } },
              });
            }}
          >
            {t.confirmNo}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}
